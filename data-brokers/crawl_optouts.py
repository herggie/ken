#!/usr/bin/env python3
"""Find opt-out links on broker websites that don't have one yet.

Reads out/optout_links.csv (run count_brokers.py first), takes every website whose opt-out
link isn't the site's own page, fetches its homepage (one request; plus at most one privacy
policy page), and records the best opt-out / privacy-rights link found.

Writes optout_sources/crawled.csv; re-run count_brokers.py --offline afterwards to merge.
Usage: python3 crawl_optouts.py [--limit N] [--workers 16]
"""
import csv, os, re, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(HERE, "out", "optout_links.csv")
OUT = os.path.join(HERE, "optout_sources", "crawled.csv")
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"

STRONG = re.compile(r"do not sell|don.?t sell|opt[\s-]?out|your privacy choices|privacy choices|remove my|"
                    r"removal|suppress|delete my|data (subject )?request|privacy request|ccpa|cpra|"
                    r"your (california |state )?privacy rights|manage my (data|information)|"
                    r"privacy (portal|cent(er|re)|request)|dsar|datenschutzanfrage|betroffenenrecht|"
                    r"オプトアウト|第三者提供の停止|開示等|開示請求|widerspruch|abmelden|désinscri|opposition", re.I)
INDUSTRY = re.compile(r"aboutads\.info|networkadvertising\.org|youradchoices|youronlinechoices|optout\.aboutads|"
                      r"google\.com|facebook\.com|apple\.com|microsoft\.com|adobe\.com", re.I)
POLICY = re.compile(r"privacy|datenschutz|confidentialit|プライバシー|個人情報", re.I)


class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.links = []; self._href = None; self._txt = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self._href = dict(attrs).get("href"); self._txt = []
    def handle_data(self, data):
        if self._href is not None:
            self._txt.append(data)
    def handle_endtag(self, tag):
        if tag == "a" and self._href:
            self.links.append((self._href, " ".join("".join(self._txt).split())[:120]))
            self._href = None


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read(1_500_000)
        cs = r.headers.get_content_charset() or "utf-8"
        return r.geturl(), raw.decode(cs, "replace")


def best_link(base, html):
    p = Links()
    try:
        p.feed(html)
    except Exception:
        pass
    strong, policy = [], []
    for href, txt in p.links:
        if not href or href.startswith(("javascript:", "#", "tel:")):
            continue
        url = urllib.parse.urljoin(base, href)
        hay = f"{txt} {href}"
        if href.startswith("mailto:") or "cloudflare.com" in url:
            continue
        if STRONG.search(hay):
            strong.append((url, txt))
        elif POLICY.search(hay):
            policy.append((url, txt))
    site = urllib.parse.urlparse(base).netloc.split(":")[0].removeprefix("www.")
    def rank(item):
        host = urllib.parse.urlparse(item[0]).netloc.removeprefix("www.")
        same = host == site or host.endswith("." + site) or site.endswith("." + host)
        return (bool(INDUSTRY.search(item[0])), not same)
    strong.sort(key=rank)
    policy.sort(key=rank)
    strong = [x for x in strong if not INDUSTRY.search(x[0])] or strong
    return strong, policy


def browser_pass(results, workers):
    """Re-try sites with no opt-out link using a real browser (JS-built footers, bot walls)."""
    import json, subprocess, tempfile
    retry = [d for d, r in results.items()
             if r["status"] in ("no link found", "privacy policy only")
             or (r["status"].startswith("unreachable") and "Name or service" not in r["status"])]
    if not retry:
        return
    print(f"browser pass: {len(retry)} sites", flush=True)
    with tempfile.TemporaryDirectory() as td:
        inp, out = os.path.join(td, "d.txt"), os.path.join(td, "o.jsonl")
        open(inp, "w").write("\n".join(retry))
        subprocess.run(["node", os.path.join(HERE, "browser_links.js"), inp, out, str(min(workers, 8))],
                       timeout=60 * 60 * 3, check=False)
        if not os.path.exists(out):
            return
        for line in open(out):
            rec = json.loads(line)
            if rec["error"] or not rec["links"]:
                continue
            html = "".join(f'<a href="{h}">{t}</a>' for h, t in rec["links"])
            strong, policy = best_link(rec["final_url"], html)
            d = rec["domain"]
            if strong:
                u, t = strong[0]
                results[d] = {"domain": d, "optout_url": u, "kind": "opt-out page", "anchor_text": t, "status": "ok (browser)"}
            elif policy and not results[d]["optout_url"]:
                u, t = policy[0]
                results[d] = {"domain": d, "optout_url": u, "kind": "privacy/opt-out page", "anchor_text": t,
                              "status": "privacy policy only (browser)"}


def crawl(domain):
    for scheme in ("https://", "http://"):
        try:
            base, html = get(scheme + domain)
            break
        except Exception as e:
            err = str(e)[:80]
    else:
        return {"domain": domain, "optout_url": "", "kind": "", "anchor_text": "", "status": "unreachable: " + err}
    strong, policy = best_link(base, html)
    if strong:
        u, t = strong[0]
        return {"domain": domain, "optout_url": u, "kind": "opt-out page", "anchor_text": t, "status": "ok"}
    if policy:
        pu, pt = policy[0]
        try:
            pbase, phtml = get(pu)
            s2, _ = best_link(pbase, phtml)
            if s2:
                u, t = s2[0]
                return {"domain": domain, "optout_url": u, "kind": "opt-out page", "anchor_text": t, "status": "ok (via privacy policy)"}
        except Exception:
            pass
        return {"domain": domain, "optout_url": pu, "kind": "privacy/opt-out page", "anchor_text": pt, "status": "privacy policy only"}
    return {"domain": domain, "optout_url": "", "kind": "", "anchor_text": "", "status": "no link found"}


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    workers = int(sys.argv[sys.argv.index("--workers") + 1]) if "--workers" in sys.argv else 16
    rows = list(csv.DictReader(open(IN, encoding="utf-8")))
    done = {}
    if os.path.exists(OUT):
        done = {r["domain"]: r for r in csv.DictReader(open(OUT, encoding="utf-8"))}
    todo = sorted({r["website"] for r in rows if r["website"] and r["optout_link_type"] != "this site's own page"} - set(done))
    if limit:
        todo = todo[:limit]
    print(f"{len(todo)} sites to crawl ({len(done)} already done)", flush=True)
    results = dict(done)
    t0 = time.time()
    with ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(crawl, d): d for d in todo}
        for i, f in enumerate(as_completed(futs), 1):
            results[futs[f]] = f.result()
            if i % 100 == 0:
                print(f"{i}/{len(todo)} in {time.time()-t0:.0f}s", flush=True)
    if "--no-browser" not in sys.argv:
        sub = {d: results[d] for d in todo}
        browser_pass(sub, workers)
        results.update(sub)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["domain", "optout_url", "kind", "anchor_text", "status"])
        w.writeheader()
        for d in sorted(results):
            w.writerow(results[d])
    from collections import Counter
    print(Counter(r["status"].split(":")[0] for r in results.values()))


if __name__ == "__main__":
    main()
