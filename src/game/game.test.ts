import { describe, it, expect } from 'vitest'
import { Game, flagReviewLimit } from './game'
import { earned, neighbors, threshold } from './board'
import { type Card, type Power, type Node, trees, keys, next } from './catalog'

function give(g: Game, c: Card) {
  g.hand = [c]
  g.choose(c)
}
function build(g: Game, id: Power, ...path: Node[]) {
  for (const node of ['base' as const, ...path]) give(g, { kind: 'power', id, node })
}
function started() {
  const game = new Game(2, '0')
  game.dig(5050)
  expect(game.revealed).toBe(19)
  return game
}
describe('first dig and reveals', () => {
  for (const level of [0, 1, 2])
    it('protects 3×3 at edges and corners, level ' + level, () => {
      const { size: n } = new Game(level, 'sample')
      for (const x of [0, Math.floor(n / 2), n - 1])
        for (const y of [0, Math.floor(n / 2), n - 1]) {
          const g = new Game(level, 'corner')
          const i = g.index(x, y)
          expect(g.mines.some(Boolean)).toBe(false)
          g.dig(i)
          const cx = x === 0 ? 1 : x === n - 1 ? n - 2 : x
          const cy = y === 0 ? 1 : y === n - 1 ? n - 2 : y
          expect(g.square(g.index(cx, cy), 1).every((j) => !g.mines[j])).toBe(true)
          expect(g.numbers[i]).toBe(0)
          expect(g.revealed).toBe(g.open.reduce((a, b) => a + b))
          expect(g.mineCount).toBe(g.mines.reduce((a, b) => a + b))
        }
    })
  it('counts 0 and positive cells in one action and ignores flags', () => {
    const g = started()
    expect(g.digs).toBe(1)
    const i = g.numbers.findIndex((n, i) => n > 0 && !g.open[i] && !g.mines[i])
    g.flag(i)
    g.dig(i)
    expect(g.revealed).toBe(19)
    g.flag(i)
    g.dig(i)
    expect(g.revealed).toBe(20)
    expect(g.digs).toBe(2)
    expect(g.hand).toHaveLength(3)
    g.dig(i + 10)
    expect(g.digs).toBe(2)
  })
  it('opens a chord once and checks actual mine positions', () => {
    for (const wrong of [false, true]) {
      const g = started()
      const i = g.adj.findIndex(
        (near, i) => g.open[i] && g.numbers[i] === 1 && near.some((j) => !g.open[j] && !g.mines[j]),
      )
      expect(i).toBeGreaterThan(-1)
      g.dig(i)
      expect(g.revealed).toBe(19)
      g.flag(g.adj[i].find((j) => !g.open[j] && !!g.mines[j] !== wrong)!)
      g.dig(i)
      expect(g.status).toBe(wrong ? 'lost' : 'playing')
      if (!wrong) expect(g.digs).toBe(2)
    }
  })
  it('stops at victory, even with a pending reward', () => {
    const g = started()
    for (let i = 0; i < g.total; i++) if (!g.mines[i]) g.open[i] = 1
    const target = g.open.indexOf(1)
    g.open[target] = 0
    g.revealed = g.total - g.mineCount - 1
    g.dig(target)
    expect(g.status).toBe('won')
    expect(g.hand).toHaveLength(0)
  })
})

describe('endgame flag review', () => {
  function endgame(left: number) {
    const g = started()
    const cells = Array.from(g.open.keys())
      .filter((i) => !g.mines[i] && !g.open[i] && g.numbers[i] > 0)
      .slice(0, left)
    for (let i = 0; i < g.total; i++) {
      if (g.mines[i]) g.flag(i)
      else if (!cells.includes(i)) g.open[i] = 1
    }
    g.revealed = g.total - g.mineCount - left
    g.claimed = earned(g.revealed, g.total)
    return { g, cells }
  }
  it('corrects one manual flag at a time without digging, rolling or consuming a charge', () => {
    const { g, cells } = endgame(3)
    const mine = g.mines.indexOf(1)
    g.flags[mine] = 2
    for (const i of cells) g.flag(i)
    for (const i of cells) {
      const { digs, revealed, rng, flagCount, claimed } = g
      expect(g.canReviewFlag).toBe(true)
      g.reviewFlag()
      expect(g.reviewedFlag).toBe(i)
      expect(g.changed).toEqual([i])
      expect(g.flags[i]).toBe(0)
      expect(g.flags[mine]).toBe(2)
      expect(g.canReviewFlag).toBe(false)
      const revision = g.revision
      g.flag(i)
      g.reviewFlag()
      expect(g).toMatchObject({
        revision,
        digs,
        revealed,
        rng,
        claimed,
        flagCount: flagCount - 1,
        status: 'playing',
      })
      g.dig(i)
      expect(g.reviewedFlag).toBe(-1)
    }
    expect(g.flagCount).toBe(g.mineCount)
    expect(g.status).toBe('won')
  })
  it('requires an excess and the final ten safe cells, with no pending choice', () => {
    const { g, cells } = endgame(flagReviewLimit + 1)
    g.flag(cells[0])
    g.reviewFlag()
    expect(g.flags[cells[0]]).toBe(1)
    g.dig(cells[1])
    expect(g.remaining).toBe(flagReviewLimit)
    g.hand = [{ kind: 'supply', id: 'guard' }]
    expect(g.canReviewFlag).toBe(false)
    g.choose(g.hand[0])
    expect(g.canReviewFlag).toBe(true)
    g.flag(g.mines.indexOf(1))
    expect(g.canReviewFlag).toBe(false)
    const rev = g.revision
    g.reviewFlag()
    expect(g.revision).toBe(rev)
  })
  it('preserves the two digs required to clear a rock under a mistaken flag', () => {
    const {
      g,
      cells: [i],
    } = endgame(1)
    g.rocks[i] = 1
    g.flag(i)
    g.reviewFlag()
    g.dig(i)
    expect(g.reviewedFlag).toBe(i)
    expect(g.status).toBe('playing')
    g.dig(i)
    expect(g.status).toBe('won')
  })
})

