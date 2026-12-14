import { useRef, useEffect, useState, type PointerEvent, type FocusEvent } from 'react'
import { Play, Pause } from 'lucide-react'
import { patterns, neighbors, clamp } from '../game/board'
import { describe, type Card, type Node } from '../game/catalog'
import { accent } from './Art'
import type { Motion } from './session'

// Only the miniature under the pointer or explicitly pinned by touch is live.
export function useDemo() {
  const [current, set] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  function stop() {
    clearTimeout(timer.current)
    set('')
  }
  function schedule(key: string) {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => set(key), 150)
  }
  function bind(key: string) {
    return {
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && matchMedia('(hover:hover)').matches) schedule(key)
      },
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType === 'mouse') stop()
      },
      onFocus: (e: FocusEvent) => {
        if (e.target.matches(':focus-visible') && e.target.closest('[data-testid="reward"]'))
          schedule(key)
      },
      onBlur: (e: FocusEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget)) stop()
      },
    }
  }
  function control(key: string, name: string) {
    const active = current === key
    return (
      <button
        type="button"
        aria-pressed={active}
        aria-label={name + ' 미리보기'}
        className="demoToggle"
        onClick={() => {
          stop()
          if (!active) set(key)
        }}
      >
        {active ? <Pause /> : <Play />}
      </button>
    )
  }
  return { current, control, bind, stop }
}

const distance = (a: number, b: number, n: number) =>
  Math.hypot((a % n) - (b % n), Math.floor(a / n) - Math.floor(b / n))
