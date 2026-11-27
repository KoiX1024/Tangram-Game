// 开发期：下载动物剪影的 SVG 目标，并生成署名文件。仅用于关卡生成，不进入上传包。
// - Twemoji（CC-BY 4.0）：https://github.com/jdecked/twemoji
// - game-icons.net（CC-BY 3.0）：https://github.com/game-icons/icons
// 用法：node tools/fetch-silhouettes.mjs

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(root, 'tools', 'reference', 'silhouettes')
const TWEMOJI_CDN = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg'
const GAME_ICONS_CDN = 'https://cdn.jsdelivr.net/gh/game-icons/icons@master'

export const TWEMOJI = {
  猫: '1f408', 狗: '1f415', 兔子: '1f407', 鱼: '1f41f', 小鸟: '1f426', 鸭子: '1f986',
  天鹅: '1f9a2', 乌龟: '1f422', 企鹅: '1f427', 大象: '1f418', 马: '1f40e', 蝴蝶: '1f98b',
  青蛙: '1f438', 母鸡: '1f414', 公鸡: '1f413', 老鼠: '1f401', 松鼠: '1f43f', 狐狸: '1f98a',
  熊: '1f43b', 鹿: '1f98c', 长颈鹿: '1f992', 狮子: '1f981', 老虎: '1f405', 猴子: '1f412',
  袋鼠: '1f998', 熊猫: '1f43c', 考拉: '1f428', 狼: '1f43a', 山羊: '1f410', 绵羊: '1f411',
  奶牛: '1f404', 斑马: '1f993', 河马: '1f99b', 犀牛: '1f98f', 骆驼: '1f42b', 驴: '1facf',
  野猪: '1f417', 刺猬: '1f994', 水獭: '1f9a6', 海豹: '1f9ad', 鳄鱼: '1f40a', 蛇: '1f40d',
  蜥蜴: '1f98e', 恐龙: '1f996', 火烈鸟: '1f9a9', 孔雀: '1f99a', 鹦鹉: '1f99c', 猫头鹰: '1f989',
  老鹰: '1f985', 蜜蜂: '1f41d', 螃蟹: '1f980', 龙虾: '1f99e', 章鱼: '1f419', 海豚: '1f42c',
  鲨鱼: '1f988', 鲸鱼: '1f40b', 水母: '1fabc', 蝙蝠: '1f987', 猎豹: '1f406', 大猩猩: '1f98d',
  北极熊: '1f43b-200d-2744-fe0f', 树懒: '1f9a5', 蝎子: '1f982', 火鸡: '1f983', 凤凰: '1f426-200d-1f525',
}

export const GAME_ICONS = {
  秃鹫: 'lorc/vulture',
  鹤: 'caro-asercion/paper-crane',
  鸵鸟: 'delapouite/ostrich',
  鹈鹕: 'delapouite/eating-pelican',
  蜻蜓: 'lorc/dragonfly',
  海龟: 'delapouite/sea-turtle',
  海象: 'delapouite/walrus-head',
  鲑鱼: 'various-artists/salmon',
  鳐鱼: 'delapouite/manta-ray',
  海马: 'delapouite/seahorse',
  猞猁: 'delapouite/lynx-head',
  食蚁兽: 'caro-asercion/anteater',
  穿山甲: 'caro-asercion/pangolin',
  犰狳: 'delapouite/armadillo',
  变色龙: 'darkzaitzev/chameleon-glyph',
  螳螂: 'delapouite/praying-mantis',
  蝉: 'delapouite/cricket',
  蜘蛛: 'lorc/angular-spider',
  帝王企鹅: 'delapouite/penguin',
  狒狒: 'lorc/monkey',
}

mkdirSync(OUT_DIR, { recursive: true })
const credits = []
const failed = []

async function save(title, url, source, license) {
  const res = await fetch(url)
  if (!res.ok) {
    failed.push(`${title}(${res.status})`)
    return
  }
  writeFileSync(join(OUT_DIR, `${title}.svg`), await res.text())
  credits.push(`| ${title} | ${source} | ${license} | ${url} |`)
}

for (const [title, cp] of Object.entries(TWEMOJI)) {
  await save(title, `${TWEMOJI_CDN}/${cp}.svg`, 'Twemoji', 'CC-BY 4.0')
}
for (const [title, path] of Object.entries(GAME_ICONS)) {
  await save(title, `${GAME_ICONS_CDN}/${path}.svg`, `game-icons.net（${path.split('/')[0]}）`, 'CC-BY 3.0')
}

const header = `# 剪影来源与署名

开发期用于生成关卡剪影的外部图形，仅存放在 \`tools/reference/\`，不进入小工具上传包。
由 \`tools/fetch-silhouettes.mjs\` 下载；\`hand\` 表示本仓库手绘（\`tools/hand-silhouettes.mjs\`）。

| 动物 | 来源 | 许可 | 地址 |
|---|---|---|---|
`
writeFileSync(join(OUT_DIR, 'CREDITS.md'), header + credits.sort().join('\n') + '\n')
console.log(`下载 ${credits.length} 个剪影${failed.length ? `，失败：${failed.join('、')}` : ''}`)
