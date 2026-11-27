import { buildArrangement, unionOutline } from './generate-levels.mjs'
import { bounds } from '../src/core/polygon.js'
let seed=1
const rnd=()=>{seed=(seed*1664525+1013904223)>>>0; return seed/4294967296}
let found=0
for(let i=0;i<5000 && found<5;i++){
  const placed=buildArrangement(rnd,240); if(!placed) continue
  const outline=unionOutline(placed); if(!outline) continue
  const b=bounds(outline)
  if(b.height < b.width*1.1 || b.height<4) continue
  const top=outline.filter(p=>p.y<=b.minY+0.8).map(p=>p.x).sort((a,b)=>a-b)
  let groups=0; let last=-99
  for(const x of top){ if(x-last>0.6)groups++; last=x }
  if(groups<2) continue
  console.log('candidate',found, JSON.stringify(outline.map(p=>[p.x,p.y])))
  if(found===4) console.log('solution', JSON.stringify(placed.map(p=>[p.type,Number(p.center.x.toFixed(6)),Number(p.center.y.toFixed(6)),(p.type==='medium'?45:0)+p.turns*90,p.flipped?1:0])))
  found++
}
console.log('found',found)
