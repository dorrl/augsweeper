export const patterns = ['knight', 'wide', 'cross', 'diagonal', 'ring', 'hex'] as const
export type Pattern = 'standard' | (typeof patterns)[number]
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const threshold = (order: number, total: number) =>
  order <= 5 ? order * 20 : 100 + Math.ceil(((order - 5) * 3 * total) / 100)
export const earned = (revealed: number, total: number) =>
  revealed < 100
    ? Math.floor(revealed / 20)
    : 5 + Math.floor(((revealed - 100) * 100) / (3 * total))

// Cache geometric neighborhoods across runs. All patterns are symmetric.
const cache = new Map<string, number[][]>()
export function neighbors(size: number, pattern: Pattern) {
  const key = size + pattern
  let result = cache.get(key)
  if (!result) {
    const offsets: [number, number][] = []
    for (let x = -2; x <= 2; x++)
      for (let y = -2; y <= 2; y++) {
        if (!x && !y) continue
        if (pattern === 'standard' && Math.max(Math.abs(x), Math.abs(y)) > 1) continue
        if (pattern === 'cross' && x * y !== 0) continue
        if (pattern === 'knight' && Math.abs(x * y) !== 2) continue
        if (pattern === 'diagonal' && Math.abs(x) !== Math.abs(y)) continue
        if (pattern === 'ring' && Math.max(Math.abs(x), Math.abs(y)) !== 2) continue
        if (pattern === 'hex' && Math.max(Math.abs(x), Math.abs(y)) > 1) continue
        offsets.push([x, y])
      }
    result = Array.from({ length: size * size }, (_, i) => {
      const out: number[] = []
      for (const [x, y] of offsets) {
        if (pattern === 'hex' && y !== 0 && x === (Math.floor(i / size) % 2 ? -1 : 1)) continue
        const col = (i % size) + x,
          row = Math.floor(i / size) + y
        if (col >= 0 && col < size && row >= 0 && row < size) out.push(row * size + col)
      }
      return out
    })
    cache.set(key, result)
  }
  return result
}

export function hash(seed: string) {
  let n = 2166136261
  for (const char of seed) n = Math.imul(n ^ char.charCodeAt(0), 16777619)
  return n >>> 0 || 1
}
