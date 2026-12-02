#!/usr/bin/env python3
"""Static self-audit for a small hand-written website (standard library only).

Usage:  python3 tools/site_audit.py [site_root]
Exit code 1 if any check fails, so it can run in CI.
It reads files only. It does not touch the network, so it cannot see HTTP
response headers, TLS settings or what a CDN adds in front of the site.
"""
import json
import re
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urldefrag, urlparse
from xml.dom import minidom

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
SITE = "markushennig.com"
NOW = datetime.now(timezone.utc)


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.inline_scripts = []   # script elements without src, with their type
        self.style_blocks = 0
        self.style_attrs = 0
        self.handlers = 0          # onclick=, onload=, ...
        self.csp = []
        self.links = []            # (tag, attr, url)
        self.blank_without_rel = []
        self.imgs_without_alt = 0
        self.json_ld = []
        self.title = ""
        self.description = ""
        self.has_lang = False
        self._tag = None
        self._buf = ""
        self._inline_type = None  # type of the inline script being read, if any

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self._tag, self._buf = tag, ""
        if tag == "html" and a.get("lang"):
            self.has_lang = True
        if tag == "script":
            self._inline_type = None if "src" in a else a.get("type", "text/javascript")
            if self._inline_type:
                self.inline_scripts.append(self._inline_type)
        if tag == "style":
            self.style_blocks += 1
        if "style" in a:
            self.style_attrs += 1
        self.handlers += sum(1 for k in a if k.startswith("on"))
        if tag == "meta":
            if (a.get("http-equiv") or "").lower() == "content-security-policy":
                self.csp.append(a.get("content", ""))
            if a.get("name") == "description":
                self.description = a.get("content", "")
        if tag == "img" and "alt" not in a:
            self.imgs_without_alt += 1
        for attr in ("href", "src", "action"):
            if a.get(attr) and tag != "meta":
                self.links.append((tag, attr, a[attr]))
        if tag == "a" and a.get("target") == "_blank":
            rel = (a.get("rel") or "").split()
            if "noopener" not in rel and "noreferrer" not in rel:
                self.blank_without_rel.append(a.get("href", "?"))

    def handle_data(self, data):
        self._buf += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.title = self._buf.strip()
        if tag == "script" and self._inline_type == "application/ld+json":
            self.json_ld.append(self._buf)
        if tag == "script":
            self._inline_type = None
        self._tag = None


results = []


def check(name, ok, detail=""):
    results.append((name, ok, detail))


# Skip git data and the deliberately broken test site under tools/.
pages = sorted(p for p in ROOT.rglob("*.html")
               if ".git" not in p.relative_to(ROOT).parts and "tools" not in p.relative_to(ROOT).parts)
parsed = {}
for p in pages:
    pg = Page()
    pg.feed(p.read_text(encoding="utf-8"))
    parsed[p] = pg

rel = lambda p: str(p.relative_to(ROOT))

# 1. Inline code. JSON-LD and speculation rules are data, not executable script.
data_types = {"application/ld+json", "speculationrules"}
bad = [rel(p) for p, g in parsed.items() if any(t not in data_types for t in g.inline_scripts)]
check("No inline JavaScript", not bad, ", ".join(bad))
bad = [rel(p) for p, g in parsed.items() if g.handlers]
check("No inline event handlers (onclick= and similar)", not bad, ", ".join(bad))
bad = [rel(p) for p, g in parsed.items() if g.style_blocks or g.style_attrs]
check("No inline CSS (style blocks or style= attributes)", not bad, ", ".join(bad))

# 2. One Content-Security-Policy per page, the same everywhere, without 'unsafe-*'.
csps = {p: g.csp for p, g in parsed.items()}
missing = [rel(p) for p, c in csps.items() if len(c) != 1]
check("Every page has exactly one CSP meta tag", not missing, ", ".join(missing))
distinct = {c[0] for c in csps.values() if c}
check("All pages use the same CSP", len(distinct) <= 1, f"{len(distinct)} variants")
unsafe = [rel(p) for p, c in csps.items() if any("unsafe-" in x for x in c)]
check("CSP contains no 'unsafe-inline' or 'unsafe-eval'", not unsafe, ", ".join(unsafe))
# frame-ancestors is ignored in a <meta> CSP, so it must not be relied on there.
fa = [rel(p) for p, c in csps.items() if any("frame-ancestors" in x for x in c)]
check("No frame-ancestors in a meta CSP (browsers ignore it there)", not fa, ", ".join(fa))

