import { Game } from '../game/game'
export interface Camera {
  x: number
  y: number
  zoom: number
}
export type Settings = { sound: boolean; contrast: boolean; motion: boolean }
export type Saved = { version: 1; game: Game; camera: Camera; seconds: number }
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
  if (data?.version !== 1 || !(data.game.open instanceof Uint8Array)) return
  const { level, seed } = data.game
  return new Session(Object.assign(new Game(level, seed), data.game), data.camera, data.seconds)
}
export class Session {
  camera: Camera
  private listeners = new Set<() => void>()
  private tick = 0
  private delay = 0
  failed = false
  constructor(
    readonly game: Game,
    camera?: Camera,
    public seconds = 0,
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
  act(fn: () => void) {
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
        version: 1,
        game: this.game,
        camera: this.camera,
        seconds: this.seconds,
      }
      tx.objectStore('games').put(record, 'current')
      tx.onabort = () => {
        this.failed = true
        this.notify()
      }
    } catch {
      this.failed = true
      this.notify()
    }
  }
}
let ctx: AudioContext | undefined
export function tone(freq: number) {
  try {
    const a = (ctx ??= new AudioContext())
    if (a.state === 'suspended') void a.resume()
    const osc = a.createOscillator(),
      vol = a.createGain()
    osc.frequency.value = freq
    osc.connect(vol)
    vol.connect(a.destination)
    vol.gain.setValueAtTime(0.045, a.currentTime)
    vol.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.15)
    osc.start()
    osc.stop(a.currentTime + 0.16)
  } catch {
    /* Audio is optional. */
  }
}
