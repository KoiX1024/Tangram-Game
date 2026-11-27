# 参考数据来源

## OMerkl/Tangram（MIT）

- 仓库：https://github.com/OMerkel/Tangram
- 文件：`html5/src/js/challenges.js`
- 用途：读取经典七巧板动物剪影路径与 7 块拼块变换，还原到游戏坐标系。

## KiloGram Tangrams

- 仓库：https://github.com/lil-lab/kilogram
- 文件：`dataset/full.json`（标注）、`dataset/tangrams-svg/*.svg`（图形）
- 数据集标注为 MIT；但 SVG 图形数字化自 J. Slocum《The Tangram Book》（2003），
  按 Princeton Library 声明仅供教育与研究用途。本仓库仅将其作为开发期参考，
  若用于公开分发需自行确认授权。

`tools/collect-kilogram-candidates.mjs` 会为同一动物下载多个候选图形，人工挑选后由
`tools/build-card-levels.mjs` 生成正式关卡。当前 100 关中有部分剪影来自 KiloGram，
若计划公开商业化分发，请先确认上述授权；仅使用 OMerkl（MIT）与手工关卡的版本可通过
调整 `build-card-levels.mjs` 的映射表退回。

两个来源的原始文件都只存在于 `tools/reference/`，不会进入小工具上传包。
