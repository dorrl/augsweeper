import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Pickaxe, RotateCcw } from 'lucide-react'
import { clamp, neighbors } from '../game/board'
import type { Game } from '../game/game'
import { canvasContext, coveredColor, hoverColor, neighborTint, paint, palette } from './paint'

// Each study is independent of the game seed. Spaces are open, # is covered,
// F is a flag, * is an unmarked mine and + demonstrates a successful chain.
const studies = [
  [
    '##*#*###*#',
    '#F#   *F##',
    '##     #*#',
    '#      *##',
    '**     +##',
    '##F      #',
    '###**   F#',
    '#*#####*##',
  ],
  [
    '#*####*####',
    '###F###   #',
    '#*##    F##',
    '##     ##*#',
    'F#   +###*#',
    '##     ####',
    '#*#     F##',
    '#*#F#   ##*',
    '#####*#*###',
  ],
  [
    '##*#*#*##*##',
    '#F##   #*#F#',
    '###    #####',
    '##     #*#*#',
    '#*#  F##*###',
    '###  ##+  ##',
    '*#F      F#*',
    '###   #  ###',
    '#*##*#F###*#',
    '##*#####*###',
  ],
].map((rows) => {
  const cols = rows[0].length
  const tiles = rows.join('')
  const adj = neighbors(cols, 'standard')
    .slice(0, tiles.length)
    .map((row) => row.filter((i) => i < tiles.length))
  const mine = (i: number) => tiles[i] === '*' || tiles[i] === 'F'
  const numbers = adj.map((row) => row.filter(mine).length)
  return { cols, tiles, adj, numbers, mine }
})

function Pennant() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path d="M36 24 73 42 36 54Z" fill="#e05522" />
      <path d="M32 23h5v51h-5zM22 71h32v5.5H22z" fill="#473539" />
    </svg>
  )
}