type DemoCell = { index: number; mark: string; at: number }
function model(card: Card, path: Node[]) {
  const { id } = card
  const special = card.kind === 'power' && card.transcendent
  const has = (n: Node) =>
    card.kind === 'power' &&
    (card.node === n || path.includes(n) || (card.node.startsWith(n) && n.length === 1))
  const n = id === 'pioneer' && special ? 11 : id === 'radar' && special ? 12 : 9
  const mid = Math.floor(n / 2) * (n + 1)
  const cells = Array.from({ length: n * n }, (_, k) => k)
  const around = (i: number, r: number) =>
    cells.filter(
      (j) =>
        Math.max(Math.abs((j % n) - (i % n)), Math.abs(Math.floor(j / n) - Math.floor(i / n))) <= r,
    )
  const near = cells
    .filter((i) => i !== mid)
    .sort((a, b) => distance(a, mid, n) - distance(b, mid, n))
  const scattered = cells.filter((i) => i !== mid).sort((a, b) => ((a * 37) % 83) - ((b * 37) % 83))
  const row = cells.filter((i) => Math.floor(i / n) === Math.floor(mid / n))
  const side = cells.filter((i) => i % n === 0 || i % n === n - 1 || i < n || i >= n * (n - 1))
  let start = mid,
    mode = 'pulse',
    mark = '',
    targets: number[] = []
  const steps: DemoCell[] = []
  const rare = (standard: number, boost: number) => (special ? boost : standard)
  function put(index: number, mark: string, at: number) {
    steps.push({ index, mark, at })
  }
  const pattern = patterns.find((p) => p === id)
  if (pattern) {
    targets = neighbors(n, pattern)[mid]
    mode = 'scan'
    mark = '•'
  } else
    switch (id) {
      case 'chain': {
        mode = 'line'
        const count = has('B1') ? 7 : has('B') ? 5 : 3
        targets = near.slice(0, count + (has('B2') ? 2 : 0) + (has('final') ? rare(3, 9) : 0))
        break
      }
      case 'life':
      case 'guard':
      case 'glove':
        mode = 'shield'
        put(mid, '✹', 0)
        put(mid, '✓', 0.35)
        if (special && id === 'life')
          for (const j of [mid - n - 1, mid - n + 1]) {
            put(j, '✹', 0.24)
            put(j, '✓', 0.5)
          }
        targets = near.slice(
          0,
          id === 'life'
            ? has('final')
              ? 40
              : has('A1')
                ? 20
                : has('A')
                  ? 8
                  : 0
            : has('B1')
              ? 15
              : has('B')
                ? 6
                : 0,
        )
        break
      case 'radar':
      case 'survey':
      case 'triangulate':
      case 'mark':
        mode = 'scan'
        mark = '✹'
        targets =
          id === 'radar'
            ? around(mid, special ? 6 : has('B1') ? 4 : has('B') ? 3 : 2)
                .filter((j) => j % 5 === 2)
                .slice(0, has('final') ? 99 : has('B2') ? 5 : 2)
            : scattered.slice(0, id === 'mark' ? 3 : has('B1') ? 3 : has('B') ? 2 : 1)
        if (id === 'triangulate' || id === 'survey') put(mid, '3', 0)
        if (has('final') && id !== 'radar')
          near.slice(0, rare(5, 20)).forEach((j, k) => put(j, '1', 0.58 + k * 0.01))
        break
      case 'luck':
      case 'dig':
      case 'archive':
        if (id === 'archive') {
          const count = has('A1') ? 2 : has('A') ? 3 : 4
          targets = scattered
            .filter((j) => j < mid - 2 || j > mid + 1)
            .slice(0, (has('B1') ? 25 : has('B') ? 18 : 12) + (has('final') ? rare(15, 60) : 0))
          for (let i = 0; i < count; i++) put(mid - 2 + i, String(i), i * 0.06)
        } else if (id === 'luck') {
          targets = scattered.slice(
            0,
            (has('B1') ? 30 : has('B') ? 20 : 12) * (has('final') ? 3 : 1),
          )
        } else targets = scattered.slice(0, 8)
        break
      case 'drone':
        mode = 'line'
        start = has('A2') || special ? mid : row[0]
        targets = cells
          .filter(
            (i) =>
              row.includes(i) ||
              (has('B2') && Math.abs(i - mid) <= 13) ||
              (special && i % n === mid % n),
          )
          .sort((a, b) => distance(a, start, n) - distance(b, start, n))
        break
      case 'cave':
      case 'water':
        targets = near.slice(
          0,
          has('final') ? rare(24, 60) : has('B1') ? 21 : has('A1') ? 15 : has('A') ? 10 : 9,
        )
        mode = 'water'
        break
      case 'echo':
      case 'pioneer':
      case 'strike':
        if (id === 'echo') {
          put(mid - 2, '2', 0)
          put(mid, '2', 0.18)
          mode = 'line'
        }
        targets =
          has('final') || id === 'strike'
            ? around(
                mid,
                has('B1') && id === 'strike' ? 3 : !has('B') && id === 'strike' ? 1 : rare(2, 5),
              )
            : near.slice(0, has('B') ? 9 : 5)
        if (id === 'strike' && has('final'))
          for (const i of [10, 70, 16, 64].slice(0, rare(1, 4))) targets.push(...around(i, 1))
        break
      case 'banner':
        put(mid, '2', 0)
        put(mid - 1, '⚑', 0.05)
        put(mid - n, '⚑', 0.12)
        targets = near
          .filter((j) => j !== mid - 1 && j !== mid - n)
          .slice(0, has('final') ? rare(14, 50) : has('A1') ? 5 : has('A') ? 3 : 2)
        break
      case 'compass':
      case 'safe':
        mark = has('final') ? '' : '✓'
        targets = near.slice(0, id === 'safe' ? 5 : (has('B1') ? 6 : has('B') ? 4 : 2) * rare(1, 4))
        break
      case 'mirror':
        start = 20
        mode = 'line'
        targets = around(60, has('final') ? 1 : 0)
        if (special || has('A2')) targets.push(...around(24, 1))
        if (special) targets.push(...around(56, 1))
        if (!has('final')) targets.push(59, 61)
        break
      case 'rim':
        start = 36
        mode = 'line'
        targets = side
          .sort((a, b) => distance(a, start, n) - distance(b, start, n))
          .slice(0, has('final') ? rare(10, 40) : has('B') ? 5 : 3)
        break
      case 'battery':
      case 'capacitor':
        mode = 'line'
        mark = 'ϟ'
        targets = [20, 24, 56, 60]
        break
      case 'alchemy':
        mode = 'water'
        targets = near.slice(
          0,
          (has('B1') ? 3 : has('B') ? 2 : 1) + (has('final') ? rare(2, 8) : 0),
        )
        for (const i of targets) put(i, '✹', 0)
        break
      case 'breed':
      case 'shift':
        mode = 'line'
        mark = '✹'
        targets = scattered.slice(0, 6)
        for (const j of targets) put(j + 1, '✹', 0)
        if (id === 'shift') targets.forEach((j) => put(j + 1, '·', 0.33))
        break
      case 'veil':
      case 'unknown':
      case 'fog':
        mark = '?'
        targets = id === 'fog' ? side : near.slice(0, id === 'veil' ? 16 : 7)
        for (const j of targets) put(j, '2', 0)
        if (id === 'veil') targets.forEach((j) => put(j, '2', 0.84))
        break
      case 'rock':
      case 'sink':
      case 'seal':
        mark = id === 'seal' ? '×' : '◆'
        targets = scattered.slice(0, id === 'sink' ? 8 : 6)
        break
      case 'drain':
      case 'surge':
      case 'heat':
      case 'jam':
        mark = id === 'heat' ? '♨' : id === 'jam' ? '×' : '−'
        targets = id === 'jam' ? [mid - 2] : [mid - 2, mid + 2]
        targets.forEach((j) => put(j, 'ϟ', 0))
        mode = 'line'
        break
      case 'weak':
      case 'heavy':
        targets = near.slice(0, 8)
        near.slice(8, id === 'heavy' ? 13 : 11).forEach((j) => put(j, '×', 0.46))
        break
    }
  targets.forEach((j, k) =>
    put(j, mark || String(((j * 17) % 5) % 3 || ''), 0.23 + (0.47 * k) / targets.length),
  )
  return { steps, start, n, mode, ink: special ? '#a45200' : accent(id), targets }
}

