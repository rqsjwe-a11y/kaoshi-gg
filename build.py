#!/usr/bin/env python3
"""把提取结果合并为站点数据文件 data.js（并校验字段完整性）。"""
import json, glob, re, os, hashlib, datetime, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out")
SITE = os.path.join(ROOT, "site")

sel = {s["title"]: s for s in json.load(open(os.path.join(ROOT, "selected.json")))}
def match_sel(title):
    if title in sel: return sel[title]
    for t, s in sel.items():
        a = re.sub(r"[（(].*?[)）]|\s+", "", title)[:16]
        b = re.sub(r"[（(].*?[)）]|\s+", "", t)[:16]
        if a and a == b: return s
    for t, s in sel.items():
        if t[:12] in title or title[:12] in t: return s
    return None

att_raw = json.load(open(os.path.join(ROOT, "attachments.json")))
att_by_url = {}
for t, v in att_raw.items():
    m = match_sel(t)
    if m: att_by_url[m["url"]] = v

records, seen = [], set()
STORE = os.path.join(ROOT, "store.json")
if os.path.exists(STORE):
    for r in json.load(open(STORE, encoding="utf-8")):
        t = (r.get("title") or "").strip()
        if t and t not in seen:
            seen.add(t); records.append(r)
else:
  for f in sorted(glob.glob(os.path.join(OUT, "batch*.json"))):
    try:
        data = json.load(open(f))
    except Exception as e:
        print("!! 解析失败", f, e); continue
    for r in data:
        t = (r.get("title") or "").strip()
        if not t or t in seen:
            continue
        seen.add(t)
        src = match_sel(t) or {}
        r["docUrl"] = r.get("docUrl") or src.get("url") or ""
        r.setdefault("source", "甘肃中公教育网转载")
        records.append(r)

# 排序：发布时间倒序
records.sort(key=lambda r: r.get("publishedAt") or "", reverse=True)


def sid(r):
    base = re.sub(r"[^\w\u4e00-\u9fa5]+", "-", r["title"])[:40]
    return base.strip("-") + "-" + hashlib.md5(r["title"].encode()).hexdigest()[:4]


def norm_method(m):
    if not m:
        return None
    t = str(m).strip()
    if len(t) <= 10:
        return t
    if "邮箱" in t or "邮件" in t or "投递" in t:
        return "邮箱报名"
    if "微信" in t or "现场" in t or "递交" in t:
        return "现场报名"
    if "线 上" in t or "线上" in t or "网上" in t or "网络" in t or "在线" in t:
        return "网上报名"
    return t[:12]

for r in records:
    r["id"] = sid(r)
    r["signupMethod"] = norm_method(r.get("signupMethod"))
    if not r.get("files"):
        files = []
        for f in att_by_url.get(r.get("docUrl") or "", []):
            if not f.get("file"): continue
            item = {"name": f.get("name") or f["file"].split("/")[-1], "kind": f.get("kind"),
                    "href": f["file"], "size": f.get("size")}
            if f.get("sheet"): item["sheet"] = f["sheet"]
            files.append(item)
        r["files"] = files

FIELDS = ["employer", "orgType", "level", "region", "headcount", "publishedAt", "signupStart",
          "signupEnd", "signupMethod", "signupUrl", "examDate", "examSubjects", "examFee",
          "conditions", "conditionText", "positions", "positionsNote", "attachment",
          "officialUrl", "officialSite", "contact", "notes", "docUrl", "source", "title", "id", "files"]
clean = []
for r in records:
    o = {k: r.get(k) for k in FIELDS}
    o["conditions"] = o["conditions"] or {}
    o["notes"] = [n for n in (o["notes"] or []) if n]
    clean.append(o)

meta = {
    "builtAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    "count": len(clean),
}
js = "window.JOBS = " + json.dumps(clean, ensure_ascii=False, indent=0) + ";\n"
js += "window.META = " + json.dumps(meta, ensure_ascii=False) + ";\n"
open(os.path.join(SITE, "data.js"), "w", encoding="utf-8").write(js)

# 统计缺失情况
miss = {}
for r in clean:
    for k in ("signupStart", "signupEnd", "examDate", "officialUrl", "headcount", "conditionText"):
        if not r.get(k):
            miss[k] = miss.get(k, 0) + 1
print(f"合并 {len(clean)} 条公告 -> site/data.js ({os.path.getsize(os.path.join(SITE,'data.js'))//1024} KB)")
print("缺失字段统计：", miss)
n_sheet = sum(1 for r in clean if any(f.get("sheet") for f in r["files"]))
n_file = sum(1 for r in clean if r["files"])
print(f"含岗位表附件的公告 {n_file} 条，其中可站内查看表格 {n_sheet} 条")
print("无 docUrl 的记录：", [r["title"][:20] for r in clean if not r["docUrl"]])
kinds = {}
for r in clean:
    kinds[r.get("orgType") or "?"] = kinds.get(r.get("orgType") or "?", 0) + 1
print("类型分布：", kinds)

# 顺带生成单文件 index.html
subprocess.run([sys.executable, os.path.join(ROOT, 'build_site.py')], check=False)