# 3. External hosts: every origin other than the site itself, listed for a human to judge.
hosts = {}
for p, g in parsed.items():
    for tag, attr, url in g.links:
        h = urlparse(url).netloc
        if h and h != SITE and tag in ("script", "link", "img", "iframe", "form"):
            hosts.setdefault(h, set()).add(rel(p))
check("No third-party hosts loaded as script, style, image, frame or form", not hosts, ", ".join(sorted(hosts)))

# 4. Plain http:// links (mixed content or downgrade).
plain = sorted({u for g in parsed.values() for _, _, u in g.links if u.startswith("http://")})
check("No http:// links", not plain, ", ".join(plain))

# 5. target=_blank without noopener.
bad = [f"{rel(p)}: {u}" for p, g in parsed.items() for u in g.blank_without_rel]
check("External links in a new tab carry rel=noopener", not bad, "; ".join(bad[:3]))

# 6. Internal links resolve to a file.
broken = []
for p, g in parsed.items():
    for tag, attr, url in g.links:
        url, _ = urldefrag(url)
        u = urlparse(url)
        url = u.path if not u.scheme else url
        if not url or u.scheme in ("http", "https", "mailto", "data", "tel") or url.startswith("//"):
            continue
        target = (ROOT / url.lstrip("/")) if url.startswith("/") else (p.parent / url)
        target = target.resolve()
        if target.is_dir():
            target = target / "index.html"
        if not target.exists():
            broken.append(f"{rel(p)} -> {url}")
check("Every internal link points to an existing file", not broken, "; ".join(broken[:3]))

# 7. Images and basic page hygiene.
check("Every image has an alt attribute", not any(g.imgs_without_alt for g in parsed.values()))
check("Every page declares a language", all(g.has_lang for g in parsed.values()))
long_desc = [rel(p) for p, g in parsed.items() if len(g.description) > 155]
check("Meta descriptions are 155 characters or fewer", not long_desc, ", ".join(long_desc))

# 8. Structured data and XML parse.
errs = []
for p, g in parsed.items():
    for raw in g.json_ld:
        try:
            json.loads(raw)
        except ValueError:
            errs.append(rel(p))
for f in ("sitemap.xml", "feed.xml"):
    try:
        minidom.parse(str(ROOT / f))
    except Exception as e:  # noqa: BLE001
        errs.append(f"{f}: {e}")
check("JSON-LD, sitemap.xml and feed.xml parse", not errs, ", ".join(errs))

# 9. Sitemap lists every page.
locs = {n.firstChild.data for n in minidom.parse(str(ROOT / "sitemap.xml")).getElementsByTagName("loc")}
urls = set()
for p in pages:
    if p.name == "404.html":
        continue
    sub = p.parent.relative_to(ROOT).as_posix()
    urls.add(f"https://{SITE}/" + ("" if sub == "." else sub + "/"))
check("Sitemap and pages match", locs == urls, f"only in sitemap: {sorted(locs - urls)}; only on disk: {sorted(urls - locs)}")

# 10. security.txt: present, has Contact, has a future Expires (RFC 9116: Expires is required).
st = ROOT / ".well-known" / "security.txt"
if st.exists():
    txt = st.read_text(encoding="utf-8")
    m = re.search(r"^Expires:\s*(\S+)", txt, re.M)
    exp = datetime.fromisoformat(m.group(1).replace("Z", "+00:00")) if m else None
    days = (exp - NOW).days if exp else None
    check("security.txt has Contact and an Expires date less than a year ahead",
          bool(re.search(r"^Contact:", txt, re.M)) and days is not None and 0 < days < 366,
          f"expires in {days} days")
else:
    check("security.txt exists", False)

width = max(len(n) for n, _, _ in results)
fails = 0
for name, ok, detail in results:
    fails += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  [{detail}]" if detail and not ok else ""))
print(f"\n{len(pages)} pages, {len(results)} checks, {fails} failed")
sys.exit(1 if fails else 0)
