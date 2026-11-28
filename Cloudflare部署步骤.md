# 部署到 Cloudflare Pages（任何人不登录都能打开）

## 一、先把代码推到 GitHub
1. 打开 github.com → New repository → 名字比如 `gansu-jobs` → **Public** → Create。
2. 把本文件夹里的所有内容传上去（网页上传也行：Add file → Upload files，把整个文件夹拖进去）。
   命令行方式：
   ```bash
   cd deploy-repo
   git init && git add . && git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/你的用户名/gansu-jobs.git
   git push -u origin main
   ```
3. 仓库 → Settings → Actions → General → Workflow permissions 选 **Read and write permissions** → Save。
   （不设这一步，定时任务没法把新数据提交回来。）

## 二、再接 Cloudflare Pages
1. 打开 dash.cloudflare.com → 左侧 **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 授权 GitHub，选中 `gansu-jobs` 仓库 → Begin setup。
3. 填写：
   - Project name：`gansu-jobs`（决定网址 `gansu-jobs.pages.dev`）
   - Framework preset：**None**
   - Build command：**留空**
   - Build output directory：`site`
4. Save and Deploy。等 1 分钟左右，网址就有了：`https://gansu-jobs.pages.dev`

## 三、让它自己更新
- GitHub Actions 每天 06:00 跑一次：抓新公告 → 重建 → push。
- Cloudflare 看到 push 就自动重新部署，通常 1 分钟内生效。
- 想立刻更新一次：仓库 → Actions → 每日更新招聘数据 → Run workflow。

## 四、可选
- 绑定自己的域名：Pages 项目 → Custom domains。
- 改更新时间：编辑 `.github/workflows/update.yml` 里的 cron（UTC 时间，22:00 = 北京 06:00）。
- 改采集范围：编辑 `pipeline.py` 顶部的 `SECTIONS`，加减栏目地址和翻页数。

## 常见问题
- **页面打开还是旧数据？** Cloudflare 有缓存，等 1 分钟或 Ctrl+F5；页面本身也会自动拉 data.js 比较版本。
- **Actions 失败？** 多半是中公网临时抽风，重跑一次即可（GitHub → Actions → Re-run）。
- **想只更新数据不改代码？** 本地执行 `python pipeline.py && python build.py` 再 push。
