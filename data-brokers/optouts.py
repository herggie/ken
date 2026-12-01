"""Opt-out link harvesting.

Two kinds of input:
  1. Per-record opt-out fields captured by count_brokers.py loaders (registry columns:
     California "how consumers can exercise rights" / "how a consumer may opt out",
     Texas "Consumer Rights Link", PRC OptOutURL/AlternateOptOutURLs).
  2. Opt-out lists in optout_sources/ (Optery directory, BADBOOL, glamrock, thumpersecure,
     Datenanfragen), plus optout_sources/crawled.csv produced by crawl_optouts.py.
     These are matched to broker clusters by website domain or normalised name.
"""
import csv, glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "optout_sources")

URL_RE = re.compile(r"(https?://[^\s\"'<>),;\]]+|www\.[^\s\"'<>),;\]]+)", re.I)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+\s*(?:@|\[at\])\s*[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def urls_in(text):
    out = []
    for u in URL_RE.findall(text or ""):
        u = u.rstrip(".")
        if not u.lower().startswith("http"):
            u = "https://" + u
        out.append(u)
    return out


def emails_in(text):
    return [re.sub(r"\s*\[at\]\s*", "@", e).replace(" ", "") for e in EMAIL_RE.findall(text or "")]


def link_entry(url, source, kind="opt-out page"):
    return {"url": url, "source": source, "kind": kind}


# ---------------------------------------------------------------- list loaders
def load_lists(norm_name, norm_domain):
    """Return list of (keys, entry) where keys are the match keys used in count_brokers."""
    items = []

    def add(name, website, url=None, email=None, source="", kind="opt-out page"):
        keys = []
        n = norm_name(name)
        if len(n) >= 3:
            keys.append("n:" + n)
        d = norm_domain(website) or norm_domain(name)
        if d:
            keys.append("d:" + d)
        if not keys:
            return
        fd = norm_domain(website) or norm_domain(name)
        if url:
            items.append((keys, dict(link_entry(url, source, kind), for_domain=fd)))
        if email:
            items.append((keys, dict(link_entry("mailto:" + email, source, "privacy email"), for_domain=fd)))

    p = os.path.join(SRC, "optery.csv")
    if os.path.exists(p):
        for r in csv.DictReader(open(p, encoding="utf-8")):
            u = r.get("opt_out_url") or r.get("opt_out_guide_url")
            add(r["title"], r["website"], u or None, r.get("email") or None, "Optery directory",
                "opt-out page" if r.get("opt_out_url") else "opt-out guide")

    p = os.path.join(SRC, "thumpersecure_data.js")
    if os.path.exists(p):
        js = open(p, encoding="utf-8").read()
        for blk in re.findall(r"\{[^{}]*?name:\s*'[^']*'[^{}]*?\}", js, re.S):
            nm = re.search(r"name:\s*'([^']*)'", blk)
            dm = re.search(r"domain:\s*'([^']*)'", blk)
            uu = re.search(r"optOutUrl:\s*'([^']*)'", blk)
            if nm and uu:
                add(nm.group(1), dm.group(1) if dm else "", uu.group(1), None, "thumpersecure opt-out manual")

    for fn, label in [("badbool.md", "BADBOOL (yaelwrites)"), ("glamrock.md", "glamrock/data-brokers")]:
        p = os.path.join(SRC, fn)
        if not os.path.exists(p):
            continue
        for line in open(p, encoding="utf-8"):
            # headings / bullets naming a broker, followed by its opt-out links
            links = re.findall(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", line)
            if not links:
                continue
            optish = [(t, u) for t, u in links if re.search(r"opt.?out|remov|suppress|privacy|delete|request", t + u, re.I)]
            for t, u in optish or links[:1]:
                add(t, u, u, None, label)

    for f in glob.glob(os.path.join(SRC, "datenanfragen", "*.json")):
        d = json.load(open(f, encoding="utf-8"))
        add(d.get("name", ""), d.get("web", ""), None, d.get("email") or None, "Datenanfragen (GDPR request contact)")

    p = os.path.join(SRC, "crawled.csv")
    if os.path.exists(p):
        for r in csv.DictReader(open(p, encoding="utf-8")):
            if r.get("optout_url"):
                add("", r["domain"], r["optout_url"], None, "found on broker's own website (auto-crawl)",
                    r.get("kind") or "privacy/opt-out page")
    return items


KIND_RANK = {"opt-out page": 0, "opt-out guide": 1, "privacy/opt-out page": 2, "privacy email": 3}
SOURCE_RANK = ["California", "Texas", "PRC", "thumpersecure", "BADBOOL", "Optery", "glamrock", "Datenanfragen", "auto-crawl"]


def rank(e):
    sr = next((i for i, s in enumerate(SOURCE_RANK) if s in e["source"]), 99)
    return (KIND_RANK.get(e["kind"], 5), sr)


def attach(clusters_keys, records_links, list_items):
    """clusters_keys: list[set(keys)]; records_links: list[list(entries)] per cluster.
    Returns per-cluster sorted, de-duplicated link entries."""
    index = {}
    for ci, ks in enumerate(clusters_keys):
        for k in ks:
            index.setdefault(k, ci)
    per = [list(l) for l in records_links]
    for keys, entry in list_items:
        hit = next((index[k] for k in keys if k in index), None)
        if hit is not None:
            per[hit].append(entry)
    out = []
    for links in per:
        seen, uniq = set(), []
        for e in sorted(links, key=rank):
            key = e["url"].lower().rstrip("/")
            if key not in seen:
                seen.add(key)
                uniq.append(e)
        out.append(uniq)
    return out
