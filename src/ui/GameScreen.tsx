import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  Flag,
  Clock3,
  Plus,
  Copy,
  Check,
  RotateCcw,
  Home,
  Sparkles,
  Zap,
  Skull,
  ArrowRight,
  ChevronDown,
  CircleCheck,
  X,
} from 'lucide-react'
import {
  levels,
  trees,
  curses,
  describe,
  nodes,
  type Power,
  type Card,
  type Build,
} from '../game/catalog'
import { threshold } from '../game/board'
import { type Game, type Active } from '../game/game'
import { Emblem } from './Art'
import { Session, tone, type Settings } from './session'
import { Board } from './Board'
import { Modal } from './Modal'

export function showTime(n: number) {
  return [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, '0')).join(':')
}
export function SeedCopy({ game }: { game: Game }) {
  const [copied, set] = useState(false)
  return (
    <div className="row seedCopy">
      <span>시드</span>
      <button
        title="시드 복사"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(game.seed)
            set(true)
          } catch {
            window.prompt('시드를 복사하세요', game.seed)
          }
        }}
      >
        {game.seed}
        {copied ? <Check /> : <Copy />}
      </button>
    </div>
  )
}
function Hand({ g, choose }: { g: Game; choose: (c: Card) => void }) {
  const curse = g.curseTurn
  return (
    <Modal wide title={curse ? '해로운 증강을 선택하세요' : '증강을 선택하세요'}>
      <div className="cardIntro">
        {g.claimed + 1}번째 선택 ·{' '}
        {g.pending > 1 ? '남은 선택 ' + g.pending + '회' : '카드 한 장을 고르면 즉시 적용됩니다.'}
      </div>
      {g.powers.length > 0 && (
        <div className="owned">
          {g.powers.map(({ id, path }) => (
            <span key={id}>
              <Emblem id={id} />
              {trees[id].base[0]} · {path.length === 3 ? '최종' : path.length + '강'}
            </span>
          ))}
        </div>
      )}
      <div className="cards">
        {g.hand.map((c) => {
          const upgrade = c.kind === 'power' && c.node !== 'base'
          const [title, desc] = describe(c)
          const label =
            c.kind === 'curse'
              ? '해로운 증강'
              : c.kind === 'supply'
                ? '일회용 보급'
                : !upgrade
                  ? '신규 증강'
                  : trees[c.id].base[0] +
                    ' · ' +
                    (c.node === 'final' ? '최종' : c.node.length === 2 ? '고급' : '초기') +
                    ' 강화'
          return (
            <button
              className="card"
              data-testid="reward"
              key={g.claimed + title}
              onClick={() => choose(c)}
            >
              <Emblem id={c.kind === 'power' ? c.id : c.kind} />
              <div>
                <small>{label}</small>
                <h3>{title}</h3>
                <p>
                  {desc}
                  {c.kind === 'curse' &&
                  ['knight', 'wide', 'cross'].includes(c.id) &&
                  g.pattern !== 'standard'
                    ? ' 현재 검사 규칙을 대체합니다.'
                    : ''}
                </p>
                <span>
                  선택 <ArrowRight />
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
function Inventory({
  game: g,
  activate,
  active,
}: {
  game: Game
  activate: (p: Power) => void
  active: Active | null
}) {
  const [details, setDetails] = useState<Build | null>(null)
  return (
    <aside className="inventory">
      <h3>
        나의 증강 <small>{g.powers.length} / 3</small>
      </h3>
      {[0, 1, 2].map((i) => {
        const b = g.powers[i]
        if (!b)
          return (
            <div key={i} className="slot empty">
              <Plus />빈 슬롯
            </div>
          )
        const { id, path } = b
        const canUse = (id === 'radar' || id === 'drone') && b.charges > 0
        return (
          <button
            className={'slot ' + (active === id ? 'aiming' : '')}
            key={id}
            onClick={() => (canUse ? activate(id) : setDetails(b))}
            title={trees[id].base[1]}
          >
            <Emblem id={id} />
            <div>
              <b>{trees[id].base[0]}</b>
              <div className="rank">
                {[1, 2, 3].map((n) => (
                  <i key={n} className={path.length >= n ? 'filled' : ''} />
                ))}
                {b.charges ? (
                  <small>
                    <Zap /> {b.charges}
                    {canUse ? ' 사용' : ''}
                  </small>
                ) : g.interval(id) ? (
                  <small>
                    {b.ticks}/{g.interval(id)}
                  </small>
                ) : id === 'life' && g.deathRemaining >= 0 ? (
                  <small>사용함</small>
                ) : null}
              </div>
            </div>
          </button>
        )
      })}
      {g.guards + g.gloveShield + g.lifeShield > 0 && (
        <p>
          방어 {g.guards}회 · 보호 {g.gloveShield + g.lifeShield}턴
        </p>
      )}
      {g.penalties.length > 0 && (
        <div className="curses">
          <h3>해로운 증강</h3>
          {g.penalties.map((id, i) => (
            <details key={i}>
              <summary>
                <Skull />
                {curses[id][0]}
                <ChevronDown />
              </summary>
              <p>{curses[id][1]}</p>
            </details>
          ))}
        </div>
      )}
      {details && (
        <Modal title={trees[details.id].base[0]} onClose={() => setDetails(null)}>
          {nodes
            .filter((n) => n === 'base' || details.path.includes(n))
            .map((n) => (
              <div key={n}>
                <h3>{n === 'base' ? '기본 효과' : trees[details.id][n][0]}</h3>
                <p>{trees[details.id][n][1]}</p>
              </div>
            ))}
        </Modal>
      )}
    </aside>
  )
}
export function GameScreen({
  session,
  settings,
  paused,
  pause,
  home,
  retry,
}: {
  session: Session
  settings: Settings
  paused: boolean
  pause: () => void
  home: () => void
  retry: () => void
}) {
  useSyncExternalStore(session.subscribe, session.snapshot)
  const g = session.game
  const [active, setActive] = useState<Active | null>(null)
  const [map, setMap] = useState(false)
  const [result, setResult] = useState(true)
  const [time, setTime] = useState(session.seconds)
  const over = g.status !== 'playing'
  const reward = g.hand.length > 0
  const frozen = paused || map || over || reward
  const start = threshold(g.claimed, g.total),
    end = threshold(g.claimed + 1, g.total)
  const progress = Math.min(end - start, g.revealed - start)
  function activate(id: Power) {
    if (!frozen && (id === 'radar' || id === 'drone') && g.power(id)?.charges)
      setActive(active === id ? null : id)
  }
  function play(fn: () => void) {
    if (session.act(fn)) {
      if (settings.sound) tone(g.status === 'lost' ? 120 : g.hand.length ? 720 : 440)
      setActive(null)
    }
  }
  useEffect(() => {
    if (frozen || g.first < 0) return
    const id = window.setInterval(() => {
      setTime(++session.seconds)
      if (session.seconds % 5 === 0) session.queue()
    }, 1000)
    return () => window.clearInterval(id)
  }, [frozen, session, g.first])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (paused || reward || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (map) setMap(false)
        else if (active) setActive(null)
        else pause()
      }
      if (['1', '2', '3'].includes(e.key)) {
        const b = g.powers[Number(e.key) - 1]
        if (b) activate(b.id)
      }
    }
    const save = () => void session.save()
    window.addEventListener('keydown', key)
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pagehide', save)
    }
  })
  return (
    <main className="game wrap">
      <section className="metrics">
        <div className="stats">
          <b>{levels[g.level].name}</b>
          <span title="남은 지뢰">
            <Flag />
            {g.mineCount - g.flagCount}
          </span>
          <span>
            <Clock3 />
            {showTime(time)}
          </span>
          <span title="공개한 안전 칸">
            <CircleCheck />
            {((g.revealed * 100) / (g.total - g.mineCount)).toFixed(1)}%
          </span>
        </div>
        <div className={'meter ' + (g.curseTurn ? 'bad' : '')}>
          <div className="row">
            <b>
              {g.curseTurn ? <Skull /> : <Sparkles />}
              {g.claimed + 1}번째 {g.curseTurn ? '저주' : '증강'}
            </b>
            <span>
              {progress} / {end - start}칸
            </span>
          </div>
          <div>
            <div style={{ width: (progress * 100) / (end - start) + '%' }} />
          </div>
        </div>
      </section>
      <div className="playArea">
        <Board
          session={session}
          mapOpen={map}
          onMap={setMap}
          disabled={paused || reward || (over && result)}
          active={active}
          settings={settings}
          play={play}
        />
        <Inventory game={g} activate={activate} active={active} />
      </div>
      <div className="notice" key={g.revision} role="status">
        {session.failed ? (
          '자동 저장에 실패했습니다. 브라우저 저장 공간을 확인하세요.'
        ) : over ? (
          <button onClick={() => setResult(true)}>결과 보기</button>
        ) : active ? (
          <button onClick={() => setActive(null)}>
            {active === 'radar'
              ? '레이더를 사용할 위치를 선택하세요'
              : '마지막 삽질 위치에서 보낼 방향을 선택하세요'}{' '}
            <X />
          </button>
        ) : g.first < 0 ? (
          '아무 칸이나 눌러 시작하세요. 첫 3×3칸은 안전합니다.'
        ) : (
          g.message ||
          (g.claimed < 5
            ? '초반 성장 · 20칸마다 증강을 선택합니다.'
            : '다음 저주까지 ' + (5 - (g.claimed % 5)) + '회')
        )}
      </div>
      {reward && <Hand g={g} choose={(c) => play(() => g.choose(c))} />}
      {over && result && !paused && (
        <Modal
          title={g.status === 'won' ? '모든 땅을 밝혔어요!' : '지뢰를 밟았어요'}
          onClose={() => setResult(false)}
        >
          <p>
            {levels[g.level].name} · {showTime(time)} · 안전 칸 {g.revealed.toLocaleString()}개 공개
          </p>
          <p>
            증강 선택 {g.claimed}회 · 직접 삽질 {g.digs}회
          </p>
          <SeedCopy game={g} />
          <div className="actions">
            <button className="primary" onClick={retry}>
              <RotateCcw />
              다시 도전
            </button>
            <button className="secondary" onClick={home}>
              <Home />
              홈으로
            </button>
          </div>
          <button className="simple" onClick={() => setResult(false)}>
            게임판 살펴보기
          </button>
        </Modal>
      )}
    </main>
  )
}
