import { type Card, type Curse, type Power, type Supply } from './catalog'

export type Source = Power | Curse | Supply
export interface GameEffectEvent {
  type:
    | 'dig'
    | 'flag'
    | 'activate'
    | 'defend'
    | 'revive'
    | 'charge'
    | 'curse'
    | 'upgrade'
    | 'transcend'
    | 'win'
    | 'lose'
    | 'wait'
  sourceId?: Source
  origin: number
  targets: number[]
  revealed: number
  confirmed: number
  transcendent: boolean
}
export type Active = 'radar' | 'drone' | 'strike' | 'compass'
export function isActive(id: Power): id is Active {
  return id === 'radar' || id === 'drone' || id === 'strike' || id === 'compass'
}

// Only roll cards that made the hand. Never apply the gameplay probability penalty here.
export function rollFinal(card: Card, random: () => number): Card {
  return card.kind === 'power' && card.node === 'final'
    ? { ...card, transcendent: random() < 0.05 }
    : card
}

export const intervals: Partial<Record<Power, [number, number, number]>> = {
  radar: [30, 22, 15],
  drone: [20, 15, 10],
  survey: [8, 6, 4],
  cave: [40, 30, 20],
  compass: [15, 12, 8],
  mirror: [10, 8, 5],
  strike: [25, 20, 15],
  alchemy: [30, 24, 18],
}
