#!/usr/bin/env python3
"""把 index.html + style.css + app.js + data.js 打包成单文件 index.html。"""
import os, re
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
dev = open(os.path.join(SITE, "src", "dev-index.html"), encoding="utf-8").read()
css = open(os.path.join(SITE, "assets", "style.css"), encoding="utf-8").read()
app = open(os.path.join(SITE, "assets", "app.js"), encoding="utf-8").read()
data = open(os.path.join(SITE, "data.js"), encoding="utf-8").read()

html = dev.replace('<link rel="stylesheet" href="assets/style.css">',
                   "<style>\n" + css + "\n</style>")
html = html.replace('<script src="data.js"></script>', "<script>\n" + data + "\n</script>")
html = html.replace('<script src="assets/app.js"></script>', "<script>\n" + app + "\n</script>")
assert "assets/style.css" not in html and "assets/app.js" not in html
open(os.path.join(SITE, "index.html"), "w", encoding="utf-8").write(html)
print("单文件 index.html:", os.path.getsize(os.path.join(SITE, "index.html")) // 1024, "KB")
