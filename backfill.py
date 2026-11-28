#!/usr/bin/env python3
"""补齐报名方式 + 抓取/下载公告附件（岗位表等），并解析成可站内查看的表格。

用法：python3 backfill.py [--limit N]
"""
import argparse, json, os, re, socket, urllib.request, html as H, hashlib, time, sys
socket.setdefaulttimeout(30)
ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from bing import get

FILES = os.path.join(ROOT, "site", "files")
os.makedirs(FILES, exist_ok=True)
STORE = os.path.join(ROOT, "store.json")
HDR = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
       "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9", "Referer": "https://gs.offcn.com/"}

def body_of(url):
    h = get(url)
    i = h.find('class="zs_show_content"')
    if i < 0:
        return "", h
    seg = h[i:i + 200000]
    for end in ['class="fxend_line"', 'class="separate_hr"', 'zs_show_tag']:
        j = seg.find(end)
        if j > 0:
            seg = seg[:j]
    links = [(H.unescape(m.group(1)), re.sub(r"<[^>]+>", "", m.group(2)).strip())
             for m in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', seg, re.S)]
    seg = re.sub(r"<(script|style).*?</\1>", "", seg, flags=re.S)
    seg = re.sub(r"<br\s*/?>", "\n", seg)
    seg = re.sub(r"</(p|div|h\d|li|tr)>", "\n", seg)
    seg = re.sub(r"<[^>]+>", "", seg)
    body = re.sub(r"[ \t\u3000]+", " ", H.unescape(seg))
    return re.sub(r"\n\s*\n+", "\n", body).strip(), links

def guess_method(body):
    b = body.replace(" ", "")
    if "邮箱" in b and re.search(r"发送至|投递至|发至", b) and "@" in b:
        return "邮箱报名"
    net = any(k in b for k in ["网上报名", "网络报名", "报名系统", "报名网站", "在线报名", "网上提交", "ks.rst.gansu.gov.cn"])
    site = any(k in b for k in ["现场报名", "现场提交", "现场确认", "到现场"])
    if net and site:
        return "网上+现场"
    if net:
        return "网上报名"
    if site:
        return "现场报名"
    if "报名" in b:
        m = re.search(r"报名(?:方式|办法)[：: ]*([^\n。；]{2,40})", body)
        if m:
            return m.group(1).strip()[:24]
    return None

def guess_signup_url(body, links):
    for u, t in links:
        if re.search(r"ks\.rst\.gansu\.gov\.cn|报名系统|报名入口|zhaopin|hr\.|job|报名网址", u + t, re.I):
            return u
    m = re.search(r"https?://[^\s，。；、）)\"'<>]*?(ks\.rst\.gansu\.gov\.cn|zhaopin|hr\.|报名)[^\s，。；、）)\"'<>]*", body)
    return m.group(0) if m else None

def sniff(d):
    if d[:2] == b"PK":
        low = d[:6000].lower()
        return "docx" if b"word/" in low else "xlsx"
    if d[:4] == b"%PDF":
        return "pdf"
    if d[:4] == b"\xd0\xcf\x11\xe0":
        return "ole"
    return None

def pick_links(links):
    out, seen = [], set()
    for u, t in links:
        if not u.startswith("http") or u in seen:
            continue
        if re.search(r"\.(rar|zip)($|\?)", u, re.I):
            continue
        if re.search(r"zgk|备考|课程|图书|shop|i\.offcn|weidian|youshop|报名入口$", u + t, re.I):
            continue
        score = 0
        if re.search(r"岗位|职位|简表|需求|信息表", t + u):
            score += 3
        if re.search(r"附件", t + u):
            score += 1
        if re.search(r"\.(xlsx?|docx?|pdf)($|\?)|document/download|downfile|DownloadAttach", u, re.I):
            score += 2
        if score >= 2:
            seen.add(u)
            out.append((score, t, u))
    return sorted(out, key=lambda x: -x[0])

def read_sheet(path, ext):
    try:
        if ext == "xlsx":
            import openpyxl
            wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
            sheets = []
            for ws in wb.worksheets:
                rows = [[("" if c is None else str(c).strip()) for c in row[:12]]
                        for i, row in enumerate(ws.iter_rows(values_only=True)) if i < 400]
                rows = [r for r in rows if any(r)]
                if rows:
                    sheets.append({"name": ws.title, "rows": rows})
        else:
            import xlrd
            wb = xlrd.open_workbook(path)
            sheets = []
            for ws in wb.sheets():
                rows = [[str(ws.cell_value(r, c)).strip() for c in range(min(ws.ncols, 12))]
                        for r in range(min(ws.nrows, 400))]
                rows = [r for r in rows if any(rows)]
                if rows:
                    sheets.append({"name": ws.name, "rows": rows})
    except Exception:
        return None
    HCOL = re.compile(r"岗位|职位|专业|学历|学位|人数|招聘|单位|代码|条件")
    best, bi = None, 0
    for sh in sheets:
        for i in range(min(6, len(sh["rows"]))):
            s = len(set(HCOL.findall(" ".join(sh["rows"][i]))))
            if s > bi:
                bi, best = s, sh
    if not best or bi < 2:
        return None
    hi = 0
    for i in range(min(6, len(best["rows"]))):
        if len(set(HCOL.findall(" ".join(best["rows"][i])))) == bi:
            hi = i
            break
    header = [re.sub(r"\s+", " ", c).strip() for c in best["rows"][hi]]
    rows = [[re.sub(r"\s+", " ", c).strip() for c in r] for r in best["rows"][hi + 1:]]
    start = 0
    if hi + 1 < len(best["rows"]):
        sub = [re.sub(r"\s+", " ", c).strip() for c in best["rows"][hi + 1]]
        if sum(1 for h in header if not h) >= 2 and len(set(HCOL.findall(" ".join(sub)))) >= 2:
            header = [(a + " " + b).strip() if a and b and a != b else (a or b) for a, b in zip(header, sub)]
            start = 1
    rows = [r for r in rows[start:] if any(r)]
    total = 0
    ci = next((i for i, h in enumerate(header) if "人数" in h), None)
    if ci is not None:
        for r in rows:
            if ci < len(r):
                m = re.search(r"\d+", r[ci])
                if m:
                    total += int(m.group(0))
    return {"name": best["name"][:40], "header": header, "rows": rows, "total": total or None}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=120)
    a = ap.parse_args()
    store = json.load(open(STORE, encoding="utf-8"))
    todo = [r for r in store if (not r.get("files") or not r.get("signupMethod")) and r.get("docUrl")]
    print(f"需要补齐 {len(todo)} 条（总 {len(store)}）")
    got_m = got_f = 0
    for n, r in enumerate(todo[: a.limit], 1):
        try:
            body, links = body_of(r["docUrl"])
        except Exception as e:
            print(f"  [{n}] 抓取失败 {r['title'][:20]} {type(e).__name__}")
            continue
        if not body:
            continue
        if not r.get("signupMethod"):
            m = guess_method(body)
            if m:
                r["signupMethod"] = m
                got_m += 1
        if not r.get("signupUrl"):
            u = guess_signup_url(body, links)
            if u:
                r["signupUrl"] = u
        if not r.get("files"):
            recs = []
            for score, t, u in pick_links(links)[:3]:
                try:
                    d = urllib.request.urlopen(urllib.request.Request(u, headers=HDR)).read()
                except Exception:
                    continue
                kind = sniff(d)
                if not kind or not (800 < len(d) < 25 * 1024 * 1024):
                    continue
                urlext = (re.search(r"\.(xlsx?|docx?|pdf)", u, re.I) or [None, ""])[1].lower()
                ext = kind
                if kind == "ole":
                    ext = "xls" if (".xls" in u.lower() or ".xls" in t.lower()) else "doc"
                hn = hashlib.md5(u.encode()).hexdigest()[:10]
                path = os.path.join(FILES, f"{hn}.{ext}")
                open(path, "wb").write(d)
                item = {"name": (t or os.path.basename(u))[:90], "kind": ext,
                        "href": f"files/{hn}.{ext}", "size": len(d)}
                if ext in ("xlsx", "xls"):
                    sh = read_sheet(path, ext)
                    if sh:
                        item["sheet"] = sh
                recs.append(item)
                time.sleep(0.2)
            if recs:
                r["files"] = recs
                got_f += 1
        if n % 10 == 0:
            print(f"  ...{n}/{min(len(todo), a.limit)}")
        time.sleep(0.25)
    json.dump(store, open(STORE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"补到报名方式 {got_m} 条，补到附件 {got_f} 条")
    print("现在：报名方式", sum(1 for r in store if r.get("signupMethod")), "| 有附件", sum(1 for r in store if r.get("files")))

if __name__ == "__main__":
    main()
