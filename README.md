# 兽影

兽影（Tangram）是一个本地浏览器拼图游戏：用七块拼出动物剪影。纯 Web HTML/CSS/JS，零运行时第三方依赖，完全免费、无广告、无内购。

100 个关卡按顺序解锁，逐关推进；进度、设置和成绩保存在浏览器 `localStorage`，刷新或重新打开页面后继续。可部署到任意静态站点，包括 GitHub Pages。

## 目录结构

```text
src/
  app.js              应用入口、页面路由、手势与产品逻辑
  core/               向量、多边形、拼块、判定、吸附、关卡 schema
  data/               100 关数据、章节目录、成就定义
  game/               单局会话、计时、星级、撤销
  platform/           浏览器能力：存储、音频、振动、屏幕常亮
  render/canvas.js    Canvas 2D 渲染
  storage/progress.js 进度、解锁与统计
  styles/main.css     深色极简 UI
public/               静态站点资源：about.html、robots.txt、llms.txt、og.png、favicon
editor/               开发期关卡编辑器（不进入发布包）
tools/                构建、关卡生成器与参考素材
tests/                几何、判定、会话、解锁测试
```

## 常用命令

```bash
npm install

npm run dev              # 开发预览：http://localhost:5173/
npm run dev:editor       # 关卡编辑器：http://localhost:5173/editor/index.html
npm test                 # 单元测试
npm run generate:levels  # 重新生成 100 关（覆盖 src/data/levels.js）
npm run render:fit       # 目标剪影 / 拼出的七巧板对照页：editor/fit-sheet.html
npm run build            # vite 构建 + 生成 index.html、sitemap.xml
npm run preview          # 本地预览构建产物
```

## 实现要点

- **判定**：剪影面积恒为 8；7 块全部在剪影内、两两无正面积重叠 ⇒ 并集恰好覆盖剪影。无需运行时布尔运算库。
- **关卡**：`npm run generate:levels` 依次执行「下载剪影 → 手绘补充 → 拼块拟合 → 生成关卡」。每个动物的剪影来自 Twemoji（CC-BY 4.0）、game-icons.net（CC-BY 3.0）或本项目手绘；拟合器用束搜索把 7 块拼块逐块贴边放置，保证并集是单一多边形，再逐关通过判定校验后固化到 `src/data/levels.js`。运行时不依赖生成器或网络。来源与署名见 `tools/reference/README.md` 和 `tools/reference/silhouettes/CREDITS.md`。
- **备选生成器**：`npm run generate:levels:hand`（手工动物模板 + 回溯求解器）、`npm run generate:levels:random`（随机拼接）。
- **解锁**：第 1 关始终开放；通关当前关卡后解锁下一关，依次推进到第 100 关。章节只作为分组，不单独设门槛。
- **存储**：使用浏览器 `localStorage`，单 key `tangram.save.v1`；没有后端，也不会上传任何数据。
- **音频与触感**：Web Audio 实时合成音效，不打包音频文件；振动使用 `navigator.vibrate`，不支持的设备静默跳过。
- **屏幕常亮**：进入关卡时尝试申请 Screen Wake Lock，浏览器不支持或拒绝时不影响游戏。
- **兼容性**：构建目标 ES2017 / Chrome 61；CSS 目标 Chrome 61。

## SEO 与 GEO

站点是单页 canvas 游戏，因此额外提供了搜索引擎与生成式搜索可读的静态内容：

- `index.html`：标题、description、canonical、Open Graph / Twitter Card、`VideoGame` + `WebSite` JSON-LD；同时保留可抓取的 `h1`、简介和 `noscript` 说明。
- `public/about.html`：玩法、100 关与章节、特色、6 条常见问题、项目说明，配有 `FAQPage` 与 `BreadcrumbList` JSON-LD，并从首页页脚链接。
- `public/llms.txt`：面向 AI 助手和生成式搜索的结构化摘要与页面清单。
- `public/robots.txt`：允许搜索引擎与主流 AI 抓取器访问，并声明 sitemap。
- `dist/sitemap.xml`：构建时生成，包含首页与介绍页，`lastmod` 为构建日期。
- `public/og.png`：1200×630 分享图；`public/favicon.svg`：站点图标。

站点地址目前固定为 `https://koix1024.github.io/Tangram-Game/`。如果更换域名，需要同步修改 `index.html`、`public/about.html` 中的 canonical / Open Graph / JSON-LD 地址和 `public/robots.txt` 的 sitemap 地址。

## GitHub Pages 部署

推送到 `main` 后由 GitHub Actions 自动构建并发布 `dist`：

1. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 工作流见 `.github/workflows/deploy.yml`：`npm ci` → `npm test` → `npm run build` → 发布 `dist`。
3. 站点地址为 `https://<用户名>.github.io/<仓库名>/`。

`dist/` 已在 `.gitignore` 中，不需要提交构建产物。构建时会按发布版本给 `app.js` 和 `style.css` 追加 `?v=` 参数（CI 用提交 SHA，本地用产物哈希），避免浏览器继续使用旧缓存。进度只保存在访问者自己的浏览器里。
