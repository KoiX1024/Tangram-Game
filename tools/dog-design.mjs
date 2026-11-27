// 手工设计“狗”关卡：三角身体 + 方形头 + 耳朵/尾巴/腿。
import polygonClipping from 'polygon-clipping'
import { area, convexIntersectionArea, simplifyPolygon } from '../src/core/polygon.js'

const LOCAL = {
  large: [[0, 0], [2, 0], [0, 2]],
  medium: [[0, 0], [1, 1], [-1, 1]],
  small: [[0, 0], [1, 0], [0, 1]],
  square: [[0, 0], [1, 0], [1, 1], [0, 1]],
  parallelogram: [[0, 0], [1, 0], [2, 1], [1, 1]],
}
function rotate(points, turns) {
  let out = points.map((p) => ({ x: p[0], y: p[1] }))
  for (let i = 0; i < turns; i++) out = out.map((p) => ({ x: -p.y, y: p.x }))
  return out
}
function translate(points, tx, ty) {
  return points.map((p) => ({ x: p.x + tx, y: p.y + ty }))
}
function centroid(points) {
  const a = area(points)
  let cx = 0, cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length]
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}
function union(polys, inflate=1) {
  const geoms = polys.map((poly) => {
    let src=poly
    if(inflate!==1){const cx=poly.reduce((s,p)=>s+p.x,0)/poly.length,cy=poly.reduce((s,p)=>s+p.y,0)/poly.length;src=poly.map(p=>({x:cx+(p.x-cx)*inflate,y:cy+(p.y-cy)*inflate}))}
    const pts = simplifyPolygon(src)
    const r = pts.map((q) => [q.x, q.y])
    r.push([r[0][0], r[0][1]])
    return [r]
  })
  try {
    const u = polygonClipping.union(...geoms)
    if(u.length!==1||u[0].length!==1) console.log('components',u.map(g=>area(g[0].slice(0,-1).map(p=>({x:p[0],y:p[1]}))).toFixed(2)))
    return u.length === 1 && u[0].length === 1
      ? simplifyPolygon(u[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })))
      : null
  } catch (err) {
    return null
  }
}

const baseSpecs = [
  ['large', 2, 0, 1],        // 绿色身体（左）
  ['large', 2, 2, 3],        // 红色身体（右）
  ['square', 3, 2, 0],       // 黄色头
  ['medium', 3, 4, 2],       // 紫色耳朵
  ['small', 1, 0, 2],        // 紫色尾巴
]

let best=null
const rotateP=(base,turns)=>{let q=base;for(let i=0;i<turns;i++)q=q.map(p=>({x:-p.y,y:p.x}));return q}
for(let px=2;px<=5 && !best;px++)for(let py=-2;py<=2 && !best;py++)for(let pt=0;pt<4 && !best;pt++){
  const para=translate(rotateP(LOCAL.parallelogram,pt),px,py)
  const basePolys=baseSpecs.map(([t,x,y,n])=>translate(rotate(LOCAL[t],n),x,y))
  if(basePolys.some(p=>convexIntersectionArea(para,p)>1e-8))continue
  for(let sx=-2;sx<=5 && !best;sx++)for(let sy=-2;sy<=5 && !best;sy++)for(let st=0;st<4 && !best;st++){
    const small=translate(rotateP(LOCAL.small,st),sx,sy)
    const ps=[...basePolys,para,small]
    if(ps.slice(0,6).some(p=>convexIntersectionArea(small,p)>1e-8))continue
    const o=union(ps,1.005)
    if(o&&Math.abs(area(o)-8)<0.3){best={trial:[...baseSpecs,['parallelogram',px,py,pt],['small',sx,sy,st]],outline:o}}
  }
}
if(!best){console.log('no placement');process.exit(1)}
const specs=best.trial
const polys = specs.map(([type, x, y, turns]) => translate(rotate(LOCAL[type], turns), x, y))
polys.forEach((p,i)=>console.log(i, JSON.stringify(p.map(q=>[q.x,q.y]))));
const outline = best.outline
if (!outline) {
  console.log('并集不是单一轮廓')
  process.exit(1)
}
console.log('area', area(outline).toFixed(4), 'vertices', outline.length)
console.log('outline', JSON.stringify(outline.map((p) => [p.x, p.y])))
const solution = specs.map(([type, x, y, turns]) => {
  const c = centroid(translate(rotate(LOCAL[type], turns), x, y))
  const base = type === 'medium' ? 45 : 0
  return [type, Number(c.x.toFixed(6)), Number(c.y.toFixed(6)), base + turns * 90, 0]
})
console.log('solution', JSON.stringify(solution))
