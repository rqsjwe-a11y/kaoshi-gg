#!/usr/bin/env python3
"""给“报名方式”补上具体入口：网址域名 / 邮箱 / 现场地址。没有就留空。"""
import json, os, re, sys, time, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ROOT)
from backfill import body_of

STORE = os.path.join(ROOT, "store.json")
store = json.load(open(STORE, encoding="utf-8"))

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
ADDR = re.compile(r"(?:报名|投递|应聘|报送)(?:地址|地点)[：:\s]*([^\n。；]{6,60})")

def host(u):
    try:
        h = urllib.parse.urlparse(u).hostname or ""
        return h.replace("www.", "")
    except Exception:
        return ""

n_url = n_mail = n_addr = 0
for i, r in enumerate(store, 1):
    if r.get("signupDetail"):
        continue
    method = r.get("signupMethod") or ""
    u = r.get("signupUrl") or ""
    if u and host(u) and ("网上" in method or "网络" in method or not method):
        r["signupDetail"] = host(u); n_url += 1
        continue
    if not r.get("docUrl"):
        continue
    if method in ("网上报名",) and u:
        continue
    try:
        body, links = body_of(r["docUrl"])
    except Exception:
        continue
    if not body:
        continue
    if "邮箱" in method or "邮件" in method or (not u and "邮箱" in body[:4000]):
        m = EMAIL.search(body)
        if m:
            r["signupDetail"] = m.group(0)
            if "邮箱" not in (r.get("signupMethod") or "") and "邮件" not in (r.get("signupMethod") or ""):
                r["signupMethod"] = "邮箱报名"
            n_mail += 1
            continue
    if "现场" in method or "现场" in body[:3000]:
        m = ADDR.search(body)
        if m:
            r["signupDetail"] = re.sub(r"\s+", " ", m.group(1)).strip("，。；")[:40]; n_addr += 1
            continue
    if not u:
        for lu, lt in links:
            if re.search(r"ks\.rst\.gansu\.gov\.cn|报名系统|报名入口|zhaopin|hr\.", lu + lt, re.I):
                r["signupUrl"] = lu; r["signupDetail"] = host(lu); n_url += 1
                break
    time.sleep(0.2)

json.dump(store, open(STORE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"补网址 {n_url}，补邮箱 {n_mail}，补现场地址 {n_addr}")
print("有报名入口信息的：", sum(1 for r in store if r.get("signupDetail")), "/", len(store))
