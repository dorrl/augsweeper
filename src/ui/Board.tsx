import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type MouseEvent,
} from 'react'
import {
  Crosshair,
  Expand,
  Flag,
  Map as MapIcon,
  Maximize2,
  Minus,
  Pickaxe,
  Plus,
  X,
} from 'lucide-react'
import { BoardEffects, MapPings } from './BoardEffects'
import { clamp } from '../game/board'
import type { Active } from '../game/game'
import { canvasContext, frame, paint, overlay, mapImage, type View } from './paint'
import type { Session, Settings } from './session'

type Point = { x: number; y: number }
type Props = {
  session: Session
  reviewFocus: { index: number } | null
  active: Active | null
  disabled: boolean
  settings: Settings
  play: (fn: () => void) => void
  onMap: (open: boolean) => void
  mapOpen: boolean
}
export function Board({
  session,
  reviewFocus,
  active,
  disabled,
  settings,
  play,
  onMap,
  mapOpen,
}: Props) {
  const g = session.game,
    cam = session.camera,
    rev = g.revision,
    reviewed = g.reviewedFlag
  const base = useRef<HTMLCanvasElement>(null),
    layer = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState(() => frame(cam, g.size, 1, 1))
  const [flagMode, setFlag] = useState(false)
  const hover = useRef(-1),
    space = useRef(false)
  const [flash, setFlash] = useState(false)
  const pointers = useRef(new Map<number, Point>())
  const press = useRef<{ start: Point; drag: boolean; button: number; timer?: number } | null>(null)
  const last = useRef<{ view: View; rev: number; contrast: boolean; status: string } | null>(null)
  const fit = () => {
    const c = base.current!
    return Math.min(c.clientWidth, c.clientHeight) / g.size
  }
  function redraw() {
    const c = base.current!
    setView(frame(cam, g.size, c.clientWidth, c.clientHeight))
    session.queue()
  }
  function center(i: number) {
    if (i < 0) return
    cam.x = (i % g.size) + 0.5
    cam.y = Math.floor(i / g.size) + 0.5
    redraw()
  }
  function zoom(factor: number, x = view.w / 2, y = view.h / 2) {
    const newZ = clamp(cam.zoom * factor, fit(), 74)
    cam.x += (x - view.w / 2) * (1 / cam.zoom - 1 / newZ)
    cam.y += (y - view.h / 2) * (1 / cam.zoom - 1 / newZ)
    cam.zoom = newZ
    redraw()
  }
  function at({ x, y }: Point) {
    return g.index(Math.floor(view.left + x / view.zoom), Math.floor(view.top + y / view.zoom))
  }
  function pos(e: PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function act(i: number, flag = false) {
    if (disabled || i < 0) return
    play(() => (active ? g.use(active, i) : flag ? g.flag(i) : g.dig(i)))
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(redraw)
    observer.observe(base.current!)
    redraw()
    return () => observer.disconnect()
  }, [session])
  useLayoutEffect(() => {
    if (!reviewFocus) return
    setFlag(false)
    hover.current = -1
    cam.zoom = Math.max(cam.zoom, 44)
    center(reviewFocus.index)
  }, [reviewFocus])
  useEffect(() => {
    if (!g.shifted.length || settings.motion === 'off') {
      setFlash(false)
      return
    }
    setFlash(true)
    const id = setTimeout(() => setFlash(false), 1200)
    return () => clearTimeout(id)
  }, [rev, settings.motion])
  // Hover normally touches only the transparent overlay. A camera move redraws the visible tiles.
  const raf = useRef(0)
  function render() {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      if (!base.current || !layer.current) return
      const prev = last.current
      const full =
        !prev ||
        prev.view !== view ||
        prev.contrast !== settings.contrast ||
        prev.status !== g.status ||
        g.cursed('fog')
      if (full || prev.rev !== rev) {
        const partial = !full && prev.rev + 1 === rev ? [...g.changed, ...g.shifted] : undefined
        paint(
          canvasContext(base.current, view.w, view.h),
          g,
          view,
          settings.contrast,
          hover.current,
          partial,
        )
        last.current = { view, rev, contrast: settings.contrast, status: g.status }
      }
      overlay(
        canvasContext(layer.current, view.w, view.h),
        g,
        view,
        disabled ? -1 : hover.current,
        active,
        flash,
      )
    })
  }
  useLayoutEffect(() => {
    render()
    return () => cancelAnimationFrame(raf.current)
  }, [view, rev, active, settings.contrast, disabled, flash])
  useEffect(() => {
    const canvas = layer.current!
    // Prevent a compatibility click on a reward dialog opened by this tap.
    const suppressTap = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    canvas.addEventListener('touchend', suppressTap, { passive: false })
    const wheel = (e: WheelEvent) => {
      if (disabled || mapOpen) return
      e.preventDefault()
      const b = canvas.getBoundingClientRect()
      hover.current = -1
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top)
    }
    const down = (e: KeyboardEvent) => {
      if (
        disabled ||
        mapOpen ||
        document.querySelector('dialog[open]') ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      const key = e.key.toLowerCase()
      if (key === ' ') {
        space.current = true
        return
      }
      if (key === 'f') {
        zoom(fit() / cam.zoom)
        return
      }
      const offsets: Record<string, number[]> = {
        a: [-1, 0],
        d: [1, 0],
        w: [0, -1],
        s: [0, 1],
        arrowleft: [-1, 0],
        arrowright: [1, 0],
        arrowup: [0, -1],
        arrowdown: [0, 1],
      }
      const delta = offsets[key]
      if (delta) {
        e.preventDefault()
        hover.current = -1
        cam.x += delta[0] * 2
        cam.y += delta[1] * 2
        redraw()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') space.current = false
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      canvas.removeEventListener('touchend', suppressTap)
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [view, disabled, mapOpen])
  useEffect(() => {
    const cancel = () => {
      clearTimeout(press.current?.timer)
      press.current = null
      pointers.current.clear()
      space.current = false
    }
    if (disabled || mapOpen) cancel()
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [disabled, mapOpen])
  function pointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (disabled || mapOpen) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pos(e)
    pointers.current.set(e.pointerId, p)
    clearTimeout(press.current?.timer)
    const drag = pointers.current.size > 1 || space.current || e.button === 1
    press.current = { start: p, button: e.button, drag }
    hover.current = at(p)
    render()
    if (e.pointerType === 'touch' && !drag && !active) {
      const s = press.current
      s.timer = window.setTimeout(() => {
        s.drag = true
        act(at(p), !flagMode)
      }, 500)
    }
  }
  function pointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const p = pos(e),
      s = press.current,
      ps = pointers.current,
      old = ps.get(e.pointerId)
    if (!s || !old) {
      const cell = at(p)
      if (hover.current !== cell) {
        hover.current = cell
        render()
      }
      return
    }
    if (Math.hypot(s.start.x - p.x, s.start.y - p.y) > 5) s.drag = true
    if (!s.drag) return
    clearTimeout(s.timer)
    hover.current = -1
    ps.set(e.pointerId, p)
    if (ps.size === 2) {
      const other = [...ps.values()].find((q) => q !== p)!
      zoom(
        Math.hypot(p.x - other.x, p.y - other.y) /
          Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)),
        (p.x + other.x) / 2,
        (p.y + other.y) / 2,
      )
    } else {
      cam.x += (old.x - p.x) / cam.zoom
      cam.y += (old.y - p.y) / cam.zoom
      redraw()
    }
  }
  function pointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const s = press.current
    clearTimeout(s?.timer)
    pointers.current.delete(e.pointerId)
    if (!pointers.current.size) press.current = null
    if (s && !s.drag && e.type === 'pointerup') act(at(s.start), s.button === 2 || flagMode)
  }
  return (
    <>
      <section className="boardPane">
        <div className="board">
          <canvas ref={base} aria-hidden />
          <canvas
            ref={layer}
            aria-label="지뢰찾기 보드"
            data-testid="board"
            className={active ? 'target' : ''}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') {
                hover.current = -1
                render()
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
          />
          {reviewed >= 0 && (
            <i
              aria-hidden
              className="reviewMarker"
              style={{
                left: ((reviewed % g.size) + 0.5 - view.left) * view.zoom,
                top: (Math.floor(reviewed / g.size) + 0.5 - view.top) * view.zoom,
                width: Math.max(14, view.zoom),
              }}
            />
          )}
          <BoardEffects game={g} view={view} settings={settings} />
        </div>
        <div className="tools">
          <div className="zoom" role="group" aria-label="보드 배율">
            <button title="축소" aria-label="축소" onClick={() => zoom(1 / 1.25)}>
              <Minus />
            </button>
            <button title="배율 초기화" onClick={() => zoom(32 / cam.zoom)}>
              {Math.round((view.zoom / 32) * 100)}%
            </button>
            <button title="확대" aria-label="확대" onClick={() => zoom(1.25)}>
              <Plus />
            </button>
          </div>
          <button title="전체 보기" onClick={() => zoom(fit() / cam.zoom)}>
            <Expand />
            <span>전체 보기</span>
          </button>
          <button title="마지막 삽질" disabled={g.last < 0} onClick={() => center(g.last)}>
            <Crosshair />
            <span>마지막 삽질</span>
          </button>
          <button
            className={flagMode ? 'flagging' : ''}
            aria-pressed={flagMode}
            aria-label="깃발 모드 전환"
            onClick={() => setFlag(!flagMode)}
          >
            {flagMode ? <Flag /> : <Pickaxe />}
            <span>{flagMode ? '깃발' : '삽질'}</span>
          </button>
          <button className="mobileMap" aria-label="전체 지도 열기" onClick={() => onMap(true)}>
            <MapIcon />
          </button>
        </div>
      </section>
      <Minimap
        reviewed={reviewed}
        session={session}
        view={view}
        enlarged={mapOpen}
        toggle={onMap}
        move={(i) => {
          center(i)
          onMap(false)
        }}
      />
    </>
  )
}
function Minimap({
  reviewed,
  session,
  view,
  enlarged,
  toggle,
  move,
}: {
  reviewed: number
  session: Session
  view: View
  enlarged: boolean
  toggle: (open: boolean) => void
  move: (i: number) => void
}) {
  const g = session.game
  const canvas = useRef<HTMLCanvasElement>(null)
  const [point, setPoint] = useState<number | null>(null)
  useLayoutEffect(() => {
    mapImage(g, canvas.current!)
  }, [g, g.revision, enlarged])
  const w = Math.min(g.size, view.w / view.zoom),
    h = Math.min(g.size, view.h / view.zoom)
  const box = (x: number, y: number): CSSProperties => ({
    left: (clamp(x, 0, g.size - w) * 100) / g.size + '%',
    top: (clamp(y, 0, g.size - h) * 100) / g.size + '%',
    width: (w * 100) / g.size + '%',
    height: (h * 100) / g.size + '%',
  })
  function cell(e: MouseEvent) {
    const r = e.currentTarget.getBoundingClientRect()
    return (
      clamp(Math.floor(((e.clientX - r.left) * g.size) / r.width), 0, g.size - 1) +
      g.size * clamp(Math.floor(((e.clientY - r.top) * g.size) / r.height), 0, g.size - 1)
    )
  }
  const close = () => {
    toggle(false)
    setPoint(null)
  }
  return (
    <div
      className={enlarged ? 'shade mapShade' : 'miniPanel'}
      onClick={(e) => {
        if (enlarged && e.target === e.currentTarget) close()
      }}
    >
      <div
        className={enlarged ? 'bigMap' : ''}
        role={enlarged ? 'dialog' : undefined}
        aria-label={enlarged ? '전체 지도' : undefined}
      >
        <div className="row">
          <b>{enlarged ? '전체 지도' : '미니맵'}</b>
          <button
            className="circle"
            aria-label={enlarged ? '지도 닫기' : '지도 확대'}
            onClick={() => (enlarged ? close() : toggle(true))}
          >
            {enlarged ? <X /> : <Maximize2 />}
          </button>
        </div>
        <button
          className="map"
          data-testid={enlarged ? 'large-map' : 'mini-map'}
          aria-label={enlarged ? '원하는 위치로 이동' : '미니맵 확대'}
          onMouseMove={(e) => {
            if (enlarged) setPoint(cell(e))
          }}
          onMouseLeave={() => setPoint(null)}
          onClick={(e) => {
            if (enlarged) {
              move(cell(e))
              setPoint(null)
            } else toggle(true)
          }}
        >
          <canvas ref={canvas} />
          <MapPings key={g.revision} view={view} size={g.size} events={g.events} />
          <span style={box(view.left, view.top)} />
          {reviewed >= 0 && (
            <i
              aria-hidden
              className="reviewMarker"
              style={{
                left: (((reviewed % g.size) + 0.5) * 100) / g.size + '%',
                top: ((Math.floor(reviewed / g.size) + 0.5) * 100) / g.size + '%',
              }}
            />
          )}
          {enlarged && point !== null && (
            <span
              className="preview"
              style={box((point % g.size) + 0.5 - w / 2, Math.floor(point / g.size) + 0.5 - h / 2)}
            />
          )}
        </button>
        {enlarged && <p>이동할 위치를 선택하세요</p>}
      </div>
    </div>
  )
}
