import { clamp } from '../game/board'
import type { Game, Active } from '../game/game'
import type { Camera } from './session'

export type View = { w: number; h: number; left: number; top: number; zoom: number }
export function frame(cam: Camera, size: number, w: number, h: number): View {
  const z = (cam.zoom = Math.max(Math.min(w, h) / size, Math.min(74, cam.zoom)))
  const halfW = w / z / 2,
    halfH = h / z / 2
  cam.x = halfW >= size / 2 ? size / 2 : clamp(cam.x, halfW, size - halfW)
  cam.y = halfH >= size / 2 ? size / 2 : clamp(cam.y, halfH, size - halfH)
  return { w, h, left: cam.x - halfW, top: cam.y - halfH, zoom: z }
}
export function canvasContext(canvas: HTMLCanvasElement, w: number, h: number) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  return ctx
}
export const palette = [
  '',
  '#2969cf',
  '#07835c',
  '#dc483e',
  '#6144c6',
  '#984527',
  '#157a85',
  '#151a26',
  '#666',
]
export const coveredColor = (contrast: boolean) => (contrast ? '#afb9cc' : '#dce1e9')
const tileGap = (z: number) => (z < 10 ? 0.35 : 0.9)

// Share the exact outline between the board and the temporary dig cover.
export function coveredTile(path: CanvasPath, x: number, y: number, z: number) {
  const gap = tileGap(z)
  const width = z - 2 * gap
  if (z >= 15) path.roundRect(x + gap, y + gap, width, width, z * 0.12)
  else path.rect(x + gap, y + gap, width, width)
}

