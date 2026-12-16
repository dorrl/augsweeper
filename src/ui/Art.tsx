import { type CSSProperties } from 'react'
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
