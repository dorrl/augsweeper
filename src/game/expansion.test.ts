import { describe, it, expect } from 'vitest'
import { Game } from './game'
import {
  type Card,
  type Power,
  type Node,
  trees,
  slots,
  keys,
  next,
  curses,
  supplies,
  transcendent,
  describe as details,
} from './catalog'
import { neighbors } from './board'
import { rollFinal } from './effects'
import { restore, preferences } from '../ui/session'

// Keep the board dense with numbered cells so direct effects can be counted exactly.
function controlled() {
  const g = new Game(0, 'fixture')
  g.first = g.last = 1275
  g.numbers.fill(1)
  g.claimed = 30
  g.mineCount = 0
  return g
}
function pick(g: Game, card: Card) {
  g.hand = [card]
  g.choose(card)
}
function equip(g: Game, id: Power, path: Node[] = [], rare = false) {
  for (const node of ['base' as const, ...path])
    pick(g, { kind: 'power', id, node, transcendent: node === 'final' && rare })
  return g.power(id)!
}
const path: Node[] = ['A', 'A1', 'final']

describe('catalog and final rolls', () => {
  it('has 20 complete powers, 140 upgrades, 20 alternative finals, 20 curses and 5 supplies', () => {
    expect(slots).toBe(6)
    expect(keys(trees)).toHaveLength(20)
    expect(keys(trees).flatMap((id) => keys(trees[id]).filter((n) => n !== 'base'))).toHaveLength(
      140,
    )
    expect(keys(transcendent).sort()).toEqual(keys(trees).sort())
    expect(keys(curses)).toHaveLength(20)
    expect(keys(supplies)).toHaveLength(5)
  })
  for (const id of keys(trees)) {
    it('keeps all four paths to both final variants for ' + id, () => {
      const branches = next([]).flatMap((a) => next([a]).map((b) => [a, b]))
      expect(branches).toHaveLength(4)
      for (const branch of branches)
        for (const rare of [true, false]) {
          const g = controlled()
          const b = equip(g, id, branch)
          expect(next(b.path)).toEqual(['final'])
          const card: Card = { kind: 'power', id, node: 'final', transcendent: rare }
          expect(details(card)).toEqual(rare ? transcendent[id] : trees[id].final)
          pick(g, card)
          expect(b.transcendent).toBe(rare)
          expect(next(b.path)).toEqual([])
          expect(g.events.at(-1)).toMatchObject({
            sourceId: id,
            transcendent: rare,
            type: rare ? 'transcend' : 'upgrade',
          })
        }
    })
  }
  it('rolls only offered finals at the exact 5% boundary', () => {
    const card = { kind: 'power', id: 'chain', node: 'final' } as const
    expect(rollFinal(card, () => 0.05)).toMatchObject({ transcendent: false })
    expect(rollFinal(card, () => 0.049999)).toMatchObject({ transcendent: true })
    for (const other of [
      { ...card, node: 'B2' },
      { kind: 'curse', id: 'heat' },
      { kind: 'supply', id: 'battery' },
    ] as const) {
      expect(
        rollFinal(other, () => {
          throw Error('unexpected RNG draw')
        }),
      ).toBe(other)
    }
    let state = 573,
      rare = 0
    for (let n = 0; n < 100000; n++) {
      const c = rollFinal(
        card,
        () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32,
      )
      if (c.kind === 'power' && c.transcendent) rare++
    }
    expect(rare).toBeGreaterThan(4700)
    expect(rare).toBeLessThan(5300)
  })
  it('never offers a seventh power and supplements two remaining branches with a supply', () => {
    const g = controlled()
    for (const id of ['chain', 'strike', 'life', 'cave', 'luck'] as const) equip(g, id, path)
    equip(g, 'survey')
    g.claimed = 0
    for (let j = 0; j < 20; j++) g.dig(100 + j)
    expect(
      g.hand
        .filter((c) => c.kind === 'power')
        .map((c) => c.node)
        .sort(),
    ).toEqual(['A', 'B'])
    expect(g.hand.filter((c) => c.kind === 'supply')).toHaveLength(1)
  })
})