describe('rewards', () => {
  it('carries any overshoot through the fifth award with integer thresholds', () => {
    expect([19, 20, 42, 60, 80, 99, 100, 120, 174, 175].map((n) => earned(n, 2500))).toEqual([
      0, 1, 2, 3, 4, 4, 5, 5, 5, 6,
    ])
    expect([6, 7, 8, 9, 10].map((n) => threshold(n, 5625))).toEqual([269, 438, 607, 775, 944])
    for (const total of [2500, 5625, 10000])
      for (let i = 1; i <= 33; i++) {
        const n = threshold(i, total)
        expect(earned(n, total)).toBe(i)
        expect(earned(n - 1, total)).toBe(i - 1)
      }
  })
  it('offers 3 distinct cards even under multiple queued level-ups', () => {
    const g = new Game(2, '4')
    g.dig(5050)
    expect(g.pending).toBe(5)
    const original = g.hand[0]
    for (let k = 1; k <= 5; k++) {
      expect(g.hand).toHaveLength(3)
      expect(new Set(g.hand.map((c) => JSON.stringify(c))).size).toBe(3)
      expect(g.hand.every((c) => (c.kind === 'curse') === (k === 5))).toBe(true)
      if (k === 2) expect(g.hand.some((c) => c.kind === 'power' && c.node !== 'base')).toBe(true)
      g.choose(g.hand[0])
      expect(g.claimed).toBe(k)
    }
    g.choose(original)
    expect(g.claimed).toBe(5)
    expect(g.hand.length).toBe(0)
  })
  it('supports both branches of one power in the same hand', () => {
    let found = false
    for (let n = 0; n < 80; n++) {
      const g = new Game(0, 'hand' + n)
      g.dig(1275)
      if (g.pending < 2) continue
      g.choose(g.hand[0])
      const forks = g.hand.filter((c) => c.kind === 'power' && c.node !== 'base')
      if (forks.length !== 2) continue
      found = true
      g.choose(forks[0])
      expect(g.powers[0].path).toHaveLength(1)
      expect(next(g.powers[0].path)).toEqual(
        g.powers[0].path[0] === 'A' ? ['A1', 'A2'] : ['B1', 'B2'],
      )
      break
    }
    expect(found).toBe(true)
  })
  it('offers only supplies at max build', () => {
    const g = started()
    for (const id of ['life', 'echo', 'luck', 'radar', 'drone', 'glove'] as const)
      build(g, id, 'A', 'A1', 'final')
    g.claimed = 25
    g.revealed = threshold(26, g.total) - 1
    g.dig(g.numbers.findIndex((n, i) => n > 0 && !g.mines[i] && !g.open[i]))
    expect(g.hand.map((c) => c.kind)).toEqual(['supply', 'supply', 'supply'])
  })
  it('survives a structured clone mid-choice with deterministic RNG', () => {
    const g = new Game(2, '4')
    g.dig(5050)
    const twin = Object.assign(new Game(2, '4'), structuredClone(g))
    while (g.hand.length) {
      expect(g.hand).toEqual(twin.hand)
      g.choose(g.hand[1])
      twin.choose(twin.hand[1])
    }
    expect(twin.rng).toBe(g.rng)
    expect(twin.powers).toEqual(g.powers)
    expect(twin.penalties).toEqual(g.penalties)
  })
})
describe('power resolution', () => {
  for (const id of keys(trees))
    it('applies all four paths for ' + id, () => {
      for (const first of next([]))
        for (const second of next([first])) {
          const g = started()
          build(g, id, first, second, 'final')
          expect(g.power(id)?.path).toEqual([first, second, 'final'])
          expect(next(g.power(id)!.path)).toEqual([])
        }
    })
  it('revives once, uses the final 50% bonus once, then loses', () => {
    const g = started()
    build(g, 'life', 'A', 'A1', 'final')
    const before = g.remaining
    g.dig(g.mines.indexOf(1))
    expect(g.status).toBe('playing')
    expect(g.remaining).toBeLessThanOrEqual(Math.ceil(before / 2))
    expect(g.flags[g.mines.indexOf(1)]).toBe(2)
    g.hand = []
    g.dig(g.mines.indexOf(1, g.mines.indexOf(1) + 1))
    expect(g.status).toBe('lost')
  })
  it('charges the radar only on direct digs and identifies real mines', () => {
    const g = started()
    build(g, 'radar', 'A', 'A1', 'final')
    g.power('radar')!.ticks = 14
    g.dig(g.numbers.findIndex((n, i) => n > 0 && !g.mines[i] && !g.open[i]))
    expect(g.power('radar')!.charges).toBe(1)
    const i = g.mines.indexOf(1)
    g.use('radar', i)
    expect(g.power('radar')!.charges).toBe(0)
    for (const j of g.square(i, 2)) expect(g.flags[j] === 2).toBe(!!g.mines[j])
  })
  it('resolves a burst after zero expansion without counting extra actions', () => {
    const g = started()
    build(g, 'chain', 'B', 'B1', 'final')
    g.rng = 1
    const target = g.numbers.findIndex((n, i) => n === 0 && !g.open[i] && !g.mines[i])
    const plain = Object.assign(new Game(2, '0'), structuredClone(g))
    plain.powers = []
    g.dig(target)
    plain.dig(target)
    expect(g.digs).toBe(2)
    expect(g.revealed).toBeGreaterThanOrEqual(plain.revealed + 7)
    expect(g.changed.slice(0, plain.changed.length)).toEqual(plain.changed)
    expect(new Set(g.changed).size).toBe(g.changed.length)
  })
  it('cracks rock without granting progress until the second dig', () => {
    const g = started()
    give(g, { kind: 'curse', id: 'rock' })
    const i = g.rocks.indexOf(1)
    g.dig(i)
    expect(g.rocks[i]).toBe(2)
    expect(g.revealed).toBe(19)
    g.dig(i)
    expect(g.open[i]).toBe(1)
    expect(g.revealed).toBeGreaterThan(19)
  })
  for (const [pattern, count] of [
    ['standard', 8],
    ['knight', 8],
    ['cross', 8],
    ['wide', 24],
  ] as const)
    it('counts the ' + pattern + ' neighborhood', () => {
      const g = started()
      if (pattern !== 'standard') give(g, { kind: 'curse', id: pattern })
      expect(neighbors(g.size, pattern)[5050]).toHaveLength(count)
      expect(g.numbers.every((n, i) => n === g.adj[i].reduce((v, j) => v + g.mines[j], 0))).toBe(
        true,
      )
    })
  it('adds and moves mines without changing revealed or flagged tiles', () => {
    const g = started()
    const safe = g.mines.findIndex((n, i) => !n && !g.open[i])
    const mine = g.mines.indexOf(1)
    g.flag(safe)
    g.flag(mine)
    give(g, { kind: 'curse', id: 'breed' })
    expect(g.mineCount).toBe(3599)
    give(g, { kind: 'curse', id: 'shift' })
    g.moves = 49
    const before = g.mines.slice()
    g.dig(g.numbers.findIndex((n, i) => n > 0 && !g.mines[i] && !g.open[i] && !g.flags[i]))
    expect(g.mines.filter((n, i) => n !== before[i])).toHaveLength(10)
    expect(g.mines[mine]).toBe(1)
    expect(g.mines[safe]).toBe(0)
    expect(g.open.some((n, i) => n && g.mines[i])).toBe(false)
  })
})

