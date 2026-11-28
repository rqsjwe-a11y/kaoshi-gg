#!/usr/bin/env python3
"""陇原招考 · 自动更新流水线

用法：python3 pipeline.py [--pages 2] [--limit 40]

1. 抓取甘肃中公教育网 事业单位 / 国企 / 其他国企 栏目的最新列表
2. 跳过已收录公告（按标题去重）
3. 抓取新公告正文，用规则提取关键字段（报名时间 / 考试时间 / 人数 / 条件 / 原公告 …）
4. 合并进 store.json，重新生成 site/data.js 与单文件 index.html

没有把握的字段一律留空，页面不会显示空块。
"""
import argparse, json, os, re, sys, time, html as H
from datetime import datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from bing import get  # 带 UA 的简单抓取

STORE = os.path.join(ROOT, "store.json")
SITE = os.path.join(ROOT, "site")

SECTIONS = [
    ("https://gs.offcn.com/html/shiyedanwei/zhaokaoxinxi/zpgg/", 3),   # 事业单位
    ("https://gs.offcn.com/html/gqzp/", 2),                             # 国企
    ("https://gs.offcn.com/html/gqzp/qita/", 1),                        # 其他国企
    ("https://gs.offcn.com/html/jiaoshi/", 2),                          # 教师招聘
    ("https://gs.offcn.com/html/yiliaoweisheng/zhaokaoxinxi/zpgg/", 2), # 医疗卫生
    ("https://gs.offcn.com/html/zhaojing/", 2),                         # 招警/辅警
    ("https://gs.offcn.com/html/sanzhiyifu/", 1),                       # 三支一扶
]
CITY = ["甘肃", "兰州", "天水", "白银", "金昌", "嘉峪关", "酒泉", "张掖", "武威", "定西",
        "平凉", "庆阳", "陇南", "临夏", "甘南", "敦煌", "玉门"]
SOE = ["国网", "金川", "酒钢", "白银有色", "兰石", "电投", "能化", "靖煤", "窑街", "华亭煤",
       "建投", "公航旅", "交建", "水投", "引洮", "银行", "农信", "烟草", "铁路", "中石油",
       "玉门油田", "长庆", "华能", "大唐", "国家能源", "中核", "中车", "移动", "联通", "电信",
       "中石化", "中建", "中铁", "浙能", "中材", "农发", "物流", "金控", "地震局", "气象局"]
BAD = ["每日一练", "模拟题", "试题", "解析", "课程", "讲座", "图书", "备考", "分数线", "成绩",
       "资格复审", "面试", "体检", "考察", "拟聘", "公示", "报名入口", "准考证", "考场",
       "真题", "题库", "网课", "直播", "公开课", "温馨提示", "出行", "核减", "核销", "调整公告",
       "圆满完成", "通知", "注意事项", "后续环节", "体能测试", "资格", "报名人数",
       "分数线", "分配指标", "历年", "解读", "大纲", "准考证打印", "报名数据",
       "拟聘用", "政审", "体检结论", "进入后备库", "公告汇总", "每日",
       "报考条件", "报考程序", "报名流程", "考试内容", "专业要求", "招聘条件",
       "写作指导", "职业道德", "备考", "练习", "题型", "知识点", "模拟卷",
       "如何", "指南", "解读", "现场", "笔试确认"]

def num(x):
    if x is None:
        return None
    d = re.sub(r"\D", "", str(x))
    return int(d) if d else None

def cn_date(y, m, d):
    y, m, d = num(y), num(m), num(d)
    if not (y and m and d):
        return None
    if not (2000 <= y <= datetime.now().year + 3 and 1 <= m <= 12 and 1 <= d <= 31):
        return None
    return f"{y:04d}-{m:02d}-{d:02d}"

def first(pat, text, gi=1):
    m = re.search(pat, text)
    return m.group(gi).strip() if m else None

def clean(s):
    if s is None:
        return None
    s = re.sub(r"\s+", " ", s).strip(" ：:，。；、")
    return s or None