function previewPenalty(ctx: CanvasRenderingContext2D, clock: boolean, rank: number, t: number) {
  ctx.save()
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2)
  ctx.lineCap = 'round'
  ctx.fillStyle = '#97311b'
  ctx.font = 'bold 70px sans-serif'
  if (clock) {
    const left = 1 - clamp((t - 0.15) / 0.65, 0, 1)
    ctx.lineWidth = 20
    for (const [pct, color] of [
      [1, '#fff'],
      [left, '#ce482d'],
    ] as const) {
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, 123, -Math.PI / 2, Math.PI * (2 * pct - 0.5))
      ctx.stroke()
    }
    ctx.fillText(Math.ceil(left * 60) + 's', 0, 3)
  } else {
    const fall = clamp((t - 0.3) * 3, 0, 1)
    const level = rank - Number(fall >= 0.5)
    ctx.fillText(rank + ' → ' + (rank - 1), 0, -42)
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k < level ? '#097962' : '#fff'
      ctx.beginPath()
      ctx.roundRect(-151 + k * 104, 37, 94, 28, 14)
      ctx.fill()
    }
    ctx.globalAlpha = fall
    ctx.fillStyle = '#b33822'
    ctx.fillText('×', 104, 37 + 18 * fall)
  }
  ctx.restore()
}

export function Preview({
  card,
  path = [],
  motion,
}: {
  card: Card
  path?: Node[]
  motion: Motion
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify([card, path])
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const { steps, start, n, mode, ink, targets } = model(card, path)
    let frame = 0,
      timer = 0
    const startTime = performance.now()
    const w = canvas.width,
      step = w / n
    const x = (i: number) => ((i % n) + 0.5) * step,
      y = (i: number) => (Math.floor(i / n) + 0.5) * step
    const draw = (now: number) => {
      const t =
        motion === 'off'
          ? 0.81
          : motion === 'reduced'
            ? (now - startTime) % 2400 > 850
              ? 0.81
              : 0.15
            : ((now - startTime) % 2500) / 2500
      const active = clamp((t - 0.15) * 1.65, 0, 1)
      ctx.clearRect(0, 0, w, w)
      ctx.fillStyle = '#ffffff64'
      for (let j = 0; j < n * n; j++) {
        ctx.beginPath()
        ctx.roundRect(x(j) - step * 0.45, y(j) - step * 0.45, step * 0.9, step * 0.9, step * 0.15)
        ctx.fill()
      }
      ctx.strokeStyle = ink
      ctx.lineWidth = 3
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + step * 0.62 + 'px sans-serif'
      const circle = (r: number) => {
        ctx.beginPath()
        ctx.arc(x(start), y(start), step * r, 0, 2 * Math.PI)
        ctx.stroke()
      }
      const penalty = card.id === 'deadline' || card.id === 'downgrade'
      if (penalty) {
        previewPenalty(ctx, card.id === 'deadline', path.length || 3, t)
      } else if (t > 0.13) {
        ctx.globalAlpha = 0.75
        if (mode === 'line') {
          for (const j of targets.slice(0, Math.ceil(targets.length * active))) {
            ctx.beginPath()
            ctx.moveTo(x(start), y(start))
            ctx.lineTo(x(j), y(j))
            ctx.stroke()
          }
        } else if (mode === 'shield') {
          ctx.lineWidth = 6
          circle(0.55 + active * 1.8)
        } else {
          ctx.globalAlpha = 1 - active * 0.9
          circle(0.5 + active * n * 0.58)
          if (mode === 'water' || mode === 'scan') circle(0.3 + active * n * 0.4)
        }
        ctx.globalAlpha = 1
      }
      for (const s of steps) {
        if (s.at > t) continue
        const z = step * (0.84 + 0.16 * Math.sin(clamp((t - s.at) * 10, 0, 1) * Math.PI))
        ctx.fillStyle = s.mark === '✹' ? '#ffe7db' : '#fff'
        ctx.beginPath()
        ctx.roundRect(x(s.index) - z / 2, y(s.index) - z / 2, z, z, z * 0.18)
        ctx.fill()
        ctx.fillStyle = s.mark === '✹' ? '#a83922' : ink
        ctx.fillText(s.mark, x(s.index), y(s.index) + 1)
      }
      if (!penalty && mode !== 'shield') {
        ctx.lineWidth = 4
        ctx.strokeStyle = ink
        ctx.strokeRect(x(start) - step * 0.44, y(start) - step * 0.44, step * 0.88, step * 0.88)
      }
      if (document.hidden || motion === 'off') return
      if (motion === 'reduced') {
        const elapsed = (now - startTime) % 2400
        timer = window.setTimeout(
          () => draw(performance.now()),
          Math.ceil((elapsed <= 850 ? 851 : 2401) - elapsed),
        )
      } else frame = requestAnimationFrame(draw)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    const resume = () => {
      stop()
      if (!document.hidden) draw(performance.now())
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', resume)
    }
  }, [key, motion])
  return (
    <span className="miniDemo">
      <canvas
        width="360"
        height="360"
        ref={ref}
        role="img"
        aria-label={describe(card)[0] + ' 효과 예시'}
      />
    </span>
  )
}
