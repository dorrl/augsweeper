import {
  curses,
  levels,
  trees,
  supplies,
  keys,
  next,
  describe,
  type Node,
  type Card,
  type Build,
  type Power,
  type Curse,
} from './catalog'
import { neighbors, clamp, earned, hash, type Pattern } from './board'

export const patterns = ['knight', 'wide', 'cross'] as const
type Predicate = (i: number) => boolean
type Result = 'playing' | 'lost' | 'won'
export type Active = 'radar' | 'drone'

export class Game {
  readonly size: number
  readonly total: number
  mines: Uint8Array
  numbers: Uint8Array
  open: Uint8Array
  flags: Uint8Array // 1 player, 2 confirmed
  rocks: Uint8Array // 1 untouched, 2 cracked
  hidden: Uint8Array
  pattern: Pattern = 'standard'
  mineCount: number
  revealed = 0
  claimed = 0
  digs = 0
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
  private mark(i: number, value: number) {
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
  private reveal(cells: number[]) {
    const adj = this.adj,
      queue: number[] = [],
      direct: number[] = []
    const add = (i: number) => {
      if (!this.free(i) || this.rocks[i]) return false
      this.open[i] = 1
      this.revealed++
      this.changed.push(i)
      if (!this.numbers[i]) queue.push(i)
      return true
    }
    for (const i of cells) if (add(i)) direct.push(i)
    for (let k = 0; k < queue.length; k++) for (const i of adj[queue[k]]) add(i)
    return direct
  }
  private randomDig(n: number, test: Predicate = () => true) {
    return this.reveal(this.sample((i) => this.free(i) && !this.rocks[i] && test(i), n))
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
    const valid = (j: number) => this.free(j) && !this.rocks[j]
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
  private start() {
    this.message = ''
    this.changed = []
    this.shifted = []
    this.revision++
  }
  private finish() {
    if (this.status === 'playing' && !this.remaining) this.status = 'won'
    if (this.status === 'playing' && this.pending) this.offer()
  }
  flag(i: number) {
    if (this.blocked || i < 0 || i >= this.total || this.open[i] || this.flags[i] === 2) return
    this.start()
    this.mark(i, this.flags[i] ? 0 : 1)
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
    let effect = ''
    if (this.lifeShield) {
      effect = '생존 본능'
      if (this.has('life', 'B2')) this.nearby(i, 5)
    } else if (this.gloveShield) effect = '잔류 보호'
    else if (this.guards) {
      this.guards--
      effect = '위험 감지기'
    } else {
      const b = this.power('glove')
      if (b) {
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
      if (!effect && this.has('life') && this.deathRemaining < 0) {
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
      this.message = effect + ' · 지뢰 방어 성공'
    } else {
      this.status = 'lost'
      this.hit = i
    }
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
    if (this.first < 0) this.generate(i)
    const local = neighbors(this.size, 'standard')[i]
    const cover = (local.filter((j) => !this.open[j]).length / local.length) * 8
    const past = this.has('pioneer', 'B2')
      ? this.nearest(i, 1, (j) => !!this.open[j])[0]
      : undefined
    const protectedLife = this.lifeShield > 0,
      protectedGlove = this.gloveShield > 0
    let success = -1
    for (const j of targets) {
      if (this.open[j] || this.flags[j]) continue
      if (this.mines[j]) {
        this.defend(j)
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
      this.reveal([j])
    }
    // A protected click costs one turn, even on a mine. New shields start next turn.
    if (protectedLife) this.lifeShield--
    if (protectedGlove) this.gloveShield--
    if (success !== -1 && this.status === 'playing') {
      this.last = i
      this.digs++
      this.trigger(i, this.numbers[success], chord ? -1 : cover, past)
      if (this.cursed('shift') && ++this.moves >= 50) {
        this.moves = 0
        this.moveMines()
      }
    }
    this.finish()
  }
  interval(id: Power) {
    const ticks: Partial<Record<Power, number[]>> = {
      radar: [30, 22, 15],
      drone: [20, 15, 10],
      survey: [8, 6, 4],
      cave: [40, 30, 20],
    }
    const base =
      id === 'glove' && this.has(id, 'final')
        ? 100
        : (ticks[id]?.[this.has(id, 'A1') ? 2 : this.has(id, 'A') ? 1 : 0] ?? 0)
    return Math.ceil(base * (this.cursed('drain') ? 1.5 : 1))
  }
  private trigger(i: number, num: number, cover: number, past?: number) {
    for (const b of this.powers) {
      const id = b.id,
        h = (n: Node) => b.path.includes(n)
      const period = this.interval(id)
      if (period) {
        if (++b.ticks < period) continue
        b.ticks = 0
        if (id === 'survey') this.survey(h)
        else if (id === 'cave') this.cave(h)
        else b.charges = Math.min(b.charges + 1, id === 'radar' && h('A2') ? 3 : 1)
        continue
      }
      switch (id) {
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
                more.push(...this.nearby(more[k], 3))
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
          let n = (h('B1') ? 30 : h('B') ? 20 : 12) * (h('final') && this.chance(0.2) ? 3 : 1)
          if (h('B2')) n -= this.randomDig(2, (j) => !this.numbers[j]).length
          this.randomDig(n)
          break
        }
        case 'pioneer':
          if (cover >= (h('A1') ? 6 : h('A') ? 7 : 8)) {
            this.nearby(i, h('B1') ? 15 : h('B') ? 9 : 5)
            if (h('A2')) this.confirm(this.nearest(i, 1, (j) => !!this.mines[j] && !this.flags[j]))
            if (h('B2')) this.nearby(i, 6, past)
            if (h('final')) this.reveal(this.square(i, 2))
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
            if (++this.echoes % 5 === 0 && h('final')) this.reveal(this.square(i, 2))
          } else this.streak = 0
          this.recent = [num, ...this.recent.slice(0, 1)]
      }
    }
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
      const count = (h('A2') ? 4 : 0) + (h('final') ? 12 : 0)
      if (count) {
        const border = new Set<number>()
        for (const c of this.changed.slice(start))
          for (const j of this.adj[c]) if (this.free(j) && !this.rocks[j]) border.add(j)
        this.reveal(this.take([...border], count))
      }
    }
  }

  targetArea(id: Active, i: number) {
    if (id === 'radar') return this.square(i, this.has(id, 'B1') ? 4 : this.has(id, 'B') ? 3 : 2)
    const sx = this.last % this.size,
      sy = Math.floor(this.last / this.size)
    const dx = (i % this.size) - sx,
      dy = Math.floor(i / this.size) - sy
    if (!dx && !dy) return []
    const angle = (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4
    const vx = Math.round(Math.cos(angle)),
      vy = Math.round(Math.sin(angle))
    const distance = this.has(id, 'B1') ? 24 : this.has(id, 'B') ? 14 : 8
    const spread = this.has(id, 'B2') ? 1 : 0
    const cells = new Set<number>()
    for (const sign of this.has(id, 'A2') ? [1, -1] : [1]) {
      let end = -1
      for (let d = 1; d <= distance; d++) {
        const x = sx + vx * d * sign,
          y = sy + vy * d * sign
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
    if (!b?.charges || this.blocked || i < 0 || i >= this.total) return
    const area = this.targetArea(id, i)
    if (!area.length) return
    this.start()
    b.charges--
    if (id === 'radar' || this.has(id, 'final'))
      this.confirm(area, this.has(id, 'final') ? Infinity : this.has(id, 'B2') ? 5 : 2)
    if (id === 'drone') this.reveal(area)
    this.message = trees[id].base[0] + ' 사용 완료'
    this.finish()
  }
  private moveMines() {
    const dest = this.sample((j) => this.free(j) && !this.rocks[j], 5)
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
      this.find((j) => this.free(j) && !this.rocks[j]).length,
    )
  }
  private penalize(id: Curse) {
    this.penalties.push(id)
    switch (id) {
      case 'cross':
      case 'wide':
      case 'knight':
        if (this.pattern !== 'standard')
          this.penalties = this.penalties.filter((c) => c !== this.pattern)
        this.pattern = id
        this.recount()
        break
      case 'breed': {
        const targets = this.sample((j) => this.free(j) && !this.rocks[j], this.breedLimit())
        for (const j of targets) this.mines[j] = 1
        this.mineCount += targets.length
        this.recount()
        break
      }
      case 'rock': {
        const safe = this.find((j) => !this.mines[j] && !this.open[j])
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
  private offer() {
    if (this.curseTurn) {
      const eligible = keys(curses).filter(
        (id) =>
          !this.cursed(id) &&
          (this.pattern === 'standard' || !patterns.some((p) => id === p)) &&
          (id !== 'breed' || this.breedLimit() > 0),
      )
      // Prefer relevant curses. Passive modifiers can still affect later upgrades.
      const useful = eligible.filter((id) =>
        id === 'heavy'
          ? this.powers.some((p) => ['chain', 'glove', 'luck'].includes(p.id))
          : id === 'drain'
            ? this.powers.some((p) => this.interval(p.id) > 0)
            : true,
      )
      const draw = this.take(useful, 3)
      if (draw.length < 3 && this.cursed('breed') && this.breedLimit() > 0) draw.push('breed')
      draw.push(
        ...this.take(
          eligible.filter((id) => !draw.includes(id)),
          3 - draw.length,
        ),
      )
      // If breeding is impossible late in a run, offer a replacement pattern, never a stacked scan.
      if (draw.length < 3)
        draw.push(
          ...this.take(
            patterns.filter((p) => !this.cursed(p) && !draw.includes(p)),
            3 - draw.length,
          ),
        )
      this.hand = draw.map((id) => ({ kind: 'curse', id }))
      return
    }
    const upgrades: Card[] = this.powers.flatMap((b) =>
      next(b.path).map((node) => ({ kind: 'power' as const, id: b.id, node })),
    )
    const pool: Card[] =
      this.powers.length === 3
        ? []
        : keys(trees)
            .filter((id) => !this.power(id))
            .map((id) => ({ kind: 'power', id, node: 'base' }))
    const pick = this.take(upgrades, 1)
    pool.push(...upgrades.slice(1))
    pick.push(...this.take(pool, 3 - pick.length))
    if (pick.length < 3)
      for (const id of this.take(keys(supplies), 3 - pick.length)) pick.push({ kind: 'supply', id })
    this.hand = this.take(pick, 3)
  }
  choose(card: Card) {
    if (!this.hand.includes(card) || this.status !== 'playing') return
    this.start()
    this.hand = []
    this.claimed++
    this.message = describe(card)[0] + ' 적용'
    const { id } = card
    if (card.kind === 'curse') this.penalize(card.id)
    if (card.kind === 'supply') {
      if (id === 'mark') this.revealMines(3)
      if (id === 'dig') this.randomDig(Math.ceil(0.003 * this.total))
      if (id === 'guard') this.guards++
    }
    if (card.kind === 'power') {
      if (card.node === 'base') this.powers.push({ id: card.id, path: [], ticks: 0, charges: 0 })
      else {
        const b = this.power(card.id)!
        const prior = this.revivalBonus()
        b.path.push(card.node)
        if (id === 'glove' && card.node === 'final') b.charges = 1
        if (id === 'life' && this.deathRemaining >= 0) {
          this.randomDig(this.revivalBonus() - prior)
          if (card.node === 'B') this.lifeShield += 10
          if (card.node === 'B1') this.lifeShield += 15
          if (card.node === 'A2') this.revealMines(15)
        }
      }
    }
    this.finish()
  }
}