# ------------------------------------------------------------------ 字段规则
def extract_signup(body):
    """返回 (start, end)"""
    txt = body.replace("\n", " ")
    pats = [
        # 2026年9月7日9:00至9月11日18:00
        r"报名[^。；\n]{0,12}?(\d{4})年(\d{1,2})月(\d{1,2})日[^\d]{0,10}?(?:至|到|—|－|-|~|～)\s*(\d{4}年)?(\d{1,2})月(\d{1,2})日",
        # 2026年11月20日-26日（同月）
        r"报名[^。；\n]{0,12}?(\d{4})年(\d{1,2})月(\d{1,2})日[^\d]{0,6}?(?:至|到|—|－|-|~|～)\s*(\d{1,2})日",
        # 11月20日至11月26日（无年份）
        r"报名[^。；\n]{0,12}?(\d{1,2})月(\d{1,2})日[^\d]{0,6}?(?:至|到|—|－|-|~|～)\s*(?:\d{4}年)?(\d{1,2})月(\d{1,2})日",
        # 2026年9月7日至9月11日（无“报名”前缀，全文兜底）
        r"(\d{4})年(\d{1,2})月(\d{1,2})日[^\d]{0,10}?(?:至|到|—|－|-|~|～)\s*(?:\d{4}年)?(\d{1,2})月(\d{1,2})日",
    ]
    for i, p in enumerate(pats):
        m = re.search(p, txt)
        if not m:
            continue
        g = m.groups()
        if i == 0:
            y1, m1, d1, y2, m2, d2 = g
            s1, s2 = cn_date(y1, m1, d1), cn_date(y2 or y1, m2, d2)
        elif i == 1:
            y1, m1, d1, d2 = g
            s1, s2 = cn_date(y1, m1, d1), cn_date(y1, m1, d2)
        elif i == 2:
            m1, d1, m2, d2 = g
            y = datetime.now().year
            s1, s2 = cn_date(y, m1, d1), cn_date(y, m2, d2)
        else:
            y1, m1, d1, m2, d2 = g
            s1, s2 = cn_date(y1, m1, d1), cn_date(y1, m2, d2)
        if not s1:
            continue
        if s2 and s2 < s1:
            s2 = s1
        return s1, s2
    return None, None

def extract_exam(body):
    txt = body.replace("\n", " ")
    m = re.search(r"(?:笔试|考试|笔试时间|考试时间)[^。；\n]{0,12}?(?:定于|于|为|：|:)?\s*(\d{4})年(\d{1,2})月(\d{1,2})日", txt)
    if m:
        d = cn_date(*m.groups())
        if d:
            return d
    m = re.search(r"(?:笔试|考试)[^。；\n]{0,10}?(\d{1,2})月(\d{1,2})日", txt)
    if m:
        d = cn_date(datetime.now().year, m.group(1), m.group(2))
        if d:
            return d
    return None

def extract_headcount(title, body):
    m = re.search(r"(\d{2,5})\s*(?:名|人)", title)
    if m:
        return int(m.group(1))
    m = re.search(r"招聘(?:人数|计划|名额)?[^。\n]{0,8}?(\d{2,5})\s*(?:名|人)", body)
    return int(m.group(1)) if m else None

def extract_subjects(body):
    m = re.search(r"(?:笔试|考试)科目[^。\n]{0,4}([^\n。]{4,60})", body)
    if m:
        return clean(m.group(1))
    subs = re.findall(r"《([^》]{2,20})》", body[:4000])
    subs = [s for s in subs if any(k in s for k in ["能力", "知识", "测验", "综合", "专业", "科目"])]
    return "、".join(dict.fromkeys(subs)) or None

def extract_conditions(body):
    cond = {}
    txt = body
    for m in re.finditer(r"(?:学历|文化程度)[^。\n]{0,6}(?:为|要求|：|:)?\s*([^\n。；]{2,60})", txt):
        v = clean(m.group(1)) or ""
        if "周岁" in v or "年龄" in v:
            continue
        if any(k in v for k in ["本科", "专科", "大专", "研究生", "硕士", "博士", "及以上", "全日制"]):
            cond["education"] = v
            break
    m = re.search(r"年龄[^。\n]{0,8}?(\d{2})\s*周岁[^\n。；]{0,40}", txt)
    if m:
        cond["age"] = clean(m.group(0))
    m = re.search(r"(专业要求|所学专业)[^。\n]{0,4}?([^\n。；]{2,60})", txt)
    if m:
        cond["major"] = clean(m.group(2))
    m = re.search(r"(户籍|生源地)[^。\n]{0,6}?([^\n。；]{2,50})", txt)
    if m and "不限" in m.group(2) or (m and "限" in m.group(2)):
        cond["household"] = clean(m.group(0))
    other = []
    for kw in ["应届", "中共党员", "工作经历", "服务期", "资格证"]:
        m = re.search(r"[^\n。；]{0,30}" + kw + r"[^\n。；]{0,40}", txt)
        if m:
            other.append(clean(m.group(0)))
    if other:
        cond["other"] = list(dict.fromkeys(other))[:5]
    return {k: v for k, v in cond.items() if v}

