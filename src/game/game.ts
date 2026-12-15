import {
  curses,
  levels,
  trees,
  supplies,
  slots,
  keys,
  next,
  describe,
  type Node,
  type Card,
  type Build,
  type Power,
  type Curse,
} from './catalog'
import { patterns, neighbors, clamp, earned, hash, type Pattern } from './board'

import {
  isActive,
  intervals,
  rollFinal,
  type GameEffectEvent,
  type Source,
  type Active,
} from './effects'
export type { Active } from './effects'
type Predicate = (i: number) => boolean
type Result = 'playing' | 'lost' | 'won'

export const flagReviewLimit = 10
export const reviewedMark = 3
export const digLimitMs = 60_000

export class Game {
  readonly size: number
  readonly total: number
  mines: Uint8Array
  numbers: Uint8Array
  open: Uint8Array
  flags: Uint8Array // 1 player, 2 confirmed
  rocks: Uint8Array // 1 untouched, 2 cracked
  hidden: Uint8Array
  safe: Uint8Array // 1 supply, 2 compass, 3 corrected manual flag
  sealed: Uint8Array
  veiled: number[] = []
  revivals = 0
  extraStrikes = 0
  archive: number[] = []
  interrupted: Power | null = null
  jamTurns = 0
  heatSource: Active | null = null
  heatTurns = 0
  sinkCounter = 0
  jamCounter = 0
  capacitorTicks = 0
  capacitorPulse = 0
  events: GameEffectEvent[] = []
  private confirmations = 0
  private fresh: number[] = []
  pattern: Pattern = 'standard'
  mineCount: number
  revealed = 0
  claimed = 0
  digs = 0
  digTimeMs = digLimitMs
  flagCount = 0
  last = -1
  first = -1
  hit = -1
  status: Result = 'playing'
  rng: number
  hand: Card[] = []
  powers: Build[] = []
  penalties: Curse[] = []
  recent: number[] = []
  streak = 0
  echoes = 0
  unlucky = 0
  deathRemaining = -1
  lifeShield = 0
  gloveShield = 0
  retried = false
  guards = 0
  moves = 0
  message = ''
  changed: number[] = []
  shifted: number[] = []
  revision = 0

