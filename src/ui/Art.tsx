import { useId, type CSSProperties } from 'react'
import {
  HeartPulse,
  Pickaxe,
  Radar,
  Gem,
  ScanSearch,
  Orbit,
  Aperture,
  ShieldCheck,
  AudioLines,
  Compass,
  FlagTriangleRight,
  Triangle,
  Navigation,
  FlipHorizontal,
  Frame,
  Droplets,
  BatteryCharging,
  Crosshair,
  FlaskConical,
  BookMarked,
  ChessKnight,
  Grid3x3,
  Plus,
  CopyPlus,
  CircleHelp,
  Weight,
  BatteryLow,
  Mountain,
  CloudFog,
  Shuffle,
  Timer,
  Scan,
  ChevronsDown,
  Cloudy,
  LandPlot,
  ZapOff,
  TrendingDown,
  LockKeyhole,
  RadioTower,
  Flame,
  MapPinned,
  ScanEye,
  BadgeCheck,
  BatteryFull,
  Shield,
  type LucideIcon,
} from 'lucide-react'
import { curses, supplies } from '../game/catalog'
import { type Source } from '../game/effects'

export const icons: Record<Source, LucideIcon> = {
  life: HeartPulse,
  chain: Pickaxe,
  radar: Radar,
  luck: Gem,
  survey: ScanSearch,
  drone: Orbit,
  cave: Aperture,
  glove: ShieldCheck,
  echo: AudioLines,
  pioneer: Compass,
  banner: FlagTriangleRight,
  triangulate: Triangle,
  compass: Navigation,
  mirror: FlipHorizontal,
  rim: Frame,
  water: Droplets,
  capacitor: BatteryCharging,
  strike: Crosshair,
  alchemy: FlaskConical,
  archive: BookMarked,
  knight: ChessKnight,
  wide: Grid3x3,
  cross: Plus,
  breed: CopyPlus,
  unknown: CircleHelp,
  heavy: Weight,
  drain: BatteryLow,
  rock: Mountain,
  fog: CloudFog,
  shift: Shuffle,
  deadline: Timer,
  ring: Scan,
  downgrade: ChevronsDown,
  veil: Cloudy,
  sink: LandPlot,
  surge: ZapOff,
  weak: TrendingDown,
  seal: LockKeyhole,
  jam: RadioTower,
  heat: Flame,
  dig: MapPinned,
  mark: ScanEye,
  guard: Shield,
  battery: BatteryFull,
  safe: BadgeCheck,
}
export function Emblem({ id }: { id: Source }) {
  const Icon = icons[id]
  return (
    <span
      className={'emblem ' + id + (id in curses ? ' curse' : id in supplies ? ' supply' : '')}
      style={{ '--ink': accent(id) } as CSSProperties}
    >
      <Icon strokeWidth={1.65} />
    </span>
  )
}

export function accent(id: Source) {
  if (id in curses) return '#ce482d'
  if (id === 'mark') return '#be4633'
  if (id === 'battery' || id === 'capacitor') return '#83610a'
  if (['chain', 'life', 'water', 'safe', 'pioneer', 'compass', 'cave', 'dig'].includes(id))
    return '#018570'
  if (['echo', 'luck', 'mirror', 'archive', 'alchemy'].includes(id)) return '#764dc5'
  return '#3163cd'
}

const stone = 'M-7 -27 Q0 -31 7 -27 L48 -5 Q56 0 48 5 L7 27 Q0 31 -7 27 L-48 5 Q-56 0 -48 -5Z'
function Tile({
  x,
  y,
  h = 22,
  num = 0,
  tint = false,
}: {
  x: number
  y: number
  h?: number
  num?: number
  tint?: boolean
}) {
  return (
    <g transform={`translate(${x},${y})`}>
      <path
        d={`M-52 0V${h} q0 3 4 5 l41 22 q7 4 14 0 l41 -22 q4 -2 4 -5 V0Z`}
        fill={tint ? 'url(#lilacSide)' : 'url(#side)'}
      />
      <path d={stone} transform="translate(0 3)" fill={tint ? '#99b4fa' : '#d0dcfa'} />
      <path d={stone} fill={tint ? 'url(#lilac)' : 'url(#top)'} stroke="#fff" strokeWidth="1.3" />
      {num > 0 && (
        <text
          transform="matrix(.88 .47 -.82 .5 0 0)"
          y="15"
          fontSize="44"
          fontFamily="Arial,sans-serif"
          fontWeight="900"
          textAnchor="middle"
          fill={['', '#4973ef', '#12ae90', '#8860ed'][num]}
        >
          {num}
        </text>
      )}
    </g>
  )
}