def extract_condition_text(body):
    m = re.search(r"(?:报考|应聘|报名)(?:人员)?(?:应|须)?(?:具备|符合)?(?:以下)?(?:基本)?条件", body)
    if not m:
        m = re.search(r"（一）", body)
    if not m:
        return None
    seg = body[m.start(): m.start() + 1400]
    end = re.search(r"(报名(?:时间|方式|程序)|招聘(?:程序|方式)|（二）|二、|三、)", seg[10:])
    if end:
        seg = seg[: 10 + end.start()]
    lines = [clean(x) for x in re.split(r"\n|(?=\d+[.．、])", seg)]
    lines = [x for x in lines if x and len(x) > 6]
    return "\n".join(lines)[:900] or None

def extract_urls(body):
    urls = re.findall(r"https?://[^\s，。；、）)\"'<>]+", body)
    official = next((u for u in urls if re.search(r"\.gov\.cn|\.edu\.cn", u)), None)
    signup = next((u for u in urls if re.search(r"ks\.rst\.gansu\.gov\.cn|报名|zhaopin|hr\.|job", u)), None)
    return official, signup

def extract_note(body, kw):
    m = re.search(r"[^\n。]{0,20}" + kw + r"[^\n。]{0,60}", body)
    return clean(m.group(0)) if m else None

def extract_contact(body):
    m = re.search(r"(?:咨询|联系)电话[^0-9]{0,6}([0-9\-—－、，, ]{7,40})", body)
    if m:
        return clean(m.group(1))
    m = re.search(r"(0\d{2,3}[-—－]\d{7,8})", body)
    return m.group(1) if m else None

def guess_org(title, body):
    m = re.search(r"(?:招聘单位|用人单位)[^。\n]{0,4}[：:]\s*([^\n。；]{3,40})", body)
    if m:
        return clean(m.group(1))
    m = re.match(r"(\d{4}年)?(?:甘肃省|甘肃)?([^，,]{2,20}?)(?:面向|公开)?招聘", title)
    return clean(m.group(2)) if m else None

def kind_of(title):
    if re.search(r"辅警|警务辅助|网格员|社区工作者|三支一扶|村文书|大学生村官|专职消防|协管|公益岗|公益性岗位", title):
        return "基层项目"
    if re.search(r"集团|公司|电力|铁路|银行|钢|煤|油田|石化|移动|联通|电信|烟草|控股|管道|能源", title):
        return "国有企业"
    if re.search(r"医院|卫生|疾控|医疗|卫生院|保健院|康复|中医|药监|护理|临床医学", title):
        return "医疗卫生"
    if re.search(r"教师|学校|师范|特岗|中小学|幼儿园|辅导员|讲师|教研|附中|附小", title):
        return "教师招聘"
    if re.search(r"纪委|监委|法院|检察院|公安|政府办公室", title) and "事业单位" not in title:
        return "党政机关"
    return "事业单位"

def region_of(text):
    for c in CITY:
        if c in text:
            return ("甘肃省" if c in ("甘肃",) else (c + ("州" if c in ("临夏", "甘南") else "市")))
    return "甘肃省"

def build_record(url, title, body, published):
    official, signup = extract_urls(body)
    s, e = extract_signup(body)
    rec = {
        "title": title,
        "employer": guess_org(title, body),
        "orgType": kind_of(title),
        "level": "省直" if re.search(r"甘肃省|省直|省委|省属", title) else "市州",
        "region": region_of(title),
        "headcount": extract_headcount(title, body),
        "publishedAt": published,
        "signupStart": s, "signupEnd": e,
        "signupMethod": "网上报名" if "网上报名" in body else ("现场报名" if "现场报名" in body else None),
        "signupUrl": signup,
        "examDate": extract_exam(body),
        "examSubjects": extract_subjects(body),
        "examFee": extract_note(body, "报名费|考试费"),
        "conditions": extract_conditions(body),
        "conditionText": extract_condition_text(body),
        "positions": None,
        "positionsNote": extract_note(body, "岗位表|岗位列表|职位表|岗位信息表"),
        "attachment": None,
        "officialUrl": official,
        "officialSite": None,
        "contact": extract_contact(body),
        "notes": ["本条由自动采集生成，个别字段可能有缺，请以原公告为准"],
        "docUrl": url,
        "source": "甘肃中公教育网转载",
        "files": [],
        "auto": True,
    }
    return rec

