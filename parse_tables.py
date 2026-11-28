import json, os, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gsjob")
FILES = os.path.join(ROOT, "site", "files")
att = json.load(open(os.path.join(ROOT, "attachments.json")))

def sniff(path):
    d = open(path, "rb").read(4096)
    if d[:2] == b"PK": return "zip"
    if d[:4] == b"%PDF": return "pdf"
    if d[:4] == b"\xd0\xcf\x11\xe0": return "ole"
    return "other"

def read_xlsx(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheets = []
    for ws in wb.worksheets:
        rows = []
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i > 600: break
            cells = ["" if c is None else str(c).strip() for c in row[:14]]
            if any(cells): rows.append(cells)
        if rows: sheets.append({"name": ws.title, "rows": rows})
    return sheets

def read_xls(path):
    import xlrd
    wb = xlrd.open_workbook(path)
    sheets = []
    for ws in wb.sheets():
        rows = []
        for r in range(min(ws.nrows, 600)):
            cells = [str(ws.cell_value(r, c)).strip() for c in range(min(ws.ncols, 14))]
            if any(cells): rows.append(cells)
        if rows: sheets.append({"name": ws.name, "rows": rows})
    return sheets

POS_RE = re.compile(r"岗位|职位|需求|计划表|信息表|简表")
HEAD_RE = re.compile(r"岗位|职位|专业|学历|学位|人数|招聘|单位|名称|代码|条件|户籍|年龄")
HCOL = re.compile(r"岗位|职位|专业|学历|学位|人数|招聘|单位|代码|条件")

def clean(c):
    return re.sub(r"\s+", " ", str(c or "")).strip()

def header_idx(rows):
    best, bi = -1, None
    for i, r in enumerate(rows[:8]):
        line = " ".join(r)
        score = len(set(HCOL.findall(line)))
        if score > best:
            best, bi = score, i
    return bi if best >= 2 else None

def score_sheet(sheet, fname):
    bi = header_idx(sheet["rows"])
    if bi is None: return -1
    n = len(sheet["rows"]) - bi - 1
    if n <= 0: return -1
    s = n
    if POS_RE.search(sheet["name"]): s += 5
    if POS_RE.search(fname): s += 5
    return s

report = {}
for title, recs in att.items():
    keep = []
    for r in recs:
        if not r.get("file"):
            continue
        p = os.path.join(ROOT, "site", r["file"])
        if not os.path.exists(p): continue
        k = sniff(p)
        urlext = (re.search(r"\.(xlsx?|docx?|pdf|zip|rar)", r["url"].split("?")[0], re.I) or [None, ""])[1].lower()
        if k == "zip":
            ext = "docx" if urlext in ("doc", "docx") or r["kind"] == "docx" else "xlsx"
        elif k == "ole":
            ext = "xls" if (urlext in ("xls", "xlsx") or ".xls" in r["name"].lower()) else "doc"
        elif k == "pdf": ext = "pdf"
        else:
            os.remove(p); continue
        newp = os.path.splitext(p)[0] + "." + ext
        if newp != p:
            os.replace(p, newp)
        r["file"] = os.path.relpath(newp, os.path.join(ROOT, "site"))
        r["kind"] = ext
        r["size"] = os.path.getsize(newp)
        if ext in ("xlsx", "xls"):
            try:
                sheets = read_xlsx(newp) if ext == "xlsx" else read_xls(newp)
                sheets = [s for s in sheets if len(s["rows"]) >= 2]
                scored = [(score_sheet(s, r["name"]), s) for s in sheets]
                scored = [(sc, s) for sc, s in scored if sc > 0]
                if scored:
                    sc, best = max(scored, key=lambda x: x[0])
                    bi = header_idx(best["rows"])
                    hd = [clean(h) for h in best["rows"][bi][:12]]
                    start = bi + 1
                    # 两行合并表头
                    if start < len(best["rows"]):
                        sub = [clean(h) for h in best["rows"][start][:12]]
                        empties = sum(1 for h in hd if not h)
                        hits = len(set(HCOL.findall(" ".join(sub))))
                        if hits >= 2 and empties >= 2:
                            hd = [f"{a} {b}".strip() if a and b and a != b else (a or b) for a, b in zip(hd, sub)]
                            start += 1
                    body = [[clean(c) for c in row[:12]] for row in best["rows"][start:]][:400]
                    body = [row for row in body if any(row)]
                    # 招聘人数列求和
                    count_col = next((i for i, h in enumerate(hd) if re.search(r"招聘\s*人数|人数", h)), None)
                    total = 0
                    if count_col is not None:
                        for row in body:
                            if count_col < len(row):
                                m = re.search(r"\d+", row[count_col])
                                if m: total += int(m.group(0))
                    r["sheet"] = {
                        "name": best["name"][:40],
                        "header": hd,
                        "rows": body,
                        "total": total or None,
                        "sheets": [s["name"][:30] for s in sheets][:8],
                    }
            except Exception as e:
                r["parseErr"] = str(e)[:60]
        keep.append(r)
    if keep: report[title] = keep

json.dump(report, open(os.path.join(ROOT, "attachments.json"), "w"), ensure_ascii=False, indent=1)
n_sheet = sum(1 for v in report.values() for r in v if r.get("sheet"))
tot_rows = sum(len(r["sheet"]["rows"]) for v in report.values() for r in v if r.get("sheet"))
print("公告数", len(report), "| 附件数", sum(len(v) for v in report.values()), "| 解析出岗位表", n_sheet, "| 岗位行数", tot_rows)
for t, v in list(report.items())[:6]:
    for r in v[:2]:
        print(" ", t[:26], "|", r["kind"], r["size"], "|", (r.get("sheet") or {}).get("name"), len((r.get("sheet") or {}).get("rows", [])), r.get("parseErr", ""))
