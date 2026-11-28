# 输出 JSON 结构（严格遵守）
每个公告一个对象，字段如下；**正文没有的信息一律填 null，绝对不要编造或推测**。
URL 只能取自 item.body 中出现的链接或 item.url，不要自己拼接。

{
  "title": "公告标题（去掉末尾 _甘肃中公教育网）",
  "employer": "招录单位/主管部门全称，或 null",
  "orgType": "事业单位 | 国有企业 | 党政机关 | 其他",
  "level": "省直 | 市州 | 县区 | 乡镇街道",
  "region": "兰州市 / 白银市 / 全省 / 甘肃省 等，取最贴切的一个",
  "headcount": 招聘总人数(int) 或 null,
  "publishedAt": "YYYY-MM-DD",
  "signupStart": "YYYY-MM-DD HH:mm" 或 "YYYY-MM-DD" 或 null,
  "signupEnd": "YYYY-MM-DD HH:mm" 或 "YYYY-MM-DD" 或 null,
  "signupMethod": "网上报名 / 现场报名 / 邮箱报名 / 网上+现场" 或 null,
  "signupUrl": "报名网址" 或 null,
  "examDate": "笔试/考试时间，如 2026-10-17 或 2026-10-17 上午9:00-11:30" 或 null,
  "examSubjects": "考试科目，如《职业能力倾向测验》《综合应用能力》" 或 null,
  "examFee": "报名考试费说明" 或 null,
  "conditions": {
    "education": "学历要求（如 全日制本科及以上）" 或 null,
    "degree": "学位要求" 或 null,
    "age": "年龄要求（保留原文表述）" 或 null,
    "major": "专业要求" 或 null,
    "household": "户籍要求" 或 null,
    "politicalStatus": "政治面貌要求" 或 null,
    "workExperience": "工作经历/年限要求" 或 null,
    "other": ["其他报考条件，逐条，如 应届毕业生、服务期、资格证书"]
  },
  "conditionText": "报考条件段落原文摘要，保留条款编号，分条用 \\n 分隔，≤900字",
  "positions": [{"name":"岗位名称","count":2,"education":"本科及以上","major":"会计学","note":"限男性"}],
  "positionsNote": "岗位表说明，如 详见附件《岗位表》" 或 null,
  "attachment": "附件名称或附件链接" 或 null,
  "officialUrl": "原公告地址（正文中出现的官网原文链接，或正文注明来源网站首页）" 或 null,
  "officialSite": "原公告发布网站名称，如 白银市人力资源和社会保障局" 或 null,
  "contact": "咨询电话" 或 null,
  "notes": ["其他要点：待遇、服务期、考察比例、是否笔试等"]
}

## 注意
- headcount 取公告明确写出的招聘总人数；标题里的“约619人”写 619。
- 日期格式统一；只写正文出现的时间，不要按经验补。
- positions：仅当正文里真的分条列出岗位（名称/人数）时才填数组；多数公告写“详见岗位表”，此时 positions 填 null，positionsNote 写说明。
- conditionText 必须来自正文原文，可压缩标点，不要改写含义。