describe('activation events and balance', () => {
  it('attributes concurrent triggers once, after the initial dig', () => {
    const g = controlled()
    for (const id of ['radar', 'drone', 'strike', 'mirror', 'compass', 'rim'] as const) {
      const b = equip(g, id)
      b.ticks = Math.max(0, g.interval(id) - 1)
    }
    g.dig(0)
    expect(g.events[0]).toMatchObject({ type: 'dig', revealed: 1, targets: [0] })
    expect(g.events.slice(1).map((e) => e.sourceId)).toEqual(g.powers.map((b) => b.id))
    expect(g.events.reduce((n, e) => n + e.revealed, 0)).toBe(g.revealed)
    expect(g.events.filter((e) => e.type === 'charge')).toHaveLength(3)
    // Rim opens the two cells that Compass just marked.
    const marked = g.events.find((e) => e.sourceId === 'compass')!.targets
    expect(marked).toHaveLength(2)
    expect(marked.every((i) => g.open[i] && !g.safe[i])).toBe(true)
    g.flag(200)
    expect(g.events.map((e) => e.type)).toEqual(['flag'])
  })
  it('grants safe marks without exposing cells or allowing flags or mine placement under them', () => {
    const g = controlled()
    pick(g, { kind: 'supply', id: 'safe' })
    const marked = g.events[0].targets
    expect(marked).toHaveLength(5)
    expect(g.revealed).toBe(0)
    g.flag(marked[0])
    expect(g.flagCount).toBe(0)
    pick(g, { kind: 'curse', id: 'rock' })
    expect(marked.every((i) => !g.mines[i] && !g.rocks[i] && g.safe[i] === 1)).toBe(true)
    g.dig(marked[0])
    expect(g.safe[marked[0]]).toBe(0)
    expect(g.revealed).toBe(1)
  })
  it('recharges active powers and advances passive ones once per battery', () => {
    const g = controlled()
    const radar = equip(g, 'radar'),
      mirror = equip(g, 'mirror')
    for (const expected of [5, 0]) {
      pick(g, { kind: 'supply', id: 'battery' })
      expect(radar.charges).toBe(1)
      expect(mirror.ticks).toBe(expected)
    }
    expect(g.revealed).toBe(3)
    expect(g.events.map((e) => [e.sourceId, e.revealed])).toEqual([
      ['battery', 0],
      ['mirror', 3],
    ])
  })
  it('allows 4 extra strikes without consuming a second charge or rearming', () => {
    const g = controlled()
    const b = equip(g, 'strike', ['A', 'A2', 'final'], true)
    b.charges = 2
    for (const j of [0, 1, 2, 3, 4]) {
      g.use('strike', 1275 + 4 * j)
      expect(g.extraStrikes).toBe(4 - j)
      expect(b.charges).toBe(1)
    }
    expect(g.revealed).toBe(45)
  })
  it('protects manual flags during alchemy and recomputes numbers', () => {
    const g = new Game(2, '0')
    g.dig(5050)
    const i = g.mines.indexOf(1)
    g.flag(i)
    const b = equip(g, 'alchemy', path, true)
    b.ticks = g.interval('alchemy') - 1
    g.dig(g.numbers.findIndex((v, j) => v > 0 && !g.mines[j] && !g.open[j]))
    expect(g.mines[i]).toBe(1)
    expect(g.mineCount).toBe(1800 - 9)
    expect(g.numbers.every((v, j) => v === g.adj[j].reduce((n, k) => n + g.mines[k], 0))).toBe(true)
    expect(g.open.some((v, j) => v && !!g.mines[j])).toBe(false)
  })
  it('honors revivals already used and allows at most three in all', () => {
    const g = controlled()
    g.mines.fill(1, 0, 4)
    g.mineCount = 4
    equip(g, 'life', ['A', 'A1'])
    g.dig(0)
    expect(g.lives).toBe(0)
    pick(g, { kind: 'power', id: 'life', node: 'final', transcendent: true })
    expect(g.lives).toBe(2)
    expect(g.revealed).toBe(1248)
    g.dig(1)
    g.dig(2)
    expect(g.lives).toBe(0)
    expect(g.events[0]).toMatchObject({ type: 'revive', transcendent: true })
    g.dig(3)
    expect(g.status).toBe('lost')
  })
  it('scales the rare radar to four adjacent regions, including near boundaries', () => {
    const g = controlled()
    equip(g, 'radar', path, true)
    for (const j of [0, g.total - 1, 1275]) {
      const area = g.targetArea('radar', j)
      expect(new Set(area).size).toBe(100)
      expect(area).toContain(j)
    }
  })
  it('collects distinct numbers including zero and resets after activation', () => {
    const g = controlled()
    equip(g, 'archive', path, true)
    g.dig(200)
    g.dig(201)
    expect(g.archive).toEqual([1])
    g.numbers[1250] = 0
    g.dig(1250)
    expect(g.archive).toEqual([])
    expect(g.events.at(-1)).toMatchObject({ sourceId: 'archive', revealed: 72 })
  })
})

