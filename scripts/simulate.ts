import assert from 'node:assert/strict'
import { Game } from '../src/game/game'
import { levels } from '../src/game/catalog'
// Oracle policy exercises full runs; this does not estimate human win rates.
const count = Number(process.argv[2] ?? 1000)
assert(Number.isInteger(count) && count > 0)
for (const [level, { name }] of levels.entries()) {
  let digs = 0,
    rewards = 0,
    penalties = 0,
    abil = 0
  for (let seed = 0; seed < count; seed++) {
    const g = new Game(level, 'oracle-' + seed)
    let cursor = (7919 * seed) % g.total
    let steps = 0
    while (g.status === 'playing') {
      assert(++steps < g.total * 4)
      if (g.hand.length) {
        assert.equal(g.hand.length, 3)
        assert.equal(new Set(g.hand.map((c) => JSON.stringify(c))).size, 3)
        assert(g.hand.every((c) => (c.kind === 'curse') === g.curseTurn))
        g.choose(g.hand[(seed + steps) % 3])
        continue
      }
      const active = g.powers.find((b) => b.charges && (b.id === 'drone' || b.id === 'radar'))
      if (active && (active.id === 'radar' || active.id === 'drone')) {
        g.use(active.id, (g.last + g.size + 1) % g.total)
        abil++
        continue
      }
      while (g.open[cursor] || g.mines[cursor]) cursor = (cursor + 1) % g.total
      g.dig(cursor)
      if (g.open[cursor]) cursor = (cursor + 97) % g.total
    }
    assert.equal(g.status, 'won')
    assert.equal(g.remaining, 0)
    assert.equal(
      g.revealed,
      g.open.reduce((n, v) => n + v, 0),
    )
    assert.equal(
      g.mineCount,
      g.mines.reduce((n, v) => n + v, 0),
    )
    assert(g.open.every((v, i) => !(v && g.mines[i])))
    assert(g.powers.length <= 3 && g.powers.every((b) => b.path.length <= 3))
    digs += g.digs
    rewards += g.claimed
    penalties += Math.floor(g.claimed / 5)
  }
  console.log({
    name,
    runs: count,
    avgDigs: digs / count,
    avgRewards: rewards / count,
    avgCurses: penalties / count,
    abilities: abil,
  })
}
