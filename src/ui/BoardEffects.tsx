import { useLayoutEffect, useRef } from 'react'
import type { GameEffectEvent } from '../game/effects'
import { canvasContext, type View } from './paint'
import { accent } from './Art'
import type { Motion } from './session'

function color(e: GameEffectEvent) {
  if (e.transcendent) return '#e79909'
  if (e.sourceId) return accent(e.sourceId)
  if (e.type === 'win') return '#00997c'
  if (e.type === 'lose' || e.type === 'flag') return '#e04426'
  return '#6a93ca'
}
function onScreen(i: number, size: number, v: View) {
  const x = (i % size) - v.left,
    y = Math.floor(i / size) - v.top
  return x >= -1 && y >= -1 && x * v.zoom <= v.w && y * v.zoom <= v.h
}

export function MapPings({
  events,
  view,
  size,
}: {
  events: GameEffectEvent[]
  view: View
  size: number
}) {
  // The parent keys this component by turn. Later pans must not create new pings.
  const initialView = useRef(view).current
  return events
    .flatMap((event, k) => {
      if (!event.sourceId) return []
      const i = event.targets.find((i) => !onScreen(i, size, initialView))
      if (i === undefined) return []
      return (
        <i
          key={k}
          className="ping"
          style={{
            left: (((i % size) + 0.5) * 100) / size + '%',
            top: ((Math.floor(i / size) + 0.5) * 100) / size + '%',
            color: color(event),
          }}
        />
      )
    })
    .slice(0, 6)
}

// The engine has already settled the turn. This layer only reads the public changes.
export function BoardEffects({
  events,
  view,
  size,
  motion,
}: {
  events: GameEffectEvent[]
  view: View
  size: number
  motion: Motion
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const camera = useRef(view)
  useLayoutEffect(() => {
    camera.current = view
  }, [view])
  useLayoutEffect(() => {
    if (motion === 'off' || !events.length || document.hidden) return
    const canvas = ref.current!
    const reduced = motion === 'reduced'
    const start = performance.now()
    const cap = Math.max(1, Math.floor((camera.current.w < 700 ? 80 : 200) / events.length))
    const bursts = events.map((e, index) => {
      const visible = e.targets.filter((i) => onScreen(i, size, camera.current))
      const stride = Math.max(1, Math.ceil(visible.length / cap))
      const tiles = visible.filter((_, i) => i % stride === 0)
      const duration = reduced
        ? 160
        : e.transcendent || e.type === 'revive' || e.type === 'win'
          ? 740
          : e.sourceId
            ? 510
            : 310
      return { e, ink: color(e), tiles, duration, delay: reduced ? 0 : Math.min(index, 4) * 40 }
    })
    let frame = 0
    function paint(now: number) {
      const v = camera.current,
        z = v.zoom
      const ctx = canvasContext(canvas, v.w, v.h)
      ctx.clearRect(0, 0, v.w, v.h)
      const x = (i: number) => ((i % size) - v.left + 0.5) * z
      const y = (i: number) => (Math.floor(i / size) - v.top + 0.5) * z
      let more = false
      for (const { e, ink, tiles, duration, delay } of bursts) {
        const t = (now - start - delay) / duration
        if (t >= 1) continue
        more = true
        if (t < 0 || e.origin < 0) continue
        const ox = x(e.origin),
          oy = y(e.origin)
        const wave = 1 - (1 - t) ** 3
        const id = e.sourceId
        ctx.save()
        ctx.strokeStyle = ctx.fillStyle = ink
        ctx.lineWidth = 2
        const radius = (r: number) => {
          ctx.beginPath()
          ctx.arc(ox, oy, r, 0, 2 * Math.PI)
          ctx.stroke()
        }
        ctx.globalAlpha = 0.8 * (1 - t)
        if (reduced) {
          ctx.strokeRect(ox - z / 2, oy - z / 2, z, z)
        } else {
          const shield = e.type === 'revive' || e.type === 'defend'
          const scan = id === 'radar' || id === 'survey' || id === 'compass' || id === 'water'
          if (scan || shield) {
            ctx.lineWidth = shield ? 4 : 2
            radius(z * (0.4 + wave * (shield ? 1 : 2)))
          }
          if (['chain', 'drone', 'mirror', 'strike', 'banner', 'echo'].includes(id ?? '')) {
            for (const j of tiles.slice(0, 12)) {
              ctx.beginPath()
              ctx.moveTo(ox, oy)
              ctx.quadraticCurveTo(
                (x(j) + ox) / 2,
                (y(j) + oy) / 2 - z * 0.55,
                ox + (x(j) - ox) * wave,
                oy + (y(j) - oy) * wave,
              )
              ctx.stroke()
            }
          }
          if (
            e.type === 'charge' ||
            id === 'capacitor' ||
            id === 'battery' ||
            shield ||
            e.type === 'flag'
          ) {
            ctx.font = 'bold ' + Math.max(15, z * 0.76) + 'px sans-serif'
            ctx.textAlign = 'center'
            ctx.fillText(shield ? '✦' : e.type === 'flag' ? '⚑' : 'ϟ', ox, oy - z * wave)
          }
          radius(z * (0.35 + wave * (scan ? 3 : shield ? 2 : id ? 1.35 : 0.5)))
          if (e.transcendent || e.type === 'win' || e.type === 'lose' || e.type === 'revive') {
            for (let k = 0; k < 16; k++) {
              const angle = (k * Math.PI) / 8,
                r = wave * z * (k % 2 ? 3 : 5)
              ctx.save()
              ctx.translate(ox + Math.sin(angle) * r, oy + Math.cos(angle) * r)
              ctx.rotate(angle + t * 3)
              ctx.fillRect(-2, -5, 4, 10)
              ctx.restore()
            }
          }
        }
        tiles.forEach((j, k) => {
          const progress = reduced ? t : Math.max(0, (t - (0.35 * k) / tiles.length) / 0.65)
          if (progress >= 1) return
          const r = z * (reduced ? 0.44 : 0.47 - 0.22 * progress)
          ctx.globalAlpha = (1 - progress) * (id ? 0.48 : 0.72)
          ctx.fillStyle = e.type === 'dig' ? '#dce1e9' : ink
          ctx.fillRect(x(j) - r, y(j) - r, r * 2, r * 2)
          if (id) ctx.strokeRect(x(j) - r, y(j) - r, r * 2, r * 2)
        })
        ctx.restore()
      }
      if (more) frame = requestAnimationFrame(paint)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      const { w, h } = camera.current
      canvasContext(canvas, w, h).clearRect(0, 0, w, h)
    }
    frame = requestAnimationFrame(paint)
    document.addEventListener('visibilitychange', stop)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', stop)
    }
  }, [events, motion, size])
  return <canvas aria-hidden className="boardEffects" ref={ref} />
}
