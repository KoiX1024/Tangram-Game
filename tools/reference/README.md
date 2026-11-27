# 剪影参考数据来源

关卡剪影来自 `tools/reference/silhouettes/` 下的 100 个 SVG（每个动物一个文件），
由 `npm run generate:levels` 的前两步生成或下载。这些文件只用于开发期关卡生成，
不会进入小工具上传包；运行时只使用 `src/data/levels.js` 中固化的轮廓与解法。

## 来源

| 来源 | 内容 | 许可 | 地址 |
|---|---|---|---|
| Twemoji 15.1.0 | 65 个动物 emoji 图形（`tools/fetch-silhouettes.mjs`） | CC-BY 4.0 | https://github.com/jdecked/twemoji |
| game-icons.net | 20 个动物剪影图标（`tools/fetch-silhouettes.mjs`） | CC-BY 3.0 | https://github.com/game-icons/icons |
| 本项目手绘 | 15 个无现成图形的动物，以及 22 个覆盖率偏低的重绘（`tools/hand-silhouettes.mjs`） | 本项目原创 | — |

每个文件的具体作者与地址见 `tools/reference/silhouettes/CREDITS.md`。
CC-BY 要求署名，发布时需在应用说明或帮助页中保留来源。

## 生成流程

1. `tools/fetch-silhouettes.mjs`：下载 Twemoji 与 game-icons 的 SVG，并生成 `CREDITS.md`。
2. `tools/hand-silhouettes.mjs`：写入手绘剪影，并追加署名行。
3. `tools/fit-silhouettes.mjs`：把每个剪影拟合为 7 块拼块的并集，结果写入 `fitted-levels.json`。
4. `tools/build-card-levels.mjs`：按 `card.txt` 顺序分章，逐关校验后写入 `src/data/levels.js`。

`tools/render-fit-sheet.mjs` 可生成「目标剪影 / 拼出的七巧板」对照页（`editor/fit-sheet.html`）用于人工检查；覆盖率低于 0.80 的关卡以红框标出。