describe('new curses', () => {
  for (const [pattern, n] of [
    ['diagonal', 8],
    ['ring', 16],
    ['hex', 6],
  ] as const) {
    it('uses symmetric ' + pattern + ' adjacency even at edges', () => {
      const board = neighbors(50, pattern)
      expect(board[1275]).toHaveLength(n)
      expect(board.every((cells, i) => cells.every((j) => board[j].includes(i)))).toBe(true)
      const g = controlled()
      g.mines[0] = 1
      pick(g, { kind: 'curse', id: pattern })
      expect(g.adj).toBe(board)
      expect(g.numbers.every((v, i) => v === Number(board[i].includes(0)))).toBe(true)
    })
  }
  it('hides only new numbers until another dig or a wait action', () => {
    const g = controlled()
    pick(g, { kind: 'curse', id: 'veil' })
    g.dig(50)
    expect(g.visible(50)).toBe(false)
    g.dig(51)
    expect(g.visible(50)).toBe(true)
    expect(g.visible(51)).toBe(false)
    g.wait()
    expect(g.visible(51)).toBe(true)
    expect(g.digs).toBe(2)
    expect(g.revealed).toBe(2)
  })
  it('limits bonus reveals but still permits direct digging in sealed tiles', () => {
    const g = controlled()
    const strike = equip(g, 'strike')
    strike.charges = 1
    pick(g, { kind: 'curse', id: 'weak' })
    pick(g, { kind: 'curse', id: 'seal' })
    expect(g.sealed.filter(Boolean)).toHaveLength(250)
    g.sealed.fill(0)
    g.sealed[1275] = 1
    g.use('strike', 1275)
    expect(g.revealed).toBe(6)
    expect(g.open[1275]).toBe(0)
    g.dig(1275)
    expect(g.revealed).toBe(7)
  })
  it('interrupts a power for exactly five successful actions and grows rock after 40', () => {
    const g = controlled()
    const b = equip(g, 'drone')
    g.penalties = ['jam', 'sink']
    for (let j = 0; j < 30; j++) g.dig(j)
    expect(g.locked('drone')).toBe(5)
    expect(g.ready('drone')).toBe(false)
    for (let j = 30; j < 35; j++) g.dig(j)
    expect(b.ticks).toBe(10)
    expect(g.ready('drone')).toBe(true)
    for (let j = 35; j < 40; j++) g.dig(j)
    expect(g.rocks.filter(Boolean)).toHaveLength(8)
    expect(g.events.at(-1)).toMatchObject({ sourceId: 'sink', targets: [] })
  })
  it('overheats other active powers and surge halves their progress without burning charges', () => {
    const g = controlled()
    const strike = equip(g, 'strike'),
      radar = equip(g, 'radar')
    strike.charges = radar.charges = 1
    radar.ticks = 20
    g.penalties = ['surge', 'heat']
    g.rng = 1
    g.use('strike', 1275)
    expect(g.locked('strike')).toBe(0)
    expect(g.locked('radar')).toBe(5)
    expect(radar.ticks).toBe(10)
    expect(radar.charges).toBe(1)
    for (let j = 0; j < 5; j++) g.dig(j)
    expect(g.ready('radar')).toBe(true)
  })
})
describe('save upgrades', () => {
  const camera = { x: 20, y: 20, zoom: 32 }
  it('migrates old games without rolling existing cards or refilling spent lives', () => {
    const g = controlled()
    equip(g, 'life', ['A', 'A2'])
    g.deathRemaining = 200
    g.hand = [{ kind: 'power', id: 'life', node: 'final' }]
    const legacy = structuredClone(g)
    Reflect.deleteProperty(legacy, 'safe')
    Reflect.deleteProperty(legacy, 'sealed')
    Reflect.deleteProperty(legacy.powers[0], 'transcendent')
    const restored = restore({ game: legacy, version: 1, camera, seconds: 15 })!.game
    expect(restored.rng).toBe(g.rng)
    expect(restored.safe).toHaveLength(g.total)
    expect(restored.sealed).toHaveLength(g.total)
    expect(restored.events).toEqual([])
    expect(restored.lives).toBe(0)
    expect(restored.hand[0]).toMatchObject({ transcendent: false })
    expect(preferences({ motion: false }, false).motion).toBe('off')
    expect(preferences({ motion: true }, false).motion).toBe('full')
    expect(preferences({}, true).motion).toBe('reduced')
  })
  it('persists additional strikes, marks, and progress but not transient events', () => {
    const g = controlled()
    equip(g, 'strike', path, true).charges = 1
    g.use('strike', 1275)
    pick(g, { kind: 'supply', id: 'safe' })
    const session = restore(structuredClone({ game: g, version: 2 as const, camera, seconds: 24 }))!
    expect(session.seconds).toBe(24)
    expect(session.game.events).toHaveLength(0)
    expect(session.game.extraStrikes).toBe(4)
    expect(session.game.safe).toEqual(g.safe)
    expect(session.game.ready('strike')).toBe(true)
  })
})
