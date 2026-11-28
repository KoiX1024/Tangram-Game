// 基础向量工具。所有几何计算使用世界单位：小三角直角边 = 1。

export const EPS = 1e-9
export const AREA_EPS = 1e-4
// 拼块允许贴近剪影边界（贴边解的顶点距边界约 1e-6），但不允许明显伸出；
// 0.01 单位约合小三角直角边的 1%，视觉上是一条发丝。
export const DIST_EPS = 0.01

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y }
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y }
}

export function mul(a, k) {
  return { x: a.x * k, y: a.y * k }
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y
}

export function cross(a, b) {
  return a.x * b.y - a.y * b.x
}

export function len(a) {
  return Math.hypot(a.x, a.y)
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function distSq(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

export function rotate(v, rad) {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

export function angle(v) {
  return Math.atan2(v.y, v.x)
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v
}

export function degToRad(deg) {
  return (deg * Math.PI) / 180
}

export function radToDeg(rad) {
  return (rad * 180) / Math.PI
}

export function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2)
  if (a <= -Math.PI) a += Math.PI * 2
  if (a > Math.PI) a -= Math.PI * 2
  return a
}

export function angleDiff(a, b) {
  return Math.abs(normalizeAngle(a - b))
}

export function lerp(a, b, t) {
  return a + (b - a) * t
}

export function nearly(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps
}