function Flag() {
  return (
    <g transform="translate(239 165)">
      <ellipse rx="29" ry="10" fill="#8596bd" opacity=".45" filter="url(#soft)" />
      <ellipse rx="19" ry="9" fill="#253552" />
      <ellipse cy="-3" rx="17" ry="8" fill="url(#steel)" />
      <path d="M-4 -102h8V-4q-4 4-8 0Z" fill="url(#pole)" />
      <path
        d="M-1 -99C30 -122 54 -85 91 -104C95 -87 88 -62 98 -49C66 -28 38 -68 -1 -45Z"
        fill="url(#red)"
        stroke="#e73927"
        strokeWidth=".6"
      />
      <path d="M-1 -98C30 -120 54 -83 91 -103" fill="none" stroke="#ffaf95" strokeWidth="2.5" />
      <path d="M1 -96Q24 -108 45 -97Q37 -69 43 -52Q18 -58 1 -48Z" fill="#ff9376" opacity=".15" />
      <circle cy="-107" r="7" fill="url(#steel)" />
    </g>
  )
}

function Mine() {
  return (
    <g transform="translate(366 180)">
      <ellipse cy="62" rx="64" ry="25" fill="#6275ab" opacity=".49" filter="url(#soft)" />
      <ellipse cy="57" rx="34" ry="14" fill="#1c2852" opacity=".55" filter="url(#soft)" />
      {[-5, 40, 85, 130, 175, 220, 265, 310].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M-10 -77 Q-12 -81 0 -82 Q12 -81 10 -77 L15 -48 H-15Z" fill="url(#pole)" />
          <ellipse cy="-78" rx="10" ry="4" fill="url(#steel)" />
        </g>
      ))}
      <circle r="61" fill="url(#ball)" />
      <path
        d="M-47 -22Q-34 -54 3 -53"
        fill="none"
        stroke="white"
        strokeOpacity=".54"
        strokeWidth="6"
        strokeLinecap="round"
        filter="url(#soft)"
      />
      {[
        [20, -25, 28],
        [-39, 5, -70],
        [12, 33, 157],
      ].map(([x, y, a]) => (
        <g key={a} transform={`translate(${x} ${y}) rotate(${a})`}>
          <ellipse rx="15" ry="12" fill="#0c1021" />
          <path d="M-14 0L-11 -15H11L14 0Q0 18-14 0Z" fill="url(#pole)" />
          <ellipse rx="11" ry="8" cy="-15" fill="url(#steel)" stroke="#8294ae" strokeWidth=".7" />
        </g>
      ))}
    </g>
  )
}
export function HeroArt() {
  return (
    <svg viewBox="0 0 645 415" aria-hidden className="heroArt">
      <defs>
        <linearGradient id="top" x2=".4" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#edf4ff" />
        </linearGradient>
        <linearGradient id="side">
          <stop stopColor="#acbdec" />
          <stop offset=".46" stopColor="#c9d9ff" />
          <stop offset=".53" stopColor="#879dd9" />
          <stop offset="1" stopColor="#b0bef4" />
        </linearGradient>
        <linearGradient id="lilacSide">
          <stop stopColor="#7390de" />
          <stop offset=".46" stopColor="#a9bafa" />
          <stop offset=".53" stopColor="#566bb5" />
          <stop offset="1" stopColor="#8399ec" />
        </linearGradient>
        <linearGradient id="lilac" x2=".3" y2="1">
          <stop stopColor="#eff4ff" />
          <stop offset="1" stopColor="#afc9ff" />
        </linearGradient>
        <linearGradient id="pole">
          <stop stopColor="#0d1328" />
          <stop offset=".28" stopColor="#596780" />
          <stop offset=".48" stopColor="#2e3748" />
          <stop offset="1" stopColor="#060913" />
        </linearGradient>
        <linearGradient id="steel" x2=".4" y2="1">
          <stop stopColor="#9aaec9" />
          <stop offset=".38" stopColor="#4d607e" />
          <stop offset="1" stopColor="#171b2b" />
        </linearGradient>
        <radialGradient id="ball" cx=".29" cy=".2" r=".83">
          <stop stopColor="#97a9ca" />
          <stop offset=".25" stopColor="#445069" />
          <stop offset=".51" stopColor="#222c41" />
          <stop offset=".83" stopColor="#080c1b" />
          <stop offset=".93" stopColor="#141936" />
          <stop offset="1" stopColor="#404775" />
        </radialGradient>
        <linearGradient id="red">
          <stop stopColor="#e72713" />
          <stop offset=".22" stopColor="#ff6448" />
          <stop offset=".5" stopColor="#ff4d33" />
          <stop offset=".76" stopColor="#e83027" />
          <stop offset="1" stopColor="#ff7048" />
        </linearGradient>
        <filter id="soft" x="-50%" y="-80%" width="200%" height="260%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="blur" x="-40%" y="-50%" width="200%" height="220%">
          <feGaussianBlur stdDeviation="19" />
        </filter>
      </defs>
      <path d="M92 247L318 137L538 257L309 387Z" fill="#4955bb" opacity=".42" filter="url(#blur)" />
      <Tile x={294} y={102} tint />
      <Tile x={239} y={133} />
      <Tile x={349} y={133} />
      <Tile x={184} y={164} num={1} />
      <Tile x={294} y={164} />
      <Tile x={404} y={164} tint />
      <Tile x={129} y={195} num={2} />
      <Tile x={239} y={195} />
      <Tile x={349} y={195} />
      <Tile x={459} y={195} num={1} />
      <Tile x={184} y={226} tint />
      <Tile x={294} y={226} num={1} />
      <Tile x={404} y={226} tint />
      <Tile x={239} y={257} num={1} />
      <Tile x={349} y={257} num={2} />
      <Tile x={294} y={288} tint />
      <Tile x={239} y={165} h={34} />
      <Flag />
      <Mine />
      <g transform="translate(37 18) rotate(7 450 260)">
        <Tile x={455} y={265} num={3} />
      </g>
      <g transform="translate(9 -30) rotate(-9 120 135) scale(.84)">
        <Tile x={130} y={145} tint />
      </g>
      {[
        [60, 206, 11],
        [152, 290, 19],
        [496, 99, 22],
        [533, 123, 8],
        [394, 348, 10],
        [146, 50, 7],
      ].map(([x, y, r]) => (
        <path
          key={x}
          transform={`translate(${x},${y}) scale(${r / 20})`}
          fill="white"
          d="M0 -20 Q2 -2 18 0 Q2 2 0 20 Q-2 2 -18 0 Q-2 -2 0 -20"
        />
      ))}
    </svg>
  )
}