  constructor(
    readonly level: number,
    readonly seed: string,
  ) {
    this.rng = hash(seed)
    this.size = levels[level].size
    this.total = this.size ** 2
    this.mineCount = levels[level].mines
    this.mines = new Uint8Array(this.total)
    this.numbers = new Uint8Array(this.total)
    this.open = new Uint8Array(this.total)
    this.flags = new Uint8Array(this.total)
    this.rocks = new Uint8Array(this.total)
    this.hidden = new Uint8Array(this.total)
    this.safe = new Uint8Array(this.total)
    this.sealed = new Uint8Array(this.total)
  }
  get adj() {
    return neighbors(this.size, this.pattern)
  }
  get pending() {
    return Math.max(0, earned(this.revealed, this.total) - this.claimed)
  }
  get blocked() {
    return this.status !== 'playing' || this.hand.length > 0
  }
  get remaining() {
    return this.total - this.mineCount - this.revealed
  }
  get reviewedFlag() {
    return this.remaining <= flagReviewLimit ? this.safe.indexOf(reviewedMark) : -1
  }
  get canReviewFlag() {
    return (
      !this.blocked &&
      this.first >= 0 &&
      this.remaining > 0 &&
      this.remaining <= flagReviewLimit &&
      this.flagCount > this.mineCount &&
      this.reviewedFlag === -1
    )
  }
  get curseTurn() {
    return (this.claimed + 1) % 5 === 0
  }
  power(id: Power) {
    return this.powers.find((p) => p.id === id)
  }
  has(id: Power, node?: Node) {
    const b = this.power(id)
    return !!b && (!node || b.path.includes(node))
  }
  rare(id: Power) {
    return !!this.power(id)?.transcendent
  }
  locked(id: Power) {
    if (this.interrupted === id) return this.jamTurns
    if (this.heatTurns && this.heatSource !== id && this.manual(id)) return this.heatTurns
    return 0
  }
  manual(id: Power): id is Active {
    return isActive(id) && (id !== 'compass' || this.has(id, 'A2'))
  }
  ready(id: Power): id is Active {
    return (
      this.manual(id) &&
      !this.locked(id) &&
      (!!this.power(id)?.charges || (id === 'strike' && !!this.extraStrikes))
    )
  }
  get lives() {
    return this.has('life') ? Math.max(0, (this.rare('life') ? 3 : 1) - this.revivals) : 0
  }
  cursed(c: Curse) {
    return this.penalties.includes(c)
  }
  visible(i: number) {
    return !this.open[i] || !this.numbers[i] || !this.hidden[i]
  }
  private rand() {
    let x = this.rng
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.rng = x >>> 0
    return this.rng / 4294967296
  }
  private chance(p: number) {
    return this.rand() < p * (this.cursed('heavy') ? 0.75 : 1)
  }
  private take<T>(items: T[], n: number) {
    const len = Math.min(n, items.length)
    for (let k = 0; k < len; k++) {
      const j = k + Math.floor(this.rand() * (items.length - k))
      ;[items[k], items[j]] = [items[j], items[k]]
    }
    return items.slice(0, len)
  }
  private find(test: Predicate) {
    const out: number[] = []
    for (let i = 0; i < this.total; i++) if (test(i)) out.push(i)
    return out
  }
  private sample(test: Predicate, count: number) {
    if (count > 16) return this.take(this.find(test), count)
    const picks: number[] = []
    for (let k = 0; k < count * 12 && picks.length < count; k++) {
      const i = Math.floor(this.rand() * this.total)
      if (test(i) && !picks.includes(i)) picks.push(i)
    }
    if (picks.length < count) return this.take(this.find(test), count)
    return picks
  }
  index(x: number, y: number) {
    return x >= 0 && x < this.size && y >= 0 && y < this.size ? y * this.size + x : -1
  }
  square(i: number, r: number) {
    const cells: number[] = []
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const j = this.index((i % this.size) + x, Math.floor(i / this.size) + y)
        if (j >= 0) cells.push(j)
      }
    return cells
  }
  private generate(i: number) {
    this.first = i
    const center =
      clamp(i % this.size, 1, this.size - 2) +
      this.size * clamp(Math.floor(i / this.size), 1, this.size - 2)
    const safe = new Set(this.square(center, 1))
    for (const cell of this.sample((j) => !safe.has(j), this.mineCount)) this.mines[cell] = 1
    this.recount()
  }
  private recount() {
    const adj = this.adj
    for (let i = 0; i < this.total; i++) {
      let n = 0
      for (const j of adj[i]) n += this.mines[j]
      if (n !== this.numbers[i] && this.open[i]) this.shifted.push(i)
      this.numbers[i] = n
    }
  }
  // Older saves may have a retired scan active or still offered in a three-card hand.
  restoreScans() {
    if (this.pattern !== 'standard' && !patterns.some((p) => p === this.pattern)) {
      this.penalties = this.penalties.filter((id) => id !== this.pattern)
      this.pattern = 'standard'
      this.recount()
      this.shifted = []
      this.message = '기존 감지 카드가 삭제되어 기본 감지로 돌아왔어요.'
    }
    for (const card of this.hand) {
      if (card.kind !== 'curse' || Object.hasOwn(curses, card.id)) continue
      const replacement = patterns.find(
        (id) => !this.cursed(id) && !this.hand.some((c) => c.id === id),
      )
      if (replacement) card.id = replacement
    }
  }
  private mark(i: number, value: number) {
    if (this.flags[i] === value) return
    if (value === 2) this.confirmations++
    if (!this.flags[i] && value) this.flagCount++
    if (this.flags[i] && !value) this.flagCount--
    this.flags[i] = value
    this.changed.push(i)
  }
  private confirm(cells: number[], n = Infinity) {
    const confirmed = this.take(
      cells.filter((i) => this.mines[i] && this.flags[i] !== 2),
      n,
    )
    for (const i of confirmed) this.mark(i, 2)
    return confirmed
  }
  private revealMines(n: number) {
    for (const i of this.sample((j) => !!this.mines[j] && !this.flags[j], n)) this.mark(i, 2)
  }
  private free(i: number) {
    return !this.open[i] && !this.mines[i] && !this.flags[i]
  }
  // Each cell is enqueued at most once. Zero regions stop at flags and rock.
  private available(i: number) {
    return this.free(i) && !this.rocks[i] && !this.sealed[i]
  }
  private reveal(cells: number[], basic = false, exact = false) {
    const adj = this.adj,
      queue: number[] = [],
      direct: number[] = []
    const add = (i: number) => {
      if (!this.free(i) || this.rocks[i] || (!basic && this.sealed[i])) return false
      this.safe[i] = 0
      if (this.cursed('veil') && this.numbers[i]) this.fresh.push(i)
      this.open[i] = 1
      this.revealed++
      this.changed.push(i)
      if (!this.numbers[i]) queue.push(i)
      return true
    }
    const limited = !basic && !exact && this.cursed('weak')
    const eligible = limited ? cells.filter((i) => this.available(i)) : cells
    const limit = limited ? Math.max(1, Math.floor(eligible.length * 0.75)) : eligible.length
    for (const i of eligible) {
      if (direct.length >= limit) break
      if (add(i)) direct.push(i)
    }
    for (let k = 0; k < queue.length; k++) for (const i of adj[queue[k]]) add(i)
    return direct
  }
  private randomDig(n: number, test: Predicate = () => true) {
    return this.reveal(this.sample((i) => this.available(i) && test(i), n))
  }
  private nearest(i: number, n: number, test: Predicate) {
    const x = i % this.size,
      y = Math.floor(i / this.size),
      out: number[] = []
    for (let r = 1; r < this.size && out.length < n; r++) {
      const ring: number[] = []
      const add = (dx: number, dy: number) => {
        const cell = this.index(x + dx, y + dy)
        if (cell >= 0 && test(cell)) ring.push(cell)
      }
      for (let k = -r; k <= r; k++) {
        add(k, -r)
        add(k, r)
        if (Math.abs(k) !== r) {
          add(-r, k)
          add(r, k)
        }
      }
      out.push(...this.take(ring, n - out.length))
    }
    return out
  }
  private nearby(i: number, n: number, toward?: number) {
    const valid = (j: number) => this.available(j)
    if (toward === undefined) return this.reveal(this.nearest(i, n, valid))
    const dx = (toward % this.size) - (i % this.size),
      dy = Math.floor(toward / this.size) - Math.floor(i / this.size)
    const selected = this.nearest(
      i,
      n,
      (j) =>
        valid(j) &&
        dx * ((j % this.size) - (i % this.size)) +
          dy * (Math.floor(j / this.size) - Math.floor(i / this.size)) >
          0,
    )
    return this.reveal(selected)
  }
  // Isolate deltas per effect, even when several powers fire on the same dig.
  private capture(type: GameEffectEvent['type'], origin: number, sourceId?: Source) {
    const changed = this.changed.length,
      shifted = this.shifted.length,
      opened = this.revealed,
      confirmed = this.confirmations
    return (force = false) => {
      const targets = this.changed.slice(changed).concat(this.shifted.slice(shifted))
      if (!force && !targets.length) return
      this.events.push({
        type,
        origin,
        sourceId,
        targets,
        revealed: this.revealed - opened,
        confirmed: this.confirmations - confirmed,
        transcendent: !!sourceId && this.powers.some((b) => b.id === sourceId && b.transcendent),
      })
    }
  }
  private start() {
    this.events = []
    this.fresh = []
    this.confirmations = 0
    this.message = ''
    this.changed = []
    this.shifted = []
    this.revision++
  }
  private finish() {
    if (this.fresh.length) {
      for (const j of this.fresh) this.hidden[j] = 2
      this.veiled.push(...this.fresh)
      this.fresh = []
    }
    if (this.status === 'playing' && !this.remaining) this.status = 'won'
    if (this.status !== 'playing')
      this.capture(
        this.status === 'won' ? 'win' : 'lose',
        this.status === 'won' ? this.last : this.hit,
      )(true)
    if (this.status === 'playing' && this.pending) this.offer()
  }
  get timedOut() {
    return this.status === 'lost' && this.digTimeMs === 0
  }
  elapse(ms: number) {
    if (this.blocked || !this.cursed('deadline')) return false
    this.digTimeMs = Math.max(0, this.digTimeMs - Math.max(0, ms))
    if (this.digTimeMs > 0) return false
    this.start()
    this.status = 'lost'
    this.message = '시간 압박 · 60초 안에 삽질하지 못했어요.'
    this.finish()
    return true
  }
  flag(i: number) {
    if (
      this.blocked ||
      i < 0 ||
      i >= this.total ||
      this.open[i] ||
      this.flags[i] === 2 ||
      this.safe[i]
    )
      return
    this.start()
    const done = this.capture('flag', i)
    this.mark(i, this.flags[i] ? 0 : 1)
    done()
  }
  reviewFlag() {
    if (!this.canReviewFlag) return
    // Scan only on request. A safe mark protects the correction until the player digs.
    const i = this.flags.findIndex((flag, j) => flag === 1 && !this.mines[j] && !this.open[j])
    if (i === -1) return
    this.start()
    this.mark(i, 0)
    this.safe[i] = reviewedMark
    this.message = '안전 칸에 꽂힌 깃발을 하나 해제했어요.'
  }
  private revivalBonus() {
    const pct = this.has('life', 'final')
      ? 50
      : this.has('life', 'A1')
        ? 25
        : this.has('life', 'A')
          ? 10
          : 0
    return Math.floor((Math.max(this.deathRemaining, 0) * pct) / 100)
  }
  private defend(i: number) {
    const done = this.capture('defend', i)
    let source: Source = 'glove'
    let effect = ''
    if (this.lifeShield) {
      effect = '생존 본능'
      source = 'life'
      if (this.has('life', 'B2')) this.nearby(i, 5)
    } else if (this.gloveShield) effect = '잔류 보호'
    else if (this.guards) {
      this.guards--
      effect = '위험 감지기'
      source = 'guard'
    } else {
      const b = this.power('glove')
      if (b && (!this.locked('glove') || b.charges)) {
        const p = this.has('glove', 'A1') ? 0.45 : this.has('glove', 'A') ? 0.35 : 0.25
        let ok = b.charges > 0 || this.chance(p)
        if (!ok && this.has('glove', 'A2') && !this.retried) {
          this.retried = true
          ok = this.chance(p)
        }
        if (ok) {
          if (b.charges) b.charges--
          effect = '방폭 장갑'
          if (this.has('glove', 'B')) this.nearby(i, this.has('glove', 'B1') ? 15 : 6)
          if (this.has('glove', 'B2')) this.gloveShield = 5
        }
      }
      if (!effect && this.lives > 0) {
        this.revivals++
        source = 'life'
        effect = '두 번째 기회'
        this.deathRemaining = this.remaining
        this.mark(i, 2)
        this.randomDig(this.revivalBonus())
        if (this.has('life', 'A2')) this.revealMines(15)
        if (this.has('life', 'B')) this.lifeShield = this.has('life', 'B1') ? 25 : 10
      }
    }
    if (effect) {
      this.mark(i, 2)
      done(true)
      const event = this.events[this.events.length - 1]
      event.sourceId = source
      if (effect === '두 번째 기회') event.type = 'revive'
      event.transcendent = source !== 'guard' && this.rare(source)
      this.message = effect + ' · 지뢰 방어 성공'
    } else {
      this.status = 'lost'
      this.hit = i
    }
  }
  private clearVeil() {
    for (const j of this.veiled) {
      this.hidden[j] = 0
      this.changed.push(j)
    }
    this.veiled = []
  }
  wait() {
    if (this.blocked || !this.veiled.length) return
    this.start()
    const done = this.capture('wait', this.last, 'veil')
    this.clearVeil()
    done()
  }
  dig(i: number) {
    if (this.blocked || i < 0 || i >= this.total || this.flags[i]) return
    const chord = !!this.open[i]
    const adj = this.adj[i]
    if (chord && (!this.visible(i) || adj.filter((j) => this.flags[j]).length !== this.numbers[i]))
      return
    const targets = chord ? adj.filter((j) => !this.flags[j] && !this.open[j]) : [i]
    if (!targets.length) return
    this.start()
    // A valid dig includes cracking rock or hitting a protected mine, even without a reveal.
    this.digTimeMs = digLimitMs
    if (this.first < 0) this.generate(i)
    const local = neighbors(this.size, 'standard')[i]
    const cover = (local.filter((j) => !this.open[j]).length / local.length) * 8
    const past = this.has('pioneer', 'B2')
      ? this.nearest(i, 1, (j) => !!this.open[j])[0]
      : undefined
    const protectedLife = this.lifeShield > 0,
      protectedGlove = this.gloveShield > 0
    const done = this.capture('dig', i)
    const compass = this.safe[i] === 2
    let success = -1,
      collision = -1
    for (const j of targets) {
      if (this.open[j] || this.flags[j]) continue
      if (this.mines[j]) {
        collision = j
        break
      }
      if (this.rocks[j] === 1) {
        this.rocks[j] = 2
        this.changed.push(j)
        this.message = '암반을 한 번 더 파세요'
        continue
      }
      this.rocks[j] = 0
      if (success === -1) success = j
      this.reveal([j], true)
    }
    const exposed = this.changed.slice()
    done()
    if (collision >= 0) this.defend(collision)
    // A protected click costs one turn, even on a mine. New shields start next turn.
    if (protectedLife) this.lifeShield--
    if (protectedGlove) this.gloveShield--
    if (success !== -1 && this.status === 'playing') {
      this.last = i
      this.digs++
      this.clearVeil()
      const correctChord = chord && collision < 0 && adj.some((j) => this.flags[j] === 1)
      this.trigger(
        i,
        this.numbers[success],
        chord ? -1 : cover,
        past,
        correctChord,
        exposed,
        compass,
      )
      this.turnEffects(i)
      if (this.cursed('shift') && ++this.moves >= 50) {
        this.moves = 0
        const shifted = this.capture('curse', i, 'shift')
        this.moveMines()
        shifted(true)
      }
    }
    this.finish()
  }
  private turnEffects(i: number) {
    if (this.jamTurns && !--this.jamTurns) this.interrupted = null
    if (this.heatTurns && !--this.heatTurns) this.heatSource = null
    if (this.cursed('sink') && ++this.sinkCounter === 40) {
      this.sinkCounter = 0
      for (const j of this.sample((k) => this.free(k) && !this.rocks[k] && !this.safe[k], 8))
        this.rocks[j] = 1
      // The effect signals a change without leaking the undiscovered rock positions.
      this.capture('curse', i, 'sink')(true)
    }
    if (this.cursed('jam') && ++this.jamCounter === 30) {
      this.jamCounter = 0
      const target = this.take(
        this.powers.filter((p) => p.id !== 'life'),
        1,
      )[0]
      if (target) {
        this.jamTurns = 5
        this.interrupted = target.id
        this.capture('curse', i, 'jam')(true)
      }
    }
  }
  interval(id: Power) {
    const base =
      id === 'glove' && this.has(id, 'final')
        ? this.rare(id)
          ? 25
          : 100
        : (intervals[id]?.[this.has(id, 'A1') ? 2 : this.has(id, 'A') ? 1 : 0] ?? 0)
    if (!base) return 0
    const reduction =
      !this.has('capacitor') || this.interrupted === 'capacitor'
        ? 0
        : this.has('capacitor', 'A1')
          ? 0.35
          : this.has('capacitor', 'A')
            ? 0.25
            : 0.15
    const multiplier =
      (this.cursed('drain') ? 1.5 : 1) *
      (1 - reduction) *
      (id === 'survey' && this.rare(id) ? 0.25 : 1)
    return Math.max(1, Math.ceil(base * multiplier))
  }
  capacity(id: Power) {
    if (id === 'glove' && this.has(id, 'final')) return this.rare(id) ? 4 : 1
    if (!this.manual(id)) return 0
    if (!this.has(id, 'A2')) return 1
    return id === 'radar' ? 3 : id === 'drone' ? 1 : 2
  }
  private markSafe(i: number, n: number, compass = false) {
    const cells = (j: number) =>
      this.free(j) && !this.safe[j] && !this.rocks[j] && (!compass || !this.sealed[j])
    const selected = compass ? this.nearest(i, n, cells) : this.sample(cells, n)
    for (const j of selected) {
      this.safe[j] = compass ? 2 : 1
      this.changed.push(j)
    }
  }
  private point(i: number) {
    const count =
      (this.has('compass', 'B1') ? 6 : this.has('compass', 'B') ? 4 : 2) *
      (this.rare('compass') ? 4 : 1)
    if (!this.has('compass', 'final')) return this.markSafe(i, count, true)
    const opened = this.nearby(i, count)
    if (this.has('compass', 'B2')) for (const cell of opened) this.nearby(cell, 3)
  }
  private mirror(i: number, h: (n: Node) => boolean) {
    const x = i % this.size,
      y = Math.floor(i / this.size),
      end = this.size - 1
    const points = [this.total - 1 - i, this.index(end - x, y), this.index(x, end - y)]
    for (const p of new Set(points.slice(0, h('A2') ? 2 : 1))) {
      this.nearby(p, h('B1') ? 8 : h('B') ? 5 : 3)
      if (h('B2')) this.confirm(this.nearest(p, 2, (j) => !!this.mines[j] && !this.flags[j]))
    }
    if (h('final'))
      for (const p of new Set(points.slice(0, this.rare('mirror') ? 3 : 1)))
        this.reveal(this.square(p, 1))
  }
  private alchemy(i: number, h: (n: Node) => boolean) {
    const count = (h('B1') ? 3 : h('B') ? 2 : 1) + (h('final') ? (this.rare('alchemy') ? 8 : 2) : 0)
    const cells = this.nearest(i, count, (j) => !!this.mines[j] && !this.flags[j])
    if (!cells.length) return
    for (const j of cells) this.mines[j] = 0
    this.mineCount -= cells.length
    this.recount()
    this.reveal(cells, false, true)
    if (h('A2')) this.nearby(cells[0], 3)
    if (h('B2'))
      for (const j of this.sample((k) => !!this.rocks[k], 5)) {
        this.rocks[j] = 0
        this.changed.push(j)
      }
  }
  private advance(b: Build, delta: number, i: number) {
    const { id } = b
    const period = this.interval(id)
    if (!period || this.interrupted === id) return
    b.ticks += delta
    if (b.ticks < period) return
    const cap = this.capacity(id)
    const done = this.capture(cap ? 'charge' : 'activate', i, id)
    const prev = b.charges
    const h = (n: Node) => b.path.includes(n)
    // An extra pulse can cross multiple short intervals.
    while (b.ticks >= period) {
      b.ticks -= period
      if (cap) b.charges = Math.min(cap, b.charges + 1)
      else if (id === 'survey') this.survey(h)
      else if (id === 'cave') this.cave(h)
      else if (id === 'mirror') this.mirror(i, h)
      else if (id === 'compass') this.point(i)
      else if (id === 'alchemy') this.alchemy(i, h)
    }
    done(prev !== b.charges)
  }
  private recharge(includePassive = false) {
    for (const b of this.powers) {
      const cap = this.capacity(b.id)
      if (cap && b.charges < cap) {
        b.charges++
        this.capture('charge', this.last, b.id)(true)
      } else if (!cap && includePassive)
        this.advance(b, Math.ceil(this.interval(b.id) / 2), this.last)
    }
  }
  private powerPulse(i: number) {
    if (!this.has('capacitor') || this.interrupted === 'capacitor') return
    if (
      this.has('capacitor', 'B') &&
      ++this.capacitorTicks >= (this.has('capacitor', 'B1') ? 6 : 10)
    ) {
      this.capacitorTicks = 0
      this.capture('activate', i, 'capacitor')(true)
      for (const b of this.powers) this.advance(b, this.has('capacitor', 'B2') ? 6 : 3, i)
    }
    if (
      this.has('capacitor', 'final') &&
      ++this.capacitorPulse >= (this.rare('capacitor') ? 10 : 40)
    ) {
      this.capacitorPulse = 0
      this.capture('activate', i, 'capacitor')(true)
      this.recharge()
    }
  }
  private border(exposed: number[], count: number) {
    const cells = new Set<number>()
    const adj = this.adj
    for (const c of exposed) for (const j of adj[c]) if (this.available(j)) cells.add(j)
    this.reveal(this.take([...cells], count))
  }
  private trigger(
    i: number,
    num: number,
    cover: number,
    past: number | undefined,
    correctChord: boolean,
    exposed: number[],
    compass: boolean,
  ) {
    // Snapshot the clue before other powers on this dig can confirm or remove mines.
    const unconfirmed =
      cover >= 0 && this.has('triangulate')
        ? num - this.adj[i].filter((j) => this.flags[j] === 2).length
        : 0
    for (const b of this.powers) {
      const id = b.id,
        h = (n: Node) => b.path.includes(n)
      if (id === this.interrupted || id === 'capacitor') continue
      if (id === 'compass' && compass && h('B2')) {
        const bonus = this.capture('activate', i, id)
        this.nearby(i, 3)
        bonus()
      }
      if (this.interval(id)) {
        this.advance(b, 1, i)
        continue
      }
      const done = this.capture('activate', i, id)
      switch (id) {
        case 'banner':
          if (correctChord) {
            b.ticks++
            this.nearby(i, h('A1') ? 5 : h('A') ? 3 : 2)
            if (h('A2')) this.confirm(this.nearest(i, 1, (j) => !!this.mines[j] && !this.flags[j]))
            if (h('B') && b.ticks % (h('B1') ? 3 : 5) === 0) this.nearby(i, h('B2') ? 16 : 8)
            if (h('final') && b.ticks % 4 === 0) this.nearby(i, b.transcendent ? 48 : 12)
          }
          break
        case 'triangulate':
          if (unconfirmed >= (h('A1') ? 1 : h('A') ? 2 : 3)) {
            const count = (h('B1') ? 3 : h('B') ? 2 : 1) + (h('A2') && unconfirmed >= 4 ? 2 : 0)
            const found = this.confirm(
              this.nearest(i, count, (j) => !!this.mines[j] && !this.flags[j]),
            )
            if (h('B2')) for (const c of found) this.nearby(c, 1)
            if (h('final')) this.nearby(i, b.transcendent ? 20 : 5)
          }
          break
        case 'rim': {
          const depth = h('A1') ? 8 : h('A') ? 5 : 3
          const edge = (v: number) => v < depth || v >= this.size - depth
          const rim = (j: number) => edge(j % this.size) || edge(Math.floor(j / this.size))
          if (!rim(i)) break
          const times = h('A2') && edge(i % this.size) && edge(Math.floor(i / this.size)) ? 2 : 1
          for (let k = 0; k < times; k++) {
            this.nearby(i, h('B1') ? 8 : h('B') ? 5 : 3)
            if (h('B2'))
              this.confirm(this.sample((j) => !!this.mines[j] && !this.flags[j] && rim(j), 1))
            if (h('final') && ++b.ticks % 3 === 0) this.randomDig(b.transcendent ? 40 : 10, rim)
          }
          break
        }
        case 'water':
          if (
            cover >= 0 &&
            (num === 0 || (h('B') && num <= (h('B2') ? 2 : 1) && this.chance(h('B1') ? 0.4 : 0.2)))
          ) {
            this.border(exposed, h('A1') ? 15 : h('A') ? 10 : 6)
            if (h('A2')) this.revealMines(3)
            if (h('final'))
              for (let k = 0; k < (b.transcendent ? 4 : 1); k++)
                this.randomDig(1, (j) => !this.numbers[j])
          }
          break
        case 'archive':
          if (cover >= 0 && !this.archive.includes(num)) {
            this.archive.push(num)
            if (this.archive.length >= (h('A1') ? 2 : h('A') ? 3 : 4)) {
              this.randomDig(
                (h('B1') ? 25 : h('B') ? 18 : 12) + (h('final') ? (b.transcendent ? 60 : 15) : 0),
              )
              if (h('B2')) this.revealMines(4)
              this.archive = h('A2') ? [num] : []
            }
          }
          break
        case 'chain': {
          if (!this.chance(h('A1') ? 0.4 : h('A') ? 0.3 : 0.2) && !(h('A2') && this.chance(0.1)))
            break
          const more = this.nearby(i, h('B1') ? 7 : h('B') ? 5 : 3)
          if (h('B2') && more.length) {
            const opposite = this.index(
              clamp(2 * (i % this.size) - (more[0] % this.size), 0, this.size - 1),
              clamp(
                2 * Math.floor(i / this.size) - Math.floor(more[0] / this.size),
                0,
                this.size - 1,
              ),
            )
            more.push(...this.nearby(i, 2, opposite))
          }
          if (h('final')) {
            let count = 0
            for (let k = 0; k < more.length && count < 50; k++)
              if (this.chance(0.2)) {
                count++
                more.push(...this.nearby(more[k], b.transcendent ? 9 : 3))
              }
          }
          break
        }
        case 'luck': {
          if (
            !(h('A2') && this.unlucky >= 15) &&
            !this.chance(h('A1') ? 0.11 : h('A') ? 0.08 : 0.05)
          ) {
            this.unlucky++
            break
          }
          this.unlucky = 0
          let n =
            (h('B1') ? 30 : h('B') ? 20 : 12) *
            (h('final') && this.chance(b.transcendent ? 0.8 : 0.2) ? 3 : 1)
          if (h('B2')) n -= this.randomDig(2, (j) => !this.numbers[j]).length
          this.randomDig(n)
          break
        }
        case 'pioneer':
          if (cover >= (h('A1') ? 6 : h('A') ? 7 : 8)) {
            this.nearby(i, h('B1') ? 15 : h('B') ? 9 : 5)
            if (h('A2')) this.confirm(this.nearest(i, 1, (j) => !!this.mines[j] && !this.flags[j]))
            if (h('B2')) this.nearby(i, 6, past)
            if (h('final')) this.reveal(this.square(i, b.transcendent ? 5 : 2))
          }
          break
        case 'echo':
          if (
            this.recent
              .slice(0, h('A2') ? 2 : 1)
              .some((n) => Math.abs(num - n) <= (h('A1') ? 2 : h('A') ? 1 : 0))
          ) {
            this.nearby(
              i,
              h('B2') ? Math.min(16, 6 + this.streak * 2) : h('B1') ? 10 : h('B') ? 6 : 3,
            )
            this.streak++
            if (++this.echoes % (b.transcendent ? 1 : 5) === 0 && h('final'))
              this.reveal(this.square(i, 2))
          } else this.streak = 0
          this.recent = [num, ...this.recent.slice(0, 1)]
      }
      done()
    }
    this.powerPulse(i)
  }
  private survey(h: (n: Node) => boolean) {
    const adj = this.adj
    const targets = this.sample(
      (j) => !!this.mines[j] && !this.flags[j] && adj[j].some((k) => this.open[k]),
      h('B1') ? 3 : h('B') ? 2 : 1,
    )
    for (const m of targets) {
      this.mark(m, 2)
      if (h('B2')) this.nearby(m, 1)
    }
    if (h('A2'))
      for (const j of this.sample((k) => !!this.flags[k] && !this.mines[k], 1)) this.mark(j, 0)
    if (h('final')) {
      const safe = new Set<number>()
      for (let j = 0; j < this.total; j++)
        if (this.open[j] && adj[j].filter((k) => this.flags[k] === 2).length === this.numbers[j])
          for (const k of adj[j]) if (!this.open[k]) safe.add(k)
      this.reveal([...safe])
    }
  }
  private cave(h: (n: Node) => boolean) {
    for (let k = 0; k < (h('B1') ? 3 : h('B') ? 2 : 1); k++) {
      const start = this.changed.length
      if (!this.randomDig(1, (j) => !this.numbers[j]).length) {
        this.randomDig(h('B2') ? 12 : 6)
        continue
      }
      const count = (h('A2') ? 4 : 0) + (h('final') ? (this.rare('cave') ? 48 : 12) : 0)
      if (count) this.border(this.changed.slice(start), count)
    }
  }

  targetArea(id: Active, i: number) {
    if (id === 'strike')
      return this.square(
        i,
        this.extraStrikes ? 1 : this.has(id, 'B1') ? 3 : this.has(id, 'B') ? 2 : 1,
      )
    if (id === 'compass') return this.square(i, 1)
    if (id === 'radar') {
      const r = this.has(id, 'B1') ? 4 : this.has(id, 'B') ? 3 : 2
      if (!this.rare(id)) return this.square(i, r)
      const step = r * 2 + 1
      const cx = clamp(i % this.size, r, this.size - step - r - 1),
        cy = clamp(Math.floor(i / this.size), r, this.size - step - r - 1)
      return [0, step, this.size * step, this.size * step + step].flatMap((d) =>
        this.square(this.index(cx, cy) + d, r),
      )
    }
    const sx = this.last % this.size,
      sy = Math.floor(this.last / this.size)
    const dx = (i % this.size) - sx,
      dy = Math.floor(i / this.size) - sy
    if (!dx && !dy) return []
    const angle = (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4

    const distance = this.has(id, 'B1') ? 24 : this.has(id, 'B') ? 14 : 8
    const spread = this.has(id, 'B2') ? 1 : 0
    const cells = new Set<number>()
    const angles = this.rare(id) ? [0, 1, 2, 3] : this.has(id, 'A2') ? [0, 2] : [0]
    for (const turn of angles) {
      const vx = Math.round(Math.cos(angle + (turn * Math.PI) / 2)),
        vy = Math.round(Math.sin(angle + (turn * Math.PI) / 2))
      let end = -1
      for (let d = 1; d <= distance; d++) {
        const x = sx + vx * d,
          y = sy + vy * d
        if (this.index(x, y) < 0) break
        end = this.index(x, y)
        for (let t = -spread; t <= spread; t++) {
          const cell = this.index(x - vy * t, y + vx * t)
          if (cell >= 0) cells.add(cell)
        }
      }
      if (end >= 0 && this.has(id, 'final')) for (const cell of this.square(end, 1)) cells.add(cell)
    }
    return [...cells]
  }
  use(id: Active, i: number) {
    const b = this.power(id)
    if (!b || !this.ready(id) || this.blocked || i < 0 || i >= this.total) return
    const area = this.targetArea(id, i)
    if (!area.length) return
    this.start()
    const extra = id === 'strike' && this.extraStrikes > 0
    const done = this.capture('activate', id === 'drone' ? this.last : i, id)
    if (extra) this.extraStrikes--
    else b.charges--
    if (id === 'radar' || (id === 'drone' && this.has(id, 'final')))
      this.confirm(area, this.has(id, 'final') ? Infinity : this.has(id, 'B2') ? 5 : 2)
    if (id === 'compass') this.point(i)
    if (id === 'strike') {
      if (!extra && this.has(id, 'B2')) this.confirm(area, 3)
      if (!extra && this.has(id, 'final')) this.extraStrikes = b.transcendent ? 4 : 1
    }
    if (id === 'drone' || id === 'strike') this.reveal(area)
    done(true)
    if (!extra && this.cursed('heat')) {
      this.heatTurns = 5
      this.heatSource = id
      this.capture('curse', i, 'heat')(true)
    }
    if (!extra && this.cursed('surge') && this.rand() < 0.25) {
      const affected = this.powers.filter((p) => p.id !== id && this.manual(p.id) && p.ticks > 0)
      if (affected.length) {
        for (const p of affected) p.ticks = Math.floor(p.ticks / 2)
        this.capture('curse', i, 'surge')(true)
      }
    }
    this.message = trees[id].base[0] + ' 사용 완료'
    this.finish()
  }
  private mineDestination(i: number) {
    return this.free(i) && !this.rocks[i] && !this.safe[i] && !this.sealed[i]
  }
  private moveMines() {
    const dest = this.sample((j) => this.mineDestination(j), 5)
    const from = this.sample((j) => !!this.mines[j] && !this.flags[j], dest.length)
    from.forEach((j, k) => {
      this.mines[j] = 0
      this.mines[dest[k]] = 1
    })
    if (from.length) {
      this.recount()
      this.message = '지뢰 ' + from.length + '개 이동'
    }
  }
  private breedLimit() {
    const limit = Math.floor((this.total - this.revealed) * 0.4) - this.mineCount
    if (limit <= 0) return 0
    return Math.min(
      limit,
      this.remaining - 1,
      this.find((i) => !!this.mines[i] && !this.flags[i]).length,
      this.find((j) => this.mineDestination(j)).length,
    )
  }
  private downgradeTargets() {
    return this.powers.filter((b) => b.path.length && !b.finalLocked)
  }
  private downgrade(b: Build) {
    const removed = b.path.pop()
    b.finalLocked = true
    b.transcendent = false
    b.charges = Math.min(b.charges, this.capacity(b.id))
    if (b.id === 'glove' && removed === 'final') b.ticks = 0
    if (b.id === 'strike') this.extraStrikes = 0
    if (b.id === 'glove' && removed === 'B2') this.gloveShield = 0
    if (b.id === 'life') {
      if (removed === 'B') this.lifeShield = 0
      if (removed === 'B1') this.lifeShield = Math.max(0, this.lifeShield - 15)
    }
    this.message = trees[b.id].base[0] + ' 한 단계 하락 · 최종 강화 불가'
  }
  private penalize(id: Curse, target?: Power) {
    this.penalties.push(id)
    switch (id) {
      case 'deadline':
        this.digTimeMs = digLimitMs
        break
      case 'downgrade': {
        const candidates = this.downgradeTargets()
        const build = candidates.find((b) => b.id === target) ?? this.take(candidates, 1)[0]
        if (build) this.downgrade(build)
        break
      }
      case 'ring':
      case 'cross':
      case 'wide':
      case 'knight':
        if (this.pattern !== 'standard')
          this.penalties = this.penalties.filter((c) => c !== this.pattern)
        this.pattern = id
        this.recount()
        break
      case 'breed': {
        const targets = this.sample((j) => this.mineDestination(j), this.breedLimit())
        for (const j of targets) this.mines[j] = 1
        this.mineCount += targets.length
        this.recount()
        break
      }
      case 'seal': {
        const safe = this.find((j) => !this.mines[j] && !this.open[j] && !this.safe[j])
        for (const j of this.take(safe, Math.ceil(safe.length * 0.1))) this.sealed[j] = 1
        break
      }
      case 'rock': {
        const safe = this.find((j) => !this.mines[j] && !this.open[j] && !this.safe[j])
        for (const j of this.take(safe, Math.ceil(safe.length * 0.12))) this.rocks[j] = 1
        break
      }
      case 'unknown':
        for (const j of this.sample(() => true, Math.round(this.total * 0.15))) {
          this.hidden[j] = 1
          if (this.open[j]) this.changed.push(j)
        }
        break
    }
  }
  private suitable(id: Curse) {
    if (this.cursed(id)) return false
    if (patterns.some((p) => p === id)) return this.pattern === 'standard'
    switch (id) {
      case 'downgrade':
        return this.downgradeTargets().length > 0
      case 'breed':
        return this.breedLimit() > 0
      case 'unknown':
        return !this.cursed('veil')
      case 'veil':
        return !this.cursed('unknown')
      case 'heavy':
        return this.powers.some(
          (p) =>
            ['chain', 'glove', 'luck'].includes(p.id) || (p.id === 'water' && p.path.includes('B')),
        )
      case 'drain':
        return this.powers.some((p) => this.interval(p.id) > 0)
      case 'heat':
      case 'surge':
        return this.powers.filter((p) => this.manual(p.id)).length >= 2
      case 'jam':
        return this.powers.some((p) => p.id !== 'life')
      case 'weak':
        return this.powers.some((p) => !['radar', 'capacitor'].includes(p.id))
      default:
        return true
    }
  }
  private offer() {
    if (this.curseTurn) {
      const candidates = keys(curses).filter((id) => this.suitable(id))
      const draw = this.take(candidates, 3)
      if (draw.length < 3)
        draw.push(
          ...this.take(
            patterns.filter((p) => !this.cursed(p) && !draw.includes(p)),
            3 - draw.length,
          ),
        )
      // Roll the target once so the card, reload and actual penalty always agree.
      this.hand = draw.map((id) =>
        id === 'downgrade'
          ? { kind: 'curse', id, target: this.take(this.downgradeTargets(), 1)[0].id }
          : { kind: 'curse', id },
      )
      return
    }
    const upgrades: Card[] = this.powers.flatMap((b) =>
      next(b.path, b.finalLocked).map((node) => ({ kind: 'power' as const, id: b.id, node })),
    )
    const fresh: Card[] =
      this.powers.length >= slots
        ? []
        : keys(trees)
            .filter(
              (id) =>
                !this.power(id) &&
                (id !== 'capacitor' || this.powers.some((b) => this.interval(b.id) > 0)),
            )
            .map((id) => ({ kind: 'power', id, node: 'base' }))
    const pick = [...this.take(upgrades, 1), ...this.take(fresh, 1)]
    pick.push(...this.take([...fresh.slice(1), ...upgrades.slice(1)], 3 - pick.length))
    if (pick.length < 3) {
      const all = keys(supplies)
      const useful = all.filter((id) => {
        if (id === 'battery')
          return this.powers.some(
            (b) =>
              this.interval(b.id) > 0 && (!this.capacity(b.id) || b.charges < this.capacity(b.id)),
          )
        if (id === 'mark') return this.mines.some((m, j) => !!m && !this.flags[j])
        if (id === 'safe')
          return this.open.some((_, j) => this.free(j) && !this.rocks[j] && !this.safe[j])
        if (id === 'dig') return this.open.some((_, j) => this.available(j))
        return true
      })
      const selected = this.take(useful, 3 - pick.length)
      selected.push(
        ...this.take(
          all.filter((id) => !selected.includes(id)),
          3 - pick.length - selected.length,
        ),
      )
      for (const id of selected) pick.push({ kind: 'supply', id })
    }
    this.hand = this.take(pick, 3).map((c) => rollFinal(c, () => this.rand()))
  }
  choose(card: Card) {
    if (!this.hand.includes(card) || this.status !== 'playing') return
    if (card.kind === 'power' && card.node === 'final' && this.power(card.id)?.finalLocked) return
    this.start()
    this.hand = []
    this.claimed++
    this.message = describe(card)[0] + ' 적용'
    const { id } = card
    const done = this.capture(
      card.kind === 'curse'
        ? 'curse'
        : card.kind === 'power' && card.transcendent
          ? 'transcend'
          : card.kind === 'supply'
            ? 'activate'
            : 'upgrade',
      this.last,
      card.id,
    )
    if (card.kind === 'curse') this.penalize(card.id, card.target)
    if (card.kind === 'supply') {
      if (id === 'safe') this.markSafe(this.last, 5)
      if (id === 'battery') {
        done(true)
        this.recharge(true)
        this.finish()
        return
      }
      if (id === 'mark') this.revealMines(3)
      if (id === 'dig')
        this.reveal(
          this.sample((j) => this.available(j), Math.ceil(0.003 * this.total)),
          false,
          true,
        )
      if (id === 'guard') this.guards++
    }
    if (card.kind === 'power') {
      if (card.node === 'base')
        this.powers.push({ id: card.id, path: [], ticks: 0, charges: 0, transcendent: false })
      else {
        const b = this.power(card.id)!
        const prior = this.revivalBonus()
        b.path.push(card.node)
        if (card.node === 'final') b.transcendent = !!card.transcendent
        if (id === 'capacitor' && card.node === 'A2') this.recharge()
        if (id === 'glove' && card.node === 'final') b.charges = 1
        if (id === 'life' && this.deathRemaining >= 0) {
          this.randomDig(this.revivalBonus() - prior)
          if (card.node === 'B') this.lifeShield += 10
          if (card.node === 'B1') this.lifeShield += 15
          if (card.node === 'A2') this.revealMines(15)
        }
      }
    }
    done(true)
    this.finish()
  }
}