function tile(
  ctx: CanvasRenderingContext2D,
  g: Game,
  i: number,
  x: number,
  y: number,
  z: number,
  contrast: boolean,
  faded: boolean,
) {
  const open = !!g.open[i],
    flag = g.flags[i],
    mine = g.status === 'lost' && !!g.mines[i]
  ctx.fillStyle = '#fff'
  ctx.fillRect(x, y, z + 0.2, z + 0.2)
  ctx.fillStyle =
    i === g.hit
      ? '#ff8065'
      : g.safe[i]
        ? '#acedd4'
        : flag === 2
          ? '#ffd4ce'
          : flag
            ? '#ffead8'
            : open
              ? '#f6f7f9'
              : g.rocks[i] === 2
                ? '#c4b49f'
                : coveredColor(contrast)
  if (z >= 15 && !open) {
    ctx.beginPath()
    coveredTile(ctx, x, y, z)
    ctx.fill()
  } else {
    const gap = tileGap(z)
    ctx.fillRect(x + gap, y + gap, z - 2 * gap, z - 2 * gap)
  }
  const n = g.numbers[i]
  if (z < 6) return
  const cx = x + z / 2,
    cy = y + z / 2
  if (g.safe[i]) {
    ctx.strokeStyle = '#036858'
    ctx.lineWidth = Math.max(1.3, z * 0.08)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - z * 0.2, cy)
    ctx.lineTo(cx - z * 0.04, cy + z * 0.14)
    ctx.lineTo(cx + z * 0.21, cy - z * 0.16)
    ctx.stroke()
  } else if (flag === 1 && !(g.status === 'lost' && !mine)) {
    ctx.fillStyle = '#e05522'
    ctx.beginPath()
    ctx.moveTo(cx - z * 0.14, cy - z * 0.26)
    ctx.lineTo(cx + z * 0.23, cy - z * 0.08)
    ctx.lineTo(cx - z * 0.14, cy + z * 0.04)
    ctx.fill()
    ctx.fillStyle = '#473539'
    ctx.fillRect(cx - z * 0.18, cy - z * 0.27, z * 0.05, z * 0.51)
    ctx.fillRect(cx - z * 0.28, cy + z * 0.21, z * 0.32, z * 0.055)
  } else if (mine || flag === 2) {
    ctx.fillStyle = '#272331'
    ctx.beginPath()
    ctx.arc(cx, cy, z * 0.19, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = ctx.fillStyle
    ctx.lineWidth = z * 0.055
    ctx.beginPath()
    for (let k = 0; k < 4; k++) {
      let a = k * 0.7854
      ctx.moveTo(cx + z * 0.29 * Math.sin(a), cy + z * 0.29 * Math.cos(a))
      ctx.lineTo(cx - z * 0.29 * Math.sin(a), cy - z * 0.29 * Math.cos(a))
    }
    ctx.stroke()
  } else if ((open && n) || g.rocks[i] === 2 || flag) {
    ctx.fillStyle = !open
      ? '#80341c'
      : !g.visible(i) || contrast
        ? '#111'
        : (palette[n] ?? '#52299e')
    ctx.font = `bold ${z * (n >= 10 ? 0.45 : 0.55)}px "Pretendard Variable", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (faded) ctx.globalAlpha = 0.13
    ctx.fillText(flag ? '×' : !open ? '⛏' : !g.visible(i) ? '?' : String(n), cx, cy + z * 0.035)
    ctx.globalAlpha = 1
  }
}
export function paint(
  ctx: CanvasRenderingContext2D,
  g: Game,
  v: View,
  contrast: boolean,
  hover: number,
  partial?: number[],
) {
  const { w, h, top, left, zoom: z } = v
  const fog = g.cursed('fog') && g.status === 'playing'
  const focus = hover < 0 ? g.last : hover
  function cell(i: number) {
    const col = i % g.size,
      row = Math.floor(i / g.size),
      x = (col - left) * z,
      y = (row - top) * z
    if (x < -z || y < -z || x > w || y > h) return
    tile(
      ctx,
      g,
      i,
      x,
      y,
      z,
      contrast,
      fog &&
        Math.max(Math.abs(col - (focus % g.size)), Math.abs(row - Math.floor(focus / g.size))) > 8,
    )
  }
  if (partial) {
    partial.forEach(cell)
    return
  }
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(g.size, top + h / z); y++)
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(g.size, left + w / z); x++)
      cell(y * g.size + x)
}
export function hoverColor(number: number | undefined, flags: number) {
  if (number === undefined || flags < number) return '#3469ef'
  return flags === number ? '#07835c' : '#d72c14'
}

export function neighborTint(
  color: string,
  inspecting: boolean,
  flag: boolean,
  open: boolean,
  numbered: boolean,
) {
  if (!inspecting) return open && numbered ? '#569aff3a' : undefined
  return flag ? '#ff920a55' : color + (open ? '15' : '33')
}

export function overlay(
  ctx: CanvasRenderingContext2D,
  g: Game,
  v: View,
  hover: number,
  active: Active | null,
  flash: boolean,
) {
  ctx.clearRect(0, 0, v.w, v.h)
  const z = v.zoom
  const highlight = (i: number, color: string, line = false) => {
    const x = ((i % g.size) - v.left) * z,
      y = (Math.floor(i / g.size) - v.top) * z
    if (line) {
      ctx.lineWidth = 2
      ctx.strokeStyle = color
      ctx.strokeRect(x + 1, y + 1, z - 2, z - 2)
    } else {
      ctx.fillStyle = color
      ctx.fillRect(x, y, z, z)
    }
  }
  if (flash) for (const i of g.shifted) highlight(i, '#ffac4177')
  if (g.last >= 0) highlight(g.last, '#94a3b8', true)
  if (hover < 0 || g.blocked) return
  const cells = active ? g.targetArea(active, hover) : g.adj[hover]
  const flags = cells.filter((j) => g.flags[j]).length
  const color = hoverColor(
    g.open[hover] && g.visible(hover) && !active ? g.numbers[hover] : undefined,
    flags,
  )
  for (const cell of cells) {
    const tint = active
      ? '#0ecda34d'
      : neighborTint(color, !!g.open[hover], !!g.flags[cell], !!g.open[cell], !!g.numbers[cell])
    if (tint) highlight(cell, tint)
  }
  highlight(hover, color, true)
}

export function mapImage(g: Game, canvas: HTMLCanvasElement) {
  if (canvas.width !== g.size) {
    canvas.width = canvas.height = g.size
  }
  const c = canvas.getContext('2d')!
  for (let i = 0; i < g.total; i++) {
    c.fillStyle =
      i === g.last
        ? '#15161c'
        : g.safe[i]
          ? '#18b58c'
          : g.flags[i] === 1
            ? '#ff8a31'
            : g.flags[i] === 2
              ? '#df4434'
              : !g.open[i]
                ? '#d6dae1'
                : g.numbers[i] && g.visible(i)
                  ? '#93a8cd'
                  : 'white'
    c.fillRect(i % g.size, Math.floor(i / g.size), 1, 1)
  }
}