describe('protection and map modifiers', () => {
  it('spends the finite protection on mines without giving free direct digs', () => {
    const g = started()
    build(g, 'life', 'B')
    for (let k = 0; k < 11; k++) {
      g.dig(g.mines.findIndex((m, i) => m === 1 && !g.flags[i]))
      expect(g.lifeShield).toBe(10 - k)
      expect(g.status).toBe('playing')
    }
    expect(g.digs).toBe(1)
    g.dig(g.mines.findIndex((m, i) => m === 1 && !g.flags[i]))
    expect(g.status).toBe('lost')
  })
  it('marks newly hidden numbers for repaint without counting them twice', () => {
    const g = started()
    give(g, { kind: 'curse', id: 'unknown' })
    const masked = g.open.reduce((n, v, i) => n + (v && !g.visible(i) ? 1 : 0), 0)
    expect(masked).toBeGreaterThan(0)
    expect(g.changed.filter((i) => !g.visible(i))).toHaveLength(masked)
    expect(g.revealed).toBe(19)
  })
  it('prevents proximity charges from a drone or free supply', () => {
    const g = started()
    build(g, 'drone', 'A', 'A2', 'final')
    const b = g.power('drone')!
    b.charges = 1
    expect(g.targetArea('drone', 5052)).toEqual(expect.arrayContaining([5042, 5058]))
    g.use('drone', 5052)
    expect(g.revealed).toBeGreaterThan(19)
    expect(b.charges).toBe(0)
    give(g, { kind: 'supply', id: 'dig' })
    expect(g.digs).toBe(1)
    expect(b.ticks).toBe(0)
  })
})