export function DifficultyArt({ level }: { level: number }) {
  const id = useId()
  const [bright, mid, dark] = [
    ['#a3f0d6', '#48cca9', '#1aa88e'],
    ['#bcd8ff', '#69a5fe', '#457bf4'],
    ['#e6cbff', '#b68bfb', '#8c54ed'],
  ][level]
  const n = level + 2
  const center = Math.floor((n - 1) / 2)
  return (
    <svg viewBox="0 0 72 64" className="difficultyArt" aria-hidden>
      <defs>
        <linearGradient id={id} x2=".7" y2="1">
          <stop stopColor={bright} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
      </defs>
      {Array.from({ length: n * n }, (_, i) => {
        const x = i % n,
          y = Math.floor(i / n)
        const raised = x === center && y === center
        const h = 5 + level * 2 + (raised ? 6 : 0)
        return (
          <g
            key={i}
            className={raised ? 'centerTile' : undefined}
            transform={`translate(${36 + ((x - y) * 32) / n} ${8 + ((x + y + 1) * 18) / n}) scale(${1 / n})`}
          >
            <path d={`M-30 0V${h * n}L0 ${h * n + 17}V16Z`} fill={mid} />
            <path d={`M30 0V${h * n}L0 ${h * n + 17}V16Z`} fill={dark} />
            <path d="M-30 0L0 -17L30 0L0 17Z" fill={`url(#${id})`} stroke="#fff" strokeWidth=".8" />
          </g>
        )
      })}
    </svg>
  )
}
