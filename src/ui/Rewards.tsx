import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Plus, Zap, LockKeyhole, ArrowRight, ChevronDown } from 'lucide-react'
import {
  trees,
  curses,
  supplies,
  slots,
  describe,
  nodes,
  type Build,
  type Card,
  type Power,
} from '../game/catalog'
import type { Game, Active } from '../game/game'
import type { Source } from '../game/effects'
import { Emblem } from './Art'
import { Preview, useDemo } from './Preview'
import type { Motion } from './session'
import { Modal } from './Modal'

export function Hand({
  g,
  choose,
  motion,
}: {
  g: Game
  choose: (c: Card) => void
  motion: Motion
}) {
  const demo = useDemo()
  const [picked, setPicked] = useState<Card | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  function select(card: Card) {
    if (picked) return
    demo.stop()
    if (motion !== 'full') {
      choose(card)
      return
    }
    setPicked(card)
    timer.current = window.setTimeout(() => choose(card), 150)
  }
  return (
    <Modal wide title={g.curseTurn ? '해로운 증강을 선택하세요' : '증강을 선택하세요'}>
      <div className="cardIntro">
        {g.claimed + 1}번째 선택 ·{' '}
        {g.pending > 1 ? '남은 선택 ' + g.pending + '회' : '카드 한 장을 고르면 즉시 적용됩니다.'}
      </div>
      {g.events.some(
        (e) =>
          e.type === 'activate' ||
          e.type === 'defend' ||
          e.type === 'revive' ||
          e.type === 'charge',
      ) && <Notices g={g} summary />}
      {!!g.powers.length && (
        <div className="owned">
          {g.powers.map((b) => (
            <span key={b.id} className={b.transcendent ? 'ascended' : ''}>
              <Emblem id={b.id} />
              {trees[b.id].base[0]} ·{' '}
              {b.transcendent ? '초월' : b.path.length === 3 ? '최종' : b.path.length + '강'}
            </span>
          ))}
        </div>
      )}
      <div className={'cards' + (picked ? ' picking' : '')}>
        {g.hand.map((c) => {
          const rarity =
            c.kind !== 'power'
              ? c.kind
              : c.transcendent
                ? 'rare'
                : c.node === 'base'
                  ? 'new'
                  : c.node === 'final'
                    ? 'final'
                    : c.node.length === 2
                      ? 'advanced'
                      : 'basic'
          const badge = {
            new: '＋ 신규',
            basic: '↑ 초기 강화 I',
            advanced: '↑ 고급 강화 II',
            final: '★ 최종 강화',
            rare: '✦ 초월 강화',
            curse: '☠ 저주',
            supply: '◇ 일회용 보급',
          }[rarity]
          const [title, desc] = describe(c)
          const build = c.kind === 'power' ? g.power(c.id) : undefined
          const rank = build?.path.length ?? 0
          const action = {
            new: '획득하기',
            basic: '강화하기',
            advanced: '강화하기',
            final: '완성하기',
            rare: '초월하기',
            curse: '저주 선택',
            supply: '사용하기',
          }[rarity]
          const key = c.id + (c.kind === 'power' ? c.node : '')
          const preview = demo.current === key
          return (
            <article
              key={key}
              className={'card ' + rarity + (picked === c ? ' chosen' : '')}
              {...demo.bind(key)}
            >
              <button className="chooseCard" data-testid="reward" onClick={() => select(c)}>
                <span className="rewardArt">
                  <Emblem id={c.id} />
                  {preview && <Preview motion={motion} card={c} path={build?.path} />}
                </span>
                <span className="rewardText">
                  <span className="badge">{badge}</span>
                  {build && (
                    <span className="powerFrom">
                      <Emblem id={build.id} />
                      {trees[build.id].base[0]}
                      <small>
                        {rank}강 →{' '}
                        {rank === 2
                          ? c.kind === 'power' && c.transcendent
                            ? '초월'
                            : '최종'
                          : rank + 1 + '강'}
                      </small>
                    </span>
                  )}
                  <strong>{title}</strong>
                  <span className="rewardDesc">{desc}</span>
                  {c.kind === 'power' && c.transcendent && (
                    <span className="comparison">일반 최종 · {trees[c.id].final[1]}</span>
                  )}
                  <span className="chooseAction">
                    {action}
                    <ArrowRight />
                  </span>
                </span>
              </button>
              {demo.control(key, title)}
            </article>
          )
        })}
      </div>
    </Modal>
  )
}

