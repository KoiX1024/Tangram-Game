// 7 块拼板各有独立亮色配色；同类型按 uid 再做区分。
export const PIECE_COLORS = {
  'large-1': '#42A5F5',
  'large-2': '#26C6DA',
  'medium-1': '#66BB6A',
  'small-1': '#FFCA28',
  'small-2': '#FF7043',
  'square-1': '#AB47BC',
  'parallelogram-1': '#EF5350',
}

export const TYPE_COLORS = {
  large: '#42A5F5',
  medium: '#66BB6A',
  small: '#FFCA28',
  square: '#AB47BC',
  parallelogram: '#EF5350',
}

export function pieceColor(piece) {
  return PIECE_COLORS[piece.uid] || TYPE_COLORS[piece.type] || '#2A2F38'
}

export function lighten(color, amount) {
  const hex = color.charAt(0) === '#' ? color.slice(1) : color
  if (!/^[0-9a-f]{6}$/i.test(hex)) return color
  const value = parseInt(hex, 16)
  const mix = (part) => Math.round(part + (255 - part) * amount)
  const r = mix((value >> 16) & 255)
  const g = mix((value >> 8) & 255)
  const b = mix(value & 255)
  return `rgb(${r}, ${g}, ${b})`
}
