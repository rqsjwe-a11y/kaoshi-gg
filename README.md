# 陇原招考（Cloudflare Pages 版）

推送到 GitHub 后，在 Cloudflare Pages 里连上这个仓库即可。
构建输出目录填 `site`，构建命令留空。

- 每天 06:00（北京时间）GitHub Actions 自动抓新公告、重建页面并 push
- Cloudflare 检测到 push 自动重新部署
- 页面打开时还会自动拉最新 `data.js`，有更新就提示

详细步骤见 `Cloudflare部署步骤.md`。
