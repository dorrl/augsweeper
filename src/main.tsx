import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import {
  BookOpen,
  Settings2,
  CircleHelp,
  Play,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Bomb,
  Check,
  Pause,
  Plus,
  Home,
  Volume2,
  Contrast,
  Waves,
  Dices,
  ChevronDown,
} from 'lucide-react'
import { levels, keys, trees, curses, supplies } from './game/catalog'
import { Game } from './game/game'
import { DifficultyArt, HeroArt, Emblem } from './ui/Art'
import { Session, load, tone, type Settings } from './ui/session'
import { Modal } from './ui/Modal'
import { GameScreen, showTime, SeedCopy } from './ui/GameScreen'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'

type Panel = 'settings' | 'book' | 'help' | 'pause' | 'seed' | 'replace' | null
function Header({
  open,
  home,
  inGame,
}: {
  open: (p: Panel) => void
  home: () => void
  inGame: boolean
}) {
  return (
    <header>
      <div className="wrap row">
        <button className="brand" onClick={home}>
          <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />
          Augsweeper
        </button>
        <nav>
          <button aria-label="증강 도감" onClick={() => open('book')}>
            <BookOpen />
            <span>증강 도감</span>
          </button>
          <button aria-label="게임 방법" onClick={() => open('help')}>
            <CircleHelp />
            <span>게임 방법</span>
          </button>
          <i />
          <button
            className="circle"
            aria-label="설정"
            title="설정"
            onClick={() => open('settings')}
          >
            <Settings2 />
          </button>
          {inGame && (
            <button
              className="circle"
              aria-label="일시 정지"
              title="일시 정지"
              onClick={() => open('pause')}
            >
              <Pause />
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
const tips = [
  '첫 클릭 주변 3×3 영역에는 지뢰가 없어요. 안심하고 시작하세요.',
  '20칸을 열 때마다 증강을 골라요. 100칸 이후에는 전체 땅의 3%마다 선택할 수 있어요.',
  '숫자 위에 마우스를 올리면 지뢰를 검사하는 범위가 표시돼요.',
  '다섯 번째 증강마다 해로운 효과가 나타나요. 신중하게 선택하세요.',
  '미니맵을 눌러 확대한 뒤, 원하는 위치를 누르면 바로 이동해요.',
  '숫자만큼 깃발을 세웠다면 숫자를 눌러 주변 칸을 한 번에 열 수 있어요.',
]
function Start({
  level,
  change,
  seed,
  start,
  resume,
  open,
}: {
  level: number
  change: (i: number) => void
  seed: string
  start: () => void
  resume?: () => void
  open: (p: Panel) => void
}) {
  const [tip, setTip] = useState(0)
  return (
    <main className="wrap lobby">
      <section className="hero">
        <HeroArt />
        <div className="heroCopy">
          <h1>증강 지뢰찾기</h1>
          <p>
            땅을 열어 증강을 모으고, 변화하는 규칙 속에서
            <br />
            모든 안전한 칸을 찾아보세요.
          </p>
          <div className="actions">
            {resume && (
              <button className="primary" onClick={resume}>
                <Play fill="currentColor" />
                이어하기
              </button>
            )}
            <button className={resume ? 'secondary' : 'primary'} onClick={start}>
              {resume ? <Plus /> : <Play fill="currentColor" />}
              {resume ? '새 게임' : '게임 시작'}
            </button>
          </div>
        </div>
      </section>
      <section className="chooseLevel">
        <div className="row">
          <h2>난이도 선택</h2>
          <button className="seed" title="시드 설정" onClick={() => open('seed')}>
            <Dices />
            {seed || '랜덤 시드'} <ChevronDown />
          </button>
        </div>
        <div className="levels">
          {levels.map((l, i) => (
            <button
              className={'level ' + (level === i ? 'selected' : '')}
              key={i}
              aria-pressed={level === i}
              onClick={() => change(i)}
            >
              <DifficultyArt level={i} />
              <div>
                <strong>{l.name}</strong>
                <span>
                  <Grid2X2 />
                  {l.size} × {l.size}
                  <i />
                  <Bomb />
                  {l.mines.toLocaleString('en-US')}개
                </span>
              </div>
              <b>{level === i && <Check strokeWidth={3} />}</b>
            </button>
          ))}
        </div>
      </section>
      <div className="tip">
        <Lightbulb />
        <b>게임 팁</b>
        <span>{tips[tip]}</span>
        <div>
          <button
            aria-label="이전 팁"
            onClick={() => setTip((tip + tips.length - 1) % tips.length)}
          >
            <ChevronLeft />
          </button>
          <button aria-label="다음 팁" onClick={() => setTip((tip + 1) % tips.length)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </main>
  )
}

function Encyclopedia() {
  const [tab, select] = useState(0)
  return (
    <>
      <div className="tabs">
        {['이로운 증강 10', '해로운 증강 10', '보급 3'].map((s, i) => (
          <button key={s} aria-pressed={tab === i} onClick={() => select(i)}>
            {s}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <p>하나를 펼쳐 강화 경로를 확인하세요. 초기 강화 A와 B에 따라 다음 카드가 달라집니다.</p>
          {keys(trees).map((id) => (
            <details key={id}>
              <summary>
                <Emblem id={id} />
                <div>
                  <b>{trees[id].base[0]}</b>
                  <p>{trees[id].base[1]}</p>
                </div>
                <ChevronDown />
              </summary>
              <div className="branches">
                {(['A', 'A1', 'A2', 'B', 'B1', 'B2', 'final'] as const).map((n) => (
                  <article className={'branch ' + n} key={n}>
                    <b>
                      {n === 'final' ? '최종' : n} · {trees[id][n][0]}
                    </b>
                    <p>{trees[id][n][1]}</p>
                  </article>
                ))}
              </div>
            </details>
          ))}
        </>
      ) : (
        Object.entries(tab === 1 ? curses : supplies).map(([id, [name, text]]) => (
          <div key={id} className="entry">
            <Emblem id={tab === 1 ? 'curse' : 'supply'} />
            <div>
              <b>{name}</b>
              <p>{text}</p>
            </div>
          </div>
        ))
      )}
    </>
  )
}
function Help() {
  return (
    <div className="guide">
      <h3>모든 안전 칸을 열어보세요</h3>
      <p>
        숫자는 주변에 숨은 지뢰의 개수예요. 첫 클릭 주변 3×3칸은 안전하고, 빈칸은 자동으로 펼쳐져요.
        지뢰를 밟으면 방어 능력이 없는 한 게임이 끝나요.
      </p>
      <h3>카드 3장 중 하나를 선택하세요</h3>
      <p>
        빈칸과 자동으로 열린 칸도 게이지에 포함돼요. 처음 다섯 번은 20칸마다, 이후에는 전체 땅의
        3%마다 카드가 나와요. 다섯 번째마다 저주를 골라야 해요.
      </p>
      <p>
        이로운 증강은 3개까지 보유하고 각각 3번 강화할 수 있어요. 충전된 능력은 슬롯을 누른 뒤
        보드에서 목표를 선택하세요. 능력에 표시되는 삽질 횟수는 직접 칸을 여는 행동을 세요.
      </p>
      <h3>조작법</h3>
      {[
        ['땅 파기', '클릭 또는 탭'],
        ['깃발 설치 · 해제', '우클릭 또는 길게 누르기'],
        ['주변 일괄 삽질', '깃발 수가 맞는 숫자 클릭'],
        ['판 이동', '드래그 · WASD · 방향키'],
        ['확대 · 축소', '휠 또는 두 손가락'],
        ['전체 보기', 'F'],
        ['위치 이동', '미니맵 확대 후 위치 선택'],
        ['능력 사용', '슬롯 클릭 또는 1 · 2 · 3'],
        ['일시 정지 · 취소', 'Esc'],
      ].map(([a, b]) => (
        <div className="row" key={a}>
          <b>{a}</b>
          <span>{b}</span>
        </div>
      ))}
      <p>
        깃발을 잘못 꽂으면 일괄 삽질 중 지뢰를 밟을 수 있어요. 검은 지뢰 표시는 확정된 위치예요.
      </p>
    </div>
  )
}
function App() {
  const [panel, open] = useState<Panel>(null)
  const [level, setLevel] = useState(0)
  const [seed, setSeed] = useState('')
  const [current, setCurrent] = useState<Session>()
  const [currentId, setId] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const [settings, change] = useState<Settings>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem('augPrefs') || 'null') ?? {
          sound: true,
          motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
          contrast: false,
        }
      )
    } catch {
      return { sound: false, motion: true, contrast: false }
    }
  })
  useEffect(() => {
    load()
      .then((s) => {
        if (s && s.game.status === 'playing') {
          setCurrent(s)
          setLevel(s.game.level)
          setPlaying(sessionStorage.getItem('augRoute') === 'playing')
        }
      })
      .catch(() => setError(true))
      .finally(() => setReady(true))
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('augPrefs', JSON.stringify(settings))
    } catch {
      setError(true)
    }
    document.documentElement.classList.toggle('still', !settings.motion)
  }, [settings])
  const inGame = !!current && playing
  const close = () => open(null)
  function route(game: boolean) {
    setPlaying(game)
    close()
    try {
      sessionStorage.setItem('augRoute', game ? 'playing' : 'home')
    } catch {
      setError(true)
    }
  }
  function home() {
    if (inGame) void current?.save()
    route(false)
  }
  function start(l = level, s = seed) {
    const run = new Session(
      new Game(l, s || crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase()),
    )
    setId((x) => x + 1)
    setCurrent(run)
    void run.save()
    route(true)
    if (settings.sound) tone(554)
  }
  const resume = current?.game.status === 'playing' ? () => route(true) : undefined
  return (
    <>
      <Header open={open} home={home} inGame={inGame} />
      {error && (
        <p role="alert">저장 데이터를 불러올 수 없습니다. 브라우저 저장 설정을 확인하세요.</p>
      )}
      {ready &&
        (inGame && current ? (
          <GameScreen
            key={currentId}
            session={current}
            settings={settings}
            paused={!!panel}
            pause={() => open('pause')}
            home={home}
            retry={() => start(current.game.level, current.game.seed)}
          />
        ) : (
          <Start
            level={level}
            change={setLevel}
            seed={seed}
            start={() => (resume ? open('replace') : start())}
            resume={resume}
            open={open}
          />
        ))}
      {panel === 'help' && (
        <Modal title="게임 방법" onClose={close}>
          <Help />
        </Modal>
      )}
      {panel === 'book' && (
        <Modal title="증강 도감" onClose={close}>
          <Encyclopedia />
        </Modal>
      )}
      {panel === 'settings' && (
        <Modal title="설정" onClose={close}>
          {(
            [
              ['sound', '효과음', Volume2],
              ['motion', '애니메이션', Waves],
              ['contrast', '색각 보조 · 고대비 숫자', Contrast],
            ] as const
          ).map(([k, label, Icon]) => (
            <div className="setting row" key={k}>
              <Icon />
              {label}
              <button
                aria-label={label}
                role="switch"
                aria-checked={settings[k]}
                onClick={() => change({ ...settings, [k]: !settings[k] })}
              >
                <span />
              </button>
            </div>
          ))}
        </Modal>
      )}
      {panel === 'seed' && (
        <Modal title="시드 설정" onClose={close}>
          <p>
            같은 난이도와 시드에서 같은 칸을 먼저 누르면 지뢰가 동일하게 배치됩니다. 비워 두면
            무작위로 시작합니다.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setSeed(String(new FormData(e.currentTarget).get('seed')).trim())
              close()
            }}
          >
            <input
              name="seed"
              autoFocus
              aria-label="게임 시드"
              placeholder="랜덤 시드"
              maxLength={32}
              defaultValue={seed}
            />
            <div className="actions">
              <button className="primary">적용</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setSeed('')
                  close()
                }}
              >
                <Dices />
                랜덤 시드
              </button>
            </div>
          </form>
        </Modal>
      )}
      {panel === 'replace' && (
        <Modal title="새 게임을 시작할까요?" onClose={close}>
          <p>진행 중인 게임을 새 게임으로 덮어씁니다.</p>
          <div className="actions">
            <button className="primary" onClick={() => start()}>
              새 게임 시작
            </button>
            <button className="secondary" onClick={close}>
              취소
            </button>
          </div>
        </Modal>
      )}
      {panel === 'pause' && current && (
        <Modal title="일시 정지" onClose={close}>
          <p>
            {levels[current.game.level].name} · {showTime(current.seconds)} ·{' '}
            {current.game.revealed}칸 공개
          </p>
          <SeedCopy game={current.game} />
          <div className="actions">
            <button className="primary" onClick={close}>
              <Play />
              계속하기
            </button>
            <button className="secondary" onClick={home}>
              <Home />
              홈으로
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
