#!/usr/bin/env python3
"""Count every distinct data broker found in official government registries.

Sources (fetched fresh each run unless --offline):
  * California CPPA registry      - live CSVs (current + 2024 + 2025 + legacy AG list)
  * Texas SOS registry            - live, via headless-browser "Export to Excel" (tx_export.js)
  * Privacy Rights Clearinghouse  - 2025 merged CA/VT/OR/TX snapshot (only machine-readable
                                    source for Vermont and Oregon, whose live searches are
                                    behind CAPTCHAs)
  * manual/*.csv|*.xlsx           - any extra list you export yourself (e.g. a fresh Vermont
                                    or Oregon export). Needs a name column; website optional.

Each registry row becomes a record; records are merged when they share a website domain
or a normalised company name. The number of resulting clusters is the count.

Usage: python3 count_brokers.py [--offline]
Outputs: out/brokers.csv, out/report.md
"""
import csv, glob, json, os, re, subprocess, sys, urllib.request, warnings
from collections import Counter, defaultdict
from datetime import date

warnings.filterwarnings("ignore")
import openpyxl
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import optouts

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "out")
UA = {"User-Agent": "Mozilla/5.0 (data-broker-registry-counter)"}

CA_BASE = "https://cppa.ca.gov/data_broker_registry/"
DOWNLOADS = {
    "ca_current.csv": CA_BASE + "registry.csv",
    "ca_2025.csv": CA_BASE + "registry2025.csv",
    "ca_2024.csv": CA_BASE + "registry2024.csv",
    "ca_legacy_ag.csv": CA_BASE + "complete-reg-data-brokers.csv",
    "prc_2025.xlsx": "https://privacyrights.org/sites/default/files/2025-05/Data_Broker_Full_Registry_2025.xlsx.xlsx",
}

# ---------------------------------------------------------------- fetching
def fetch(offline):
    os.makedirs(RAW, exist_ok=True)
    status = {}
    for fn, url in DOWNLOADS.items():
        path = os.path.join(RAW, fn)
        if not offline:
            try:
                req = urllib.request.Request(url, headers=UA)
                data = urllib.request.urlopen(req, timeout=90).read()
                open(path, "wb").write(data)
                status[fn] = "fetched"
            except Exception as e:
                status[fn] = f"FETCH FAILED ({e}); using cached copy" if os.path.exists(path) else f"FETCH FAILED ({e})"
        else:
            status[fn] = "cached" if os.path.exists(path) else "missing"
    tx = os.path.join(RAW, "tx_live.xlsx")
    if not offline:
        try:
            subprocess.run(["node", os.path.join(HERE, "tx_export.js"), tx], check=True,
                           capture_output=True, timeout=300)
            status["tx_live.xlsx"] = "fetched"
        except Exception as e:
            status["tx_live.xlsx"] = f"FETCH FAILED ({e}); using cached copy" if os.path.exists(tx) else f"FETCH FAILED ({e})"
    else:
        status["tx_live.xlsx"] = "cached" if os.path.exists(tx) else "missing"
    return status

# ---------------------------------------------------------------- normalising
SUFFIXES = r"\b(incorporated|inc|llc|l l c|ltd|limited|corp|corporation|co|company|lp|llp|plc|pllc|gmbh|ag|sa|sas|srl|bv|nv|pty|pte|ab|oy|as|kk|holdings?|group|the)\b"
GENERIC_DOMAINS = {
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "linkedin.com", "facebook.com",
    "google.com", "sites.google.com", "wixsite.com", "squarespace.com", "github.io", "termly.io",
    "onetrust.com", "notion.site", "godaddysites.com", "weebly.com", "wordpress.com", "na", "none", "n/a",
}
TWO_LEVEL_TLDS = {"co.uk", "com.au", "co.in", "co.jp", "com.br", "co.nz", "com.mx", "co.za", "co.il", "com.sg", "org.uk"}

def norm_name(s):
    if not s:
        return ""
    s = str(s).lower().replace("&", " and ")
    s = re.sub(r"\blnc\b", "inc", s)
    s = re.split(r"\b(d/?b/?a|doing business as|formerly|f/k/a|fka|aka)\b", s)[0]
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(SUFFIXES, " ", s)
    return re.sub(r"\s+", "", s)

def dba_names(s):
    if not s:
        return []
    parts = re.split(r"\b(?:d/?b/?a|doing business as|formerly|f/k/a|fka|aka)\b|[;/]", str(s), flags=re.I)
    return [p for p in parts if p and p.strip()]

