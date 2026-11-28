import json, os, re, socket, urllib.request, urllib.parse, html, hashlib
socket.setdefaulttimeout(40)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gsjob")
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
     "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9", "Referer": "https://gs.offcn.com/"}

def get(u, raw=False):
    r = urllib.request.Request(u, headers=H)
    d = urllib.request.urlopen(r).read()
    return d if raw else d.decode("utf-8", "ignore")

FILES = os.path.join(ROOT, "site", "files")
os.makedirs(FILES, exist_ok=True)
sel = json.load(open(os.path.join(ROOT, "selected.json")))
out = {}
MAXSIZE = 20 * 1024 * 1024

for it in sel:
    page = it["url"]
    try:
        h = get(page)
    except Exception as e:
        print("PAGE FAIL", page, e); continue
    i = h.find('class="zs_show_content"')
    seg = h[i:i + 200000] if i > 0 else h
    cands = []
    for m in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', seg, re.S):
        u = html.unescape(m.group(1)).strip()
        t = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if not u.startswith("http"):
            continue
        score = 0
        if re.search(r"岗位|职位", t + u): score += 3
        if re.search(r"\.xlsx?($|\?)|\.xlsx?", u, re.I): score += 2
        if re.search(r"附件", t + u): score += 1
        if re.search(r"\.(xlsx?|docx?|pdf|zip|rar|wps)($|\?)|document/download|download\?", u, re.I): score += 1
        if re.search(r"zgk|备考|课程|图书|shop|i\.offcn|weidian|youshop|报名入口", u, re.I): score -= 5
        if score >= 2:
            cands.append((score, t, u))
    seen = set(); picked = []
    for s, t, u in sorted(cands, key=lambda x: -x[0]):
        if u in seen: continue
        seen.add(u); picked.append((s, t, u))
    recs = []
    for s, t, u in picked[:3]:
        try:
            d = get(u, raw=True)
        except Exception as e:
            recs.append({"name": t[:80], "url": u, "err": str(e)[:60]}); continue
        if len(d) < 800 or len(d) > MAXSIZE:
            recs.append({"name": t[:80], "url": u, "err": "size %d" % len(d)}); continue
        if d[:2] == b"PK":
            kind = "xlsx" if b"xl/" in d[:4000] or d[:2] == b"PK" else "zip"
        elif d[:4] == b"%PDF": kind = "pdf"
        elif d[:4] == b"\xd0\xcf\x11\xe0": kind = "doc"
        else: kind = "file"
        ext = {"xlsx": "xlsx", "zip": "zip", "pdf": "pdf", "doc": "doc"}.get(kind, "bin")
        if re.search(r"\.docx?($|\?)", u, re.I) and kind == "zip": kind, ext = "docx", "docx"
        hname = hashlib.md5(u.encode()).hexdigest()[:10]
        path = os.path.join(FILES, f"{hname}.{ext}")
        open(path, "wb").write(d)
        recs.append({"name": t[:90] or os.path.basename(u)[:60], "url": u, "kind": kind,
                     "file": f"files/{hname}.{ext}", "size": len(d)})
        print("  saved", kind, len(d), t[:40] or u[-40:])
    if recs:
        out[it["title"]] = recs
    print("==", it["title"][:40], "->", len(recs))

json.dump(out, open(os.path.join(ROOT, "attachments.json"), "w"), ensure_ascii=False, indent=1)
print("total announcements with attachments:", len(out))
