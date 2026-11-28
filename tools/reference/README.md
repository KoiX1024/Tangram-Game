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
| 网络参考图手描 | 对照 CC0 / 公有领域 / CC BY 参考图手描（`tools/reference/traced/`，由 `tools/apply-traced.mjs` 应用） | 见各条记录 | 见 `traced/batch*.json` |

每个文件的具体作者与地址见 `tools/reference/silhouettes/CREDITS.md`。
CC-BY 要求署名，发布时需在应用说明或帮助页中保留来源。

### 手描参考（traced）

- 每个手描剪影都必须在 `tools/reference/traced/batch*.json` 中登记 `source`（图片页）、`license`、`author`；缺少来源或许可的条目会报错，拒绝使用。
- 草稿与备份放在 `tools/reference/traced/unverified/` 与 `_backup/`，已在 `.gitignore` 中排除，不得用于关卡。
- CC BY-SA 图片默认不采用（派生轮廓需以相同方式共享，与闭源小游戏冲突）。设置 `ALLOW_SA=1 node tools/apply-traced.mjs` 才会采用，发布前需确认许可。

## 生成流程

1. `tools/fetch-silhouettes.mjs`：下载 Twemoji 与 game-icons 的 SVG，并生成 `CREDITS.md`。
2. `tools/hand-silhouettes.mjs`：写入手绘剪影，并更新署名行。
3. `tools/apply-traced.mjs`：应用有来源记录的网络参考图手描剪影，覆盖前两步的图形，并同步署名。
4. `tools/fit-silhouettes.mjs`：把每个剪影拟合为 7 块拼块的并集（对 0 / 0.2 / 0.4 三种膨胀目标择优，评分以原始参考图为准），结果写入 `fitted-levels.json`。
5. `tools/build-card-levels.mjs`：按 `card.txt` 顺序分章，逐关校验后写入 `src/data/levels.js`。

`tools/render-fit-sheet.mjs` 可生成「目标剪影 / 拼出的七巧板」对照页（`editor/fit-sheet.html`）用于人工检查；覆盖率低于 0.80 的关卡以红框标出。