def norm_domain(s):
    if not s:
        return ""
    s = str(s).strip().lower()
    m = re.search(r"([a-z0-9-]+(?:\.[a-z0-9-]+)+)", re.sub(r"^[a-z]+://", "", s))
    if not m:
        return ""
    host = m.group(1).strip(".")
    if host.startswith("www."):
        host = host[4:]
    labels = host.split(".")
    keep = 3 if ".".join(labels[-2:]) in TWO_LEVEL_TLDS else 2
    dom = ".".join(labels[-keep:])
    if dom in GENERIC_DOMAINS or host in GENERIC_DOMAINS or "." not in dom:
        return ""
    return dom

# ---------------------------------------------------------------- loaders
def find_col(header, include, exclude=()):
    for i, h in enumerate(header):
        h = (h or "").replace("\xa0", " ").lower()
        if re.search(include, h) and not any(re.search(x, h) for x in exclude):
            return i
    return None

def load_table_csv(path):
    with open(path, encoding="utf-8-sig", errors="replace") as f:
        return [r for r in csv.reader(f)]

def load_table_xlsx(path, sheet=None):
    wb = openpyxl.load_workbook(path, read_only=True)
    ws = wb[sheet] if sheet else wb.worksheets[0]
    return [[("" if c is None else str(c)) for c in r] for r in ws.iter_rows(values_only=True)]

def records_from_table(rows, source):
    """Generic: locate header row (first row with a 'name' column), then name/dba/website cols."""
    for hi, row in enumerate(rows[:10]):
        if sum(1 for c in row if (c or "").strip()) < 3:   # skip export metadata lines ("Record Name: ...")
            continue
        ni = find_col(row, r"name", (r"contact", r"person", r"doing business", r"dba", r"authorized", r"email", r"record"))
        if ni is not None:
            break
    else:
        return []
    header = rows[hi]
    di = find_col(header, r"doing business|dba")
    wi = find_col(header, r"website|url", (r"opt|privacy|rights|additional|deletion|delete|how|source",))
    ci = find_col(header, r"^country$")
    ki = find_col(header, r"^category$")
    oi = find_col(header, r"opt.?out|exercise|consumer rights")
    out = []
    for r in rows[hi + 1:]:
        if ni >= len(r) or not r[ni].strip():
            continue
        out.append({
            "source": source,
            "name": r[ni].strip(),
            "dba": r[di].strip() if di is not None and di < len(r) else "",
            "website": r[wi].strip() if wi is not None and wi < len(r) else "",
            "country": r[ci].strip() if ci is not None and ci < len(r) else "",
            "category": r[ki].strip() if ki is not None and ki < len(r) else "",
            "optout_text": r[oi] if oi is not None and oi < len(r) else "",
            "optout_label": header[oi].replace("\xa0", " ")[:60] if oi is not None else "",
        })
    return out

def load_all():
    recs, notes = [], []
    p = lambda f: os.path.join(RAW, f)
    for fn, label in [("ca_current.csv", "California CPPA (current)"), ("ca_2025.csv", "California CPPA 2025"),
                      ("ca_2024.csv", "California CPPA 2024"), ("ca_legacy_ag.csv", "California AG (legacy)")]:
        if os.path.exists(p(fn)):
            recs += records_from_table(load_table_csv(p(fn)), label)
    if os.path.exists(p("tx_live.xlsx")):
        recs += records_from_table(load_table_xlsx(p("tx_live.xlsx")), "Texas SOS (live)")
    if os.path.exists(p("prc_2025.xlsx")):
        rows = load_table_xlsx(p("prc_2025.xlsx"), "Data Brokers")
        h = rows[0]
        ni, si, wi, gi = h.index("Name"), h.index("RegistrySource"), h.index("WebsiteURL"), h.index("GroupUUID_Combined")
        oi, ai = h.index("OptOutURL"), h.index("AlternateOptOutURLs")
        for r in rows[1:]:
            if r[ni].strip():
                recs.append({"source": f"PRC 2025: {r[si]}", "name": r[ni].strip(), "dba": "",
                             "website": r[wi], "prc_group": r[gi],
                             "optout_text": " ".join(x for x in (r[oi], r[ai]) if x and x != "None"),
                             "optout_label": "PRC OptOutURL"})
    for f in sorted(glob.glob(os.path.join(HERE, "manual", "*"))):
        if f.endswith(".csv"):
            rows = load_table_csv(f)
        elif f.endswith(".xlsx"):
            rows = load_table_xlsx(f)
        else:
            continue
        got = records_from_table(rows, f"Manual: {os.path.basename(f)}")
        notes.append(f"Manual file {os.path.basename(f)}: {len(got)} rows")
        recs += got
    return recs, notes

# ---------------------------------------------------------------- merging
class DSU:
    def __init__(self, n): self.p = list(range(n))
    def find(self, x):
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]; x = self.p[x]
        return x
    def union(self, a, b): self.p[self.find(a)] = self.find(b)