export function Inventory({
  game: g,
  activate,
  active,
}: {
  game: Game
  activate: (p: Power) => void
  active: Active | null
}) {
  const [details, setDetails] = useState<Build | null>(null)
  const [collapsed, collapse] = useState(false)
  return (
    <aside className={'inventory' + (collapsed ? ' collapsed' : '')}>
      <div className="row">
        <h3>
          나의 증강{' '}
          <small>
            {g.powers.length} / {slots}
          </small>
        </h3>
        <button
          className="collapse"
          aria-expanded={!collapsed}
          onClick={() => collapse(!collapsed)}
        >
          증강 {collapsed ? '펼치기' : '접기'} <ChevronDown />
        </button>
      </div>
      <div className="slotGrid">
        {Array.from({ length: slots }, (_, i) => {
          const b = g.powers[i]
          if (!b)
            return (
              <div key={i} className="slot empty">
                <Plus />빈 슬롯
              </div>
            )
          const { id, path } = b
          const ready = g.ready(id),
            locked = g.locked(id),
            interval = g.interval(id)
          const triggered = g.events.some((e) => e.sourceId === id)
          const progress = b.charges || ready ? 1 : interval ? Math.min(1, b.ticks / interval) : 0
          return (
            <button
              className={[
                'slot',
                active === id ? 'aiming' : '',
                b.transcendent ? 'ascended' : '',
                ready ? 'ready' : '',
                locked ? 'locked' : '',
              ].join(' ')}
              key={id}
              onClick={() => (ready ? activate(id) : setDetails(b))}
              title={trees[id].base[1]}
            >
              <span className="slotKey">{i + 1}</span>
              <span
                key={triggered ? g.revision : 0}
                className={'chargeRing' + (triggered ? ' lit' : '')}
                style={{ '--progress': progress * 360 + 'deg' } as CSSProperties}
              >
                <Emblem id={id} />
              </span>
              <b>{trees[id].base[0]}</b>
              <span className="rank">
                {[1, 2, 3].map((n) => (
                  <i key={n} className={path.length >= n ? 'filled' : ''} />
                ))}
                <small>
                  {locked ? (
                    <>
                      <LockKeyhole />
                      {locked}턴
                    </>
                  ) : id === 'life' ? (
                    g.lives + '회'
                  ) : id === 'archive' ? (
                    g.archive.length + ' / ' + (g.has(id, 'A1') ? 2 : g.has(id, 'A') ? 3 : 4)
                  ) : id === 'strike' && g.extraStrikes ? (
                    '추가 ' + g.extraStrikes
                  ) : b.charges ? (
                    <>
                      <Zap />
                      {b.charges}
                    </>
                  ) : interval ? (
                    b.ticks + '/' + interval
                  ) : b.transcendent ? (
                    '초월'
                  ) : (
                    ''
                  )}
                </small>
              </span>
            </button>
          )
        })}
      </div>
      {g.guards + g.gloveShield + g.lifeShield > 0 && (
        <p>
          방어 {g.guards}회 · 보호 {g.gloveShield + g.lifeShield}턴
        </p>
      )}
      {!!g.penalties.length && (
        <div className="curses">
          <h3>해로운 증강</h3>
          {g.penalties.map((id, i) => (
            <details key={i}>
              <summary>
                <Emblem id={id} />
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
            .map((n) => {
              const [title, desc] = describe({
                kind: 'power',
                id: details.id,
                node: n,
                transcendent: details.transcendent,
              })
              return (
                <div key={n}>
                  <h3>{n === 'base' ? '기본 효과' : title}</h3>
                  <p>{desc}</p>
                </div>
              )
            })}
        </Modal>
      )}
    </aside>
  )
}
export function Notices({ g, summary = false }: { g: Game; summary?: boolean }) {
  const grouped = new Map<Source, { opened: number; found: number; label: string; rare: boolean }>()
  for (const e of g.events) {
    const id = e.sourceId
    if (!id || (summary && (e.type === 'upgrade' || e.type === 'transcend'))) continue
    const label = {
      charge: '충전',
      defend: '방어',
      revive: '부활',
      transcend: '초월',
      upgrade: g.power(id as Power)?.path.length ? '강화' : '획득',
      wait: '해제',
      curse: '저주',
      activate: '발동',
      dig: '삽질',
      flag: '깃발',
      win: '승리',
      lose: '패배',
    }[e.type]
    const item = grouped.get(id) ?? { opened: 0, found: 0, label, rare: e.transcendent }
    item.opened += e.revealed
    item.found += e.confirmed
    grouped.set(id, item)
  }
  if (!grouped.size) return null
  return (
    <div className={summary ? 'turnSummary' : 'effectNotes'} role="status">
      {[...grouped]
        .slice(0, summary ? grouped.size : grouped.size > 3 ? 2 : 3)
        .map(([id, item]) => {
          const name =
            id in trees
              ? trees[id as Power].base[0]
              : id in supplies
                ? supplies[id as keyof typeof supplies][0]
                : curses[id as keyof typeof curses][0]
          return (
            <div className={item.rare ? 'gold' : ''} key={id}>
              <Emblem id={id} />
              {name}
              <span>
                {item.label}
                {item.opened > 0 ? ' · +' + item.opened + '칸' : ''}
                {item.found > 0 ? ' · 지뢰 ' + item.found : ''}
              </span>
            </div>
          )
        })}
      {!summary && grouped.size > 3 && <div>외 {grouped.size - 2}개 효과</div>}
    </div>
  )
}
