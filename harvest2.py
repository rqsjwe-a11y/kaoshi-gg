import json, os, re, socket, urllib.request, html, hashlib
socket.setdefaulttimeout(40)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gsjob")
H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
     "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9", "Referer": "https://gs.offcn.com/"}
def get(u, raw=False):
    r = urllib.request.Request(u, headers=H); d = urllib.request.urlopen(r).read()
    return d if raw else d.decode("utf-8", "ignore")

FILES = os.path.join(ROOT, "site", "files"); os.makedirs(FILES, exist_ok=True)
sel = json.load(open(os.path.join(ROOT, "selected.json")))
att = json.load(open(os.path.join(ROOT, "attachments.json")))
have = {k for k, v in att.items() if any(r.get("file") for r in v)}

for it in sel:
    t = it["title"]
    if t in have: continue
    try: h = get(it["url"])
    except Exception as e: print("PAGE FAIL", t[:20], e); continue
    i = h.find('class="zs_show_content"'); seg = h[i:i + 200000] if i > 0 else h
    cands = []
    for m in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', seg, re.S):
        u = html.unescape(m.group(1)).strip()
        tx = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if not u.startswith("http"): continue
        if re.search(r"\.(rar|zip)($|\?)", u, re.I): continue
        if re.search(r"zgk|备考|课程|图书|shop|i\.offcn|weidian|youshop|报名入口|扫码", u + tx, re.I): continue
        good = re.search(r"岗位|职位|简表|需求|信息表", tx + u) or \
               re.search(r"\.(xlsx?|pdf|docx?)($|\?)", u, re.I) or re.search(r"download", u, re.I)
        if good: cands.append((2 if re.search(r"岗位|职位|简表", tx) else 1, tx, u))
    cands = sorted(cands, key=lambda x: -x[0])[:4]
    recs = []
    for s, tx, u in cands:
        try: d = get(u, raw=True)
        except Exception as e:
            recs.append({"name": tx[:80], "url": u, "err": str(e)[:60]}); continue
        if len(d) < 800 or len(d) > 25 * 1024 * 1024: 
            recs.append({"name": tx[:80], "url": u, "err": "size %d" % len(d)}); continue
        if d[:2] == b"PK":
            low = d[:6000].lower(); kind = "docx" if b"word/" in low else "xlsx"
        elif d[:4] == b"%PDF": kind = "pdf"
        elif d[:4] == b"\xd0\xcf\x11\xe0": kind = "xls" if ".xls" in u.lower() else "doc"
        else: continue
        hn = hashlib.md5(u.encode()).hexdigest()[:10]
        p = os.path.join(FILES, f"{hn}.{kind}"); open(p, "wb").write(d)
        recs.append({"name": tx[:90] or os.path.basename(u)[:50], "url": u, "kind": kind,
                     "file": f"files/{hn}.{kind}", "size": len(d)})
        print("  saved", kind, len(d), (tx or u[-40:])[:44])
    if any(r.get("file") for r in recs):
        att[t] = recs
    print("==", t[:34], "->", sum(1 for r in recs if r.get("file")))

json.dump(att, open(os.path.join(ROOT, "attachments.json"), "w"), ensure_ascii=False, indent=1)
print("公告有附件：", sum(1 for v in att.values() if any(r.get("file") for r in v)))