def merge(recs):
    dsu = DSU(len(recs))
    first = {}
    for i, r in enumerate(recs):
        keys = []
        nm = norm_name(r["name"])
        if len(nm) >= 3:
            keys.append("n:" + nm)
        for alt in dba_names(r["name"])[1:] + dba_names(r["dba"]):
            a = norm_name(alt)
            if len(a) >= 5:
                keys.append("n:" + a)
        d = norm_domain(r["website"])
        if d:
            keys.append("d:" + d)
        if r.get("prc_group"):
            keys.append("g:" + r["prc_group"])
        r["_keys"] = keys
        for k in keys:
            if k in first:
                dsu.union(i, first[k])
            else:
                first[k] = i
    # typo-tolerant pass: merge near-identical long names ("Advantge" vs "Advantage")
    import difflib
    names = sorted({(k[2:], first[k]) for k in first if k.startswith("n:")})
    for (a, ia), (b, ib) in zip(names, names[1:]):
        if min(len(a), len(b)) >= 10 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.93:
            dsu.union(ia, ib)
    clusters = defaultdict(list)
    for i in range(len(recs)):
        clusters[dsu.find(i)].append(recs[i])
    return list(clusters.values())

US_STATES = ("California", "Texas", "Vermont", "Oregon")
GOV_CATEGORY = re.compile(r"PPC|registr|licen|government|official|designat|regulator|authority|MyData|publication certificate|utgivningsbevis", re.I)

COUNTRY_CODES = {"ZA": "South Africa", "BE": "Belgium", "SE": "Sweden", "GB": "United Kingdom", "UK": "United Kingdom",
    "DE": "Germany", "CA": "Canada", "BR": "Brazil", "AT": "Austria", "FR": "France", "MX": "Mexico", "KE": "Kenya",
    "NG": "Nigeria", "NL": "Netherlands", "US": "United States", "AU": "Australia", "IT": "Italy", "CH": "Switzerland",
    "ES": "Spain", "IE": "Ireland", "IN": "India", "JP": "Japan", "KR": "South Korea", "NZ": "New Zealand",
    "DK": "Denmark", "NO": "Norway", "FI": "Finland", "PL": "Poland", "PT": "Portugal", "SG": "Singapore",
    "USA": "United States", "UNITED STATES OF AMERICA": "United States"}

def state_of(rec):
    """Jurisdiction label: US state registry, else the row's country, else 'Unknown'."""
    for s in US_STATES:
        if s in rec["source"]:
            return "US-" + s
    c = (rec.get("country") or "").strip()
    if not c or c.lower().startswith("unspecified"):
        return "Unknown"
    return COUNTRY_CODES.get(c.upper(), c)

def is_official(rec):
    if any(s in rec["source"] for s in US_STATES):
        return True
    return bool(GOV_CATEGORY.search(rec.get("category", "")))

