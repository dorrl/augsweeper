import { Game } from '../game/game'
export interface Camera {
  x: number
  y: number
  zoom: number
}
export type Motion = 'full' | 'reduced' | 'off'
export type Settings = { sound: boolean; contrast: boolean; motion: Motion }
export function preferences(
  data: Partial<Omit<Settings, 'motion'>> & { motion?: boolean | Motion },
  reduce: boolean,
): Settings {
  const motion =
    typeof data.motion === 'boolean'
      ? data.motion
        ? 'full'
        : 'off'
      : (data.motion ?? (reduce ? 'reduced' : 'full'))
  return { sound: data.sound ?? true, contrast: data.contrast ?? false, motion }
}
export type Saved = {
  version: 1 | 2
  game: Game
  camera: Camera
  seconds: number
  remainderMs?: number
}
let db: Promise<IDBDatabase> | undefined
function getDB() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('augsweeper', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('games')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
export async function load() {
  const db = await getDB()
  const data = await new Promise<Saved | undefined>((resolve, reject) => {
    const req = db.transaction('games').objectStore('games').get('current')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return restore(data)
}
export function restore(data?: Saved) {
  if (
    !data ||
    (data.version !== 1 && data.version !== 2) ||
    !(data.game.open instanceof Uint8Array)
  )
    return
  const { level, seed } = data.game
  const g = Object.assign(new Game(level, seed), data.game, {
    events: [],
    changed: [],
    shifted: [],
  })
  if (data.version === 1) {
    for (const build of g.powers) build.transcendent = false
    g.revivals = g.deathRemaining >= 0 ? 1 : 0
    // Keep an old hand intact, including any ordinary final cards.
    for (const card of g.hand) if (card.kind === 'power') card.transcendent = false
  }
  g.restoreScans()
  return new Session(g, data.camera, data.seconds, data.remainderMs)
}
export class Session {
  camera: Camera
  private listeners = new Set<() => void>()
  private tick = 0
  private delay = 0
  private clockFrom: number | null = null
  failed = false
  constructor(
    readonly game: Game,
    camera?: Camera,
    public seconds = 0,
    private remainderMs = 0,
  ) {
    this.camera = camera ?? { x: game.size / 2, y: game.size / 2, zoom: 32 }
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  snapshot = () => this.tick
  notify() {
    this.tick++
    this.listeners.forEach((f) => f())
  }
  setClockRunning(running: boolean) {
    this.syncClock()
    this.clockFrom = running ? performance.now() : null
  }
  // Measure elapsed time, including delayed browser callbacks. Only persist the duration.
  syncClock() {
    if (this.clockFrom === null) return
    const now = performance.now()
    const elapsed = Math.min(
      now - this.clockFrom,
      this.game.cursed('deadline') ? this.game.digTimeMs : Infinity,
    )
    this.clockFrom = now
    this.remainderMs += elapsed
    const seconds = Math.floor(this.remainderMs / 1000)
    this.seconds += seconds
    this.remainderMs -= seconds * 1000
    if (this.game.elapse(elapsed)) {
      this.clockFrom = null
      this.notify()
      void this.save()
    } else if (seconds) {
      this.notify()
      if (this.seconds % 5 < seconds) this.queue()
    }
  }
  act(fn: () => void) {
    // A late click cannot beat the deadline if the timeout callback was throttled.
    this.syncClock()
    if (this.game.timedOut) return false
    const old = this.game.revision
    fn()
    if (old === this.game.revision) return false
    this.notify()
    this.save()
    return true
  }
  queue() {
    clearTimeout(this.delay)
    this.delay = window.setTimeout(() => this.save(), 220)
  }
  async save() {
    clearTimeout(this.delay)
    try {
      const db = await getDB()
      const tx = db.transaction('games', 'readwrite')
      const record: Saved = {
        version: 2,
        game: Object.assign({}, this.game, { events: [], shifted: [], changed: [] }),
        camera: this.camera,
        seconds: this.seconds,
        remainderMs: this.remainderMs,
      }
      tx.objectStore('games').put(record, 'current')
      tx.onabort = () => {
        this.failed = true
        this.notify()
      }
      // Start the commit now, before a reload can tear down the event loop.
      tx.commit()
    } catch {
      this.failed = true
      this.notify()
    }
  }
}
let ctx: AudioContext | undefined
export function tone(freq: number, delay = 0) {
  if (document.hidden) return
  try {
    const a = (ctx ??= new AudioContext())
    if (a.state === 'suspended') void a.resume()
    const osc = a.createOscillator(),
      vol = a.createGain()
    osc.frequency.value = freq
    osc.connect(vol)
    vol.connect(a.destination)
    const at = a.currentTime + delay
    vol.gain.setValueAtTime(0.045, at)
    vol.gain.exponentialRampToValueAtTime(0.0001, at + 0.15)
    osc.start(at)
    osc.stop(at + 0.16)
  } catch {
    /* Audio is optional. */
  }
}
