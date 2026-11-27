import { buildArrangement, unionOutline } from './generate-levels.mjs'
import { bounds } from '../src/core/polygon.js'
let seed=7
const rnd=()=>{seed=(seed*1664525+1013904223)>>>0; return seed/4294967296}
let found=0
for(let i=0;i<5000 && found<3;i++){
  const placed=buildArrangement(rnd,240); if(!placed) continue
  const outline=unionOutline(placed); if(!outline) continue
  const b=bounds(outline)
  if(b.width < b.height*1.3 || b.width<5) continue
  const right=outline.filter(p=>p.x>=b.maxX-1)
  const topRight=right.some(p=>p.y<=b.minY+1.2)
  if(!topRight) continue
  console.log('candidate',found, JSON.stringify(outline.map(p=>[p.x,p.y])))
  console.log('solution', JSON.stringify(placed.map(p=>[p.type,Number(p.center.x.toFixed(6)),Number(p.center.y.toFixed(6)),(p.type==='medium'?45:0)+p.turns*90,p.flipped?1:0])))
  found++
}
console.log('found',found)