# ---------------------------------------------------------------- main
def main():
    offline = "--offline" in sys.argv
    status = fetch(offline)
    recs, notes = load_all()
    clusters = merge(recs)
    os.makedirs(OUT, exist_ok=True)

    # ---- opt-out links: registry fields on each record + matched opt-out lists
    rec_links = []
    for c in clusters:
        ls = []
        for r in c:
            t = r.get("optout_text", "")
            for u in optouts.urls_in(t):
                ls.append(optouts.link_entry(u, r["source"]))
            for e in optouts.emails_in(t):
                ls.append(optouts.link_entry("mailto:" + e, r["source"], "privacy email"))
        rec_links.append(ls)
    keysets = [{k for r in c for k in r.get("_keys", [])} for c in clusters]
    attached = optouts.attach(keysets, rec_links, optouts.load_lists(norm_name, norm_domain))
    cluster_links = {id(c): l for c, l in zip(clusters, attached)}

    rows = []
    for c in clusters:
        names = Counter(r["name"] for r in c)
        doms = sorted({norm_domain(r["website"]) for r in c} - {""})
        states = sorted({state_of(r) for r in c})
        official = any(is_official(r) for r in c)
        live = any(("live" in r["source"] or "current" in r["source"]) for r in c)
        links = cluster_links[id(c)]
        best = next((e for e in links if not e["url"].startswith("mailto:")), None)
        email = next((e for e in links if e["url"].startswith("mailto:")), None)
        rows.append({"name": names.most_common(1)[0][0], "domains": "; ".join(doms),
                     "optout_url": best["url"] if best else "",
                     "optout_url_source": best["source"] if best else "",
                     "privacy_email": email["url"][7:] if email else "",
                     "all_optout_links": " | ".join(e["url"] for e in links[:8]),
                     "states": "; ".join(states), "on_live_registry": "yes" if live else "no",
                     "on_government_list": "yes" if official else "no",
                     "n_records": len(c), "all_names": " | ".join(sorted(names)),
                     "sources": " | ".join(sorted({r["source"] for r in c}))})
    rows.sort(key=lambda r: r["name"].lower())
    with open(os.path.join(OUT, "brokers.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)

    # ---- per-website opt-out table: one row per broker website (each site needs its own opt-out)
    site_rows = []
    for c in clusters:
        links = cluster_links[id(c)]
        company = Counter(r["name"] for r in c).most_common(1)[0][0]
        sites = defaultdict(set)
        for r in c:
            d = norm_domain(r["website"])
            if d:
                sites[d].add(r["name"])
        if not sites:
            sites[""] = {company}
        for d, nms in sorted(sites.items()):
            own = [e for e in links if d and not e["url"].startswith("mailto:")
                   and (norm_domain(e["url"]) == d or e.get("for_domain") == d)]
            other = [e for e in links if not e["url"].startswith("mailto:") and e not in own]
            mail = [e for e in links if e["url"].startswith("mailto:")]
            best = (own or other or [None])[0]
            site_rows.append({
                "website": d, "site_names": " | ".join(sorted(nms))[:200], "company_group": company,
                "optout_url": best["url"] if best else "",
                "optout_link_type": ("this site's own page" if own else "parent company's page") if best else "",
                "found_via": best["source"] if best else "",
                "privacy_email": mail[0]["url"][7:] if mail else "",
                "on_government_list": "yes" if any(is_official(r) for r in c) else "no",
                "jurisdictions": "; ".join(sorted({state_of(r) for r in c})),
            })
    site_rows.sort(key=lambda r: (r["website"] == "", r["website"]))
    with open(os.path.join(OUT, "optout_links.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(site_rows[0].keys()))
        w.writeheader(); w.writerows(site_rows)
    n_sites = sum(1 for r in site_rows if r["website"])
    site_own = sum(1 for r in site_rows if r["website"] and r["optout_link_type"] == "this site's own page")
    site_any = sum(1 for r in site_rows if r["optout_url"] or r["privacy_email"])

    per_source = Counter(r["source"] for r in recs)
    per_state = Counter()
    for row in rows:
        for s in row["states"].split("; "):
            per_state[s] += 1
    nstates = Counter(len(r["states"].split("; ")) for r in rows)
    live_n = sum(r["on_live_registry"] == "yes" for r in rows)
    gov_n = sum(r["on_government_list"] == "yes" for r in rows)
    biggest = sorted(rows, key=lambda r: -r["n_records"])[:10]
    with_url = sum(1 for r in rows if r["optout_url"])
    with_any = sum(1 for r in rows if r["optout_url"] or r["privacy_email"])

    rep = [f"# Registered data broker count — {date.today()}", "",
           f"**Distinct data brokers documented by name, worldwide: {len(rows)}**", "",
           f"- On at least one government registry/official list: {gov_n}",
           f"- Documented only by non-government lists (opt-out services, marketplaces, NGO research): {len(rows) - gov_n}",
           f"- Appearing on a currently-live US registry list (CA current or TX live): {live_n}",
           f"- Raw registry rows processed: {len(recs)}",
           f"- Brokers (company groups) with an opt-out / privacy-rights link: {with_url}; with a link or privacy email: {with_any}",
           f"- Distinct broker websites: {n_sites}; with the site's own opt-out link: {site_own}; "
           f"rows with any link or privacy email: {site_any} of {len(site_rows)} (see out/optout_links.csv)",
           f"- Distinct registered legal-entity names (before merging corporate siblings that share a website): "
           f"{len({norm_name(r['name']) for r in recs if norm_name(r['name'])})}", "",
           "## Brokers per jurisdiction (deduplicated; a broker can appear in several)", ""]
    rep += [f"- {s}: {n}" for s, n in per_state.most_common()]
    rep += ["", "## Number of jurisdictions each broker appears in", ""]
    rep += [f"- {k} jurisdiction(s): {v}" for k, v in sorted(nstates.items())]
    rep += ["", "## Raw rows per source", ""]
    rep += [f"- {s}: {n}" for s, n in sorted(per_source.items())]
    rep += ["", "## Fetch status", ""] + [f"- {k}: {v}" for k, v in status.items()]
    rep += notes and ["", "## Manual imports", ""] + [f"- {n}" for n in notes] or []
    rep += ["", "## Largest merged clusters (check for over-merging)", ""]
    rep += [f"- {r['name']} ({r['n_records']} rows): {r['all_names'][:200]}" for r in biggest]
    open(os.path.join(OUT, "report.md"), "w").write("\n".join(rep) + "\n")
    print("\n".join(rep))

if __name__ == "__main__":
    main()