function Sample({
  level,
  contrast,
  showSave,
}: {
  level: number
  contrast: boolean
  showSave?: () => void
}) {
  const { cols, tiles, adj, numbers, mine } = studies[level]
  const bonus = tiles.indexOf('+')
  const [focus, setFocus] = useState(bonus)
  const [hover, setHover] = useState(-1)
  const [opened, setOpened] = useState(new Set<number>())
  const [fresh, setFresh] = useState<number[]>([])
  const [message, setMessage] = useState('')
  const shown = (i: number) => tiles[i] === ' ' || tiles[i] === 'F' || opened.has(i)
  const inspecting = hover >= 0 && shown(hover) && !mine(hover)
  const outline = hoverColor(
    inspecting ? numbers[hover] : undefined,
    inspecting ? adj[hover].filter((j) => mine(j) && shown(j)).length : 0,
  )
  function explore(i: number) {
    if (shown(i)) {
      if (!mine(i)) setMessage('주변 지뢰가 ' + numbers[i] + '개인 칸이에요.')
      return
    }
    const next = new Set(opened)
    const reveal = (j: number) => {
      if (!shown(j) && !mine(j) && j !== bonus) next.add(j)
    }
    next.add(i)
    if (i === bonus) {
      const distance = (j: number) =>
        Math.abs((j % cols) - (i % cols)) + Math.abs(Math.floor(j / cols) - Math.floor(i / cols))
      const candidates = [...tiles].flatMap((v, j) => (v === '#' && !shown(j) ? [j] : []))
      candidates
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, 3)
        .forEach(reveal)
      setMessage(
        candidates.length
          ? '연쇄 굴착으로 안전 칸 ' + Math.min(3, candidates.length) + '개를 더 열었어요.'
          : '모든 안전 칸을 열었어요.',
      )
    } else if (mine(i)) {
      setMessage('지뢰를 찾아 깃발을 꽂았어요.')
    } else {
      adj[i].forEach(reveal)
      setMessage('안전한 칸을 ' + (next.size - opened.size) + '개 열었어요.')
    }
    setFresh([...next].slice(opened.size))
    setOpened(next)
  }
  function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const offset = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!offset) return
    e.preventDefault()
    const target = i + offset
    if (adj[i].includes(target))
      e.currentTarget.parentElement?.querySelectorAll('button')[target].focus()
  }
  return (
    <div className="sample">
      <div
        className="study"
        role="group"
        aria-label="연습용 지뢰밭"
        style={{ '--cols': cols, '--covered': coveredColor(contrast) } as CSSProperties}
        onMouseLeave={() => setHover(-1)}
      >
        {[...tiles].map((_, i) => {
          const open = shown(i),
            flag = open && mine(i),
            special = !open && i === bonus
          const value = open ? numbers[i] || '' : ''
          const step = fresh.indexOf(i)
          const highlighted = hover >= 0 && adj[hover].includes(i)
          const tint =
            highlighted && neighborTint(outline, inspecting, flag, open && !flag, !!value)
          return (
            <button
              key={i}
              tabIndex={focus === i ? 0 : -1}
              className={[
                'square',
                open ? 'dug' : '',
                flag ? 'pennant' : '',
                special ? 'bonus' : '',
                highlighted ? 'near' : '',
                step >= 0 ? 'fresh' : '',
              ].join(' ')}
              aria-label={
                special
                  ? '연쇄 굴착 체험'
                  : flag
                    ? '깃발'
                    : open
                      ? String(value || '빈칸')
                      : '연습 칸 열기'
              }
              style={{
                color: value && !flag ? (contrast ? '#111' : palette[value]) : undefined,
                outline: hover === i ? '2px solid ' + outline : undefined,
                backgroundImage: tint ? 'linear-gradient(' + tint + ',' + tint + ')' : undefined,
                animationDelay: step >= 0 ? step * 24 + 'ms' : undefined,
              }}
              onKeyDown={(e) => move(e, i)}
              onFocus={() => {
                setFocus(i)
                setHover(i)
              }}
              onBlur={() => setHover(-1)}
              onMouseEnter={() => setHover(i)}
              onClick={() => explore(i)}
            >
              {flag ? <Pennant /> : special ? <Pickaxe /> : value}
            </button>
          )
        })}
      </div>
      <div className="sampleCaption">
        <span role="status">{message || '곡괭이를 눌러 연쇄 굴착을 체험해 보세요.'}</span>
        {showSave && <button onClick={showSave}>저장된 판</button>}
        <button
          aria-label="연습판 초기화"
          title="연습판 초기화"
          onClick={() => {
            setOpened(new Set())
            setFresh([])
            setMessage('')
            setFocus(bonus)
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </div>
  )
}

function SavedBoard({ game, contrast }: { game: Game; contrast: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const { last, size } = game
    const left = clamp((last % size) - 5, 0, size - 10)
    const top = clamp(Math.floor(last / size) - 4, 0, size - 8)
    paint(
      canvasContext(canvas.current!, 600, 480),
      game,
      { w: 600, h: 480, zoom: 60, left, top },
      contrast,
      -1,
    )
  }, [game, contrast])
  return <canvas ref={canvas} aria-label="저장된 판의 마지막 삽질 주변" />
}

export function HomeBoard({
  level,
  contrast,
  saved,
}: {
  level: number
  contrast: boolean
  saved?: Game
}) {
  const [practice, setPractice] = useState(false)
  const hasSave = saved && saved.last >= 0 && saved.level === level
  if (hasSave && !practice)
    return (
      <div className="sample">
        <SavedBoard game={saved} contrast={contrast} />
        <div className="sampleCaption">
          마지막으로 연 곳<button onClick={() => setPractice(true)}>연습판 보기</button>
        </div>
      </div>
    )
  return (
    <Sample
      level={level}
      contrast={contrast}
      showSave={hasSave ? () => setPractice(false) : undefined}
    />
  )
}
