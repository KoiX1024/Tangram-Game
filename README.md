# 七巧板拼图（小红书小工具）

硬核七巧板拼图，首发仅面向小红书「小工具」容器。纯 Web HTML/CSS/JS，零运行时第三方依赖，完全免费、无广告、无内购。

## 目录结构

```text
src/
  app.js              应用入口、页面路由、手势与产品逻辑
  core/               向量、多边形、拼块、判定、吸附、关卡 schema
  data/               100 关数据、章节目录、成就定义
  game/               单局会话、计时、星级、撤销
  platform/           容器能力适配：存储、排行榜、振动、音频、窗口、常亮、分享
  render/canvas.js    Canvas 2D 渲染
  storage/progress.js 进度与统计
  styles/main.css     深色极简 UI
editor/               开发期关卡编辑器（不进入上传包）
tools/                构建、包体检查、打包、关卡生成器
tests/                几何、判定、会话、排行榜分数测试
```

## 常用命令

```bash
npm install

npm run dev              # 开发预览：http://localhost:5173/
npm run dev:editor       # 关卡编辑器：http://localhost:5173/editor/index.html
npm test                 # 单元测试
npm run generate:levels  # 重新生成 100 关（覆盖 src/data/levels.js）
npm run render:fit          # 目标剪影 / 拼出的七巧板对照页：editor/fit-sheet.html
npm run build            # vite 构建 + 生成生产 index.html
npm run verify:package   # 检查 dist 是否符合容器包规范
npm run zip              # 生成 dist/tangram.zip
```

## 实现要点

- **判定**：剪影面积恒为 8；7 块全部在剪影内、两两无正面积重叠 ⇒ 并集恰好覆盖剪影。无需运行时布尔运算库。
- **关卡**：`npm run generate:levels` 依次执行「下载剪影 → 手绘补充 → 拼块拟合 → 生成关卡」。每个动物的剪影来自 Twemoji（CC-BY 4.0）、game-icons.net（CC-BY 3.0）或本项目手绘；拟合器用束搜索把 7 块拼块逐块贴边放置，保证并集是单一多边形，再逐关通过判定校验后固化到 `src/data/levels.js`。运行时不依赖生成器或网络。来源与署名见 `tools/reference/README.md` 和 `tools/reference/silhouettes/CREDITS.md`。
- **备选生成器**：`npm run generate:levels:hand`（手工动物模板 + 回溯求解器）、`npm run generate:levels:random`（随机拼接）。
- **存储**：容器内使用平台 `Storage`，普通浏览器（开发预览、GitHub Pages）退回 `localStorage`，单 key 均为 `tangram.save.v1`。
- **排行榜**：平台内测榜 + 本地降级。未授权或旧客户端隐藏入口；榜单缓存 60 秒，缓存未就绪按 500ms/1s/2s/4s 退避重试。
- **音频**：Web Audio 实时合成，不打包音频文件。
- **兼容性**：构建目标 ES2017 / Chrome 61；CSS 目标 Chrome 61。

## GitHub Pages 部署

推送到 `main` 后由 GitHub Actions 自动构建并发布 `dist`：

1. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 工作流见 `.github/workflows/deploy.yml`：`npm ci` → `npm test` → `npm run build` → 发布 `dist`。
3. 站点地址为 `https://<用户名>.github.io/<仓库名>/`。

`dist/` 已在 `.gitignore` 中，不需要提交构建产物。网页版没有容器 Storage，进度会写入浏览器 `localStorage`（key `tangram.save.v1`），刷新后保留；排行榜入口在网页版自动隐藏。

## 发布前

1. 向平台上传页获取**当前口令**，按口令下载对应版本 Skill、解压并阅读 `SKILL.md`。
2. 按 Skill 要求对 `dist/tangram.zip` 做最终校验、修复与重新打包。
3. 上传时必须勾选「用户头像昵称授权」，否则排行榜接口会按未授权失败处理。
4. 在 Android 10+ / iOS 18.4+ 真机完成验收。

> 能力清单（`miniapp-sandbox.xiaohongshu.com/minitool/doc`）不能代替上传页口令；每次发布都要使用上传页给出的最新口令。