# ------------------------------------------------------------------ 抓取
def list_page(url, page):
    u = url if page == 1 else f"{url}{page}.html"
    h = get(u)
    out = []
    for m in re.finditer(r'<a href="(//gs\.offcn\.com/html/\d{4}/\d{2}/\d+\.html)"[^>]*>(?:<[^>]+>)*([^<]{6,120})<', h):
        out.append(("https:" + m.group(1), H.unescape(m.group(2)).strip()))
    return out

GANSU_SOE = ["金川", "酒钢", "白银有色", "兰石", "甘肃能化", "靖煤", "窑街", "公航旅",
             "甘肃建投", "甘肃水投", "引洮", "甘肃金控", "浙能甘肃", "中材科技（酒泉）",
             "国网甘肃省", "甘肃电力交易", "兰州局", "甘肃能源化工", "华能庆阳", "长庆",
             "玉门油田", "兰州石化", "中核四0四", "甘肃烟草", "甘肃省烟草", "甘肃移动",
             "甘肃联通", "甘肃电信", "甘肃银行", "兰州银行", "农信", "甘肃物流",
             "国际物流集团", "酒泉", "天水", "白银", "张掖", "平凉", "庆阳", "定西",
             "陇南", "临夏", "甘南", "武威", "金昌", "嘉峪关", "兰州"]

def relevant(t):
    if not any(k in t for k in ["招聘", "引才", "招募", "选调", "招录"]):
        return False
    if any(b in t for b in BAD):
        return False
    # 必须与甘肃相关：标题含甘肃/市州，或是在甘单位
    return ("甘肃" in t) or any(c in t for c in CITY) or any(g in t for g in GANSU_SOE)

def detail(url):
    h = get(url)
    i = h.find('class="zs_show_content"')
    if i < 0:
        return None, None, None
    seg = h[i:i + 150000]
    for end in ['class="fxend_line"', 'class="separate_hr"', 'zs_show_tag']:
        j = seg.find(end)
        if j > 0:
            seg = seg[:j]
    seg = re.sub(r"<(script|style).*?</\1>", "", seg, flags=re.S)
    seg = re.sub(r"<br\s*/?>", "\n", seg)
    seg = re.sub(r"</(p|div|h\d|li|tr)>", "\n", seg)
    seg = re.sub(r"<[^>]+>", "", seg)
    body = H.unescape(seg)
    body = re.sub(r"[ \t\u3000]+", " ", body)
    body = re.sub(r"\n\s*\n+", "\n", body).strip()
    m = re.search(r"<title>(.*?)</title>", h, re.S)
    title = H.unescape(m.group(1)).split("_甘肃中公")[0].strip() if m else ""
    dm = re.search(r"(\d{4}-\d{2}-\d{2})", h)
    pub = dm.group(1) if dm else datetime.now().strftime("%Y-%m-%d")
    return title, body, pub

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", type=int, default=2)
    ap.add_argument("--limit", type=int, default=30)
    a = ap.parse_args()

    store = json.load(open(STORE, encoding="utf-8")) if os.path.exists(STORE) else []
    have = {r["title"] for r in store}
    print(f"已有 {len(store)} 条")

    cand = {}
    for url, pages in SECTIONS:
        for p in range(1, min(pages, a.pages) + 1):
            try:
                for link, t in list_page(url, p):
                    if relevant(t) and t not in have:
                        cand.setdefault(link, t)
            except Exception as e:
                print("  列表失败", url, p, type(e).__name__)
            time.sleep(0.3)
    print(f"发现新公告 {len(cand)} 条")

    added = 0
    for link, t in list(cand.items())[: a.limit]:
        try:
            title, body, pub = detail(link)
            if not body or len(body) < 300:
                continue
            try:
                rec = build_record(link, title or t, body, pub)
            except Exception as inner:
                print("  字段提取异常，降级保存", title[:24], type(inner).__name__)
                rec = {"title": title or t, "orgType": "事业单位", "region": "甘肃省",
                       "publishedAt": pub, "docUrl": link, "files": [], "auto": True,
                       "notes": ["本条为自动采集，字段未完整提取，请以原公告为准"]}
            store.append(rec)
            added += 1
            print(f"  + {title[:40]} 报名 {rec['signupStart']}~{rec['signupEnd']} 考试 {rec['examDate']}")
        except Exception as e:
            print("  抓取失败", t[:24], type(e).__name__)
        time.sleep(0.4)

    # 按发布时间排序
    store.sort(key=lambda r: r.get("publishedAt") or "", reverse=True)
    json.dump(store, open(STORE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"新增 {added} 条，共 {len(store)} 条 -> store.json")

if __name__ == "__main__":
    main()
