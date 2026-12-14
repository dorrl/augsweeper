import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  Flag,
  ScanSearch,
  Crosshair,
  Clock3,
  Copy,
  Check,
  RotateCcw,
  Home,
  Sparkles,
  Skull,
  CircleCheck,
  X,
} from 'lucide-react'
import { levels, trees, type Power, type Card, slots } from '../game/catalog'
import { threshold } from '../game/board'
import { flagReviewLimit, type Game, type Active } from '../game/game'
import { Hand, Inventory, Notices, type HandView } from './Rewards'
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
  const [active, setActive] = useState<Active | null>(
    g.extraStrikes && g.ready('strike') ? 'strike' : null,
  )
  const [map, setMap] = useState(false)
  const [reviewFocus, setReviewFocus] = useState<{ index: number } | null>(null)
  const [result, setResult] = useState(true)
  const [time, setTime] = useState(session.seconds)
  const over = g.status !== 'playing'
  const reward = g.hand.length > 0
  const [leaving, setLeaving] = useState<{ card: Card; view: HandView } | null>(null)
  const [settled, setSettled] = useState(g.revision)
  const [note, setNote] = useState(-1)
  const showing = settled === g.revision || settings.motion !== 'full'
  useEffect(() => {
    if (!leaving) return
    // Fallback for browsers that cancel the CSS animation.
    const id = setTimeout(() => setLeaving(null), 650)
    return () => clearTimeout(id)
  }, [leaving])
  useEffect(() => {
    const rev = g.revision
    if (leaving || (!over && !reward)) return
    const id = setTimeout(
      () => setSettled(rev),
      over
        ? 520
        : g.events.some((e) => e.transcendent || e.type === 'revive')
          ? 670
          : g.events.some((e) => e.type === 'dig' || e.type === 'activate')
            ? 340
            : 145,
    )
    return () => clearTimeout(id)
  }, [g.revision, over, reward, leaving])
  useEffect(() => {
    if (leaving || note < 0) return
    const id = setTimeout(() => setNote(-1), 1550)
    return () => clearTimeout(id)
  }, [note, leaving])
  const frozen = paused || map || over || reward || !!leaving
  const flagsLeft = g.mineCount - g.flagCount
  const reviewed = g.reviewedFlag
  const showReview = !over && !reward && (g.canReviewFlag || reviewed >= 0)
  const percent =
    g.remaining === 0 ? 100 : Math.min(99.9, (g.revealed * 100) / (g.total - g.mineCount))
  function review() {
    if (frozen) return
    if (g.canReviewFlag) play(() => g.reviewFlag())
    if (g.reviewedFlag >= 0) {
      setActive(null)
      setReviewFocus({ index: g.reviewedFlag })
    }
  }
  const start = threshold(g.claimed, g.total),
    end = threshold(g.claimed + 1, g.total)
  const progress = Math.min(end - start, g.revealed - start)
  function activate(id: Power) {
    if (!frozen && g.ready(id)) setActive(active === id ? null : id)
  }
  function choose(card: Card) {
    if (leaving || !g.hand.includes(card)) return
    if (settings.motion === 'full') {
      // Save the choice now. Only the outgoing cards keep their pre-upgrade view.
      const { hand, powers, events, claimed, pending, curseTurn } = g
      setLeaving({
        card,
        view: { hand, powers: structuredClone(powers), events, claimed, pending, curseTurn },
      })
    }
    play(() => g.choose(card))
  }
  function play(fn: () => void) {
    if (session.act(fn)) {
      if (settings.sound) {
        const rare = g.events.some((e) => e.transcendent)
        const power = g.events.find((e) => e.sourceId)
        tone(g.status === 'lost' ? 115 : rare ? 660 : g.hand.length ? 720 : power ? 540 : 440)
        if (rare) {
          tone(830, 0.08)
          tone(990, 0.16)
        } else if (power) tone(power.type === 'curse' ? 220 : 740, 0.075)
      }
      setNote(g.revision)
      setActive(g.extraStrikes && g.ready('strike') ? 'strike' : null)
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
      if (!e.ctrlKey && !e.altKey && !e.metaKey && Number(e.key) >= 1 && Number(e.key) <= slots) {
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
          <span
            className={flagsLeft < 0 ? 'excessFlags' : ''}
            title={flagsLeft < 0 ? '지뢰 수보다 많은 깃발' : '남은 지뢰'}
          >
            <Flag />
            {flagsLeft < 0 ? -flagsLeft + '개 초과' : flagsLeft}
          </span>
          <span>
            <Clock3 />
            {showTime(time)}
          </span>
          <span title={'남은 안전 칸 ' + g.remaining + '개'}>
            <CircleCheck />
            {percent.toFixed(1)}%
          </span>
        </div>
        {showReview ? (
          <div className={'flagReview' + (reviewed >= 0 ? ' located' : '')}>
            <span role="status">
              <b>안전 칸 {g.remaining}개 남음</b>
              {reviewed >= 0 ? '초록 체크 칸을 파세요' : '잘못된 깃발 1개 해제'}
            </span>
            <button onClick={review} disabled={frozen}>
              {reviewed >= 0 ? (
                <>
                  <Crosshair />
                  표식으로 이동
                </>
              ) : (
                <>
                  <ScanSearch />
                  깃발 점검
                </>
              )}
            </button>
          </div>
        ) : (
          <div className={'meter ' + (reward ? 'full ' : '') + (g.curseTurn ? 'bad' : '')}>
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
        )}
      </section>
      <div className="playArea">
        {!leaving && note === g.revision && <Notices key={note} g={g} />}
        <Board
          session={session}
          reviewFocus={reviewFocus}
          mapOpen={map}
          onMap={setMap}
          disabled={paused || !!leaving || reward || (over && result)}
          active={active}
          settings={leaving ? { ...settings, motion: 'off' } : settings}
          play={play}
        />
        <Inventory game={g} activate={activate} active={active} motion={settings.motion} />
      </div>
      <div className="notice" key={g.revision} role="status">
        {!!g.veiled.length && !frozen && (
          <button className="wait" onClick={() => play(() => g.wait())}>
            안개 걷기
          </button>
        )}
        {session.failed ? (
          '자동 저장에 실패했습니다. 브라우저 저장 공간을 확인하세요.'
        ) : over ? (
          <button onClick={() => setResult(true)}>결과 보기</button>
        ) : active ? (
          <button onClick={() => setActive(null)}>
            {active === 'drone'
              ? '마지막 삽질 위치에서 보낼 방향을 선택하세요'
              : active === 'strike' && g.extraStrikes
                ? '추가 타격 위치 선택 · ' + g.extraStrikes + '회'
                : trees[active].base[0] + ' 위치를 선택하세요'}{' '}
            <X />
          </button>
        ) : g.first < 0 ? (
          '아무 칸이나 눌러 시작하세요. 첫 3×3칸은 안전합니다.'
        ) : (
          g.message ||
          (g.remaining <= flagReviewLimit && '안전 칸 ' + g.remaining + '개 남음') ||
          (g.claimed < 5
            ? '초반 성장 · 20칸마다 증강을 선택합니다.'
            : '다음 저주까지 ' + (5 - (g.claimed % 5)) + '회')
        )}
      </div>
      {(leaving || (reward && showing)) && !paused && (
        <Hand
          key={leaving?.view.claimed ?? g.claimed}
          motion={settings.motion}
          g={leaving?.view ?? g}
          picked={leaving?.card}
          finish={() => setLeaving(null)}
          choose={choose}
        />
      )}
      {over && result && showing && !paused && (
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
