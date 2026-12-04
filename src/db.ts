import Dexie, { type Table } from 'dexie'
import type { Base, DiaryEntry, Food, Profile, Recipe, SavedMeal, WeightEntry } from './types'

export interface Meta {
  key: string
  value: unknown
}

export class BocadoDB extends Dexie {
  foods!: Table<Food, string>
  recipes!: Table<Recipe, string>
  meals!: Table<SavedMeal, string>
  diary!: Table<DiaryEntry, string>
  weights!: Table<WeightEntry, string>
  profile!: Table<Profile, string>
  meta!: Table<Meta, string>

  constructor(name = 'bocado') {
    super(name)
    this.version(1).stores({
      foods: 'id, name, barcode, lastUsed, dirty, deleted',
      recipes: 'id, name, lastUsed, dirty',
      meals: 'id, name, dirty',
      diary: 'id, date, [date+meal], dirty',
      weights: 'id, date, dirty',
      profile: 'id, dirty',
      meta: 'key',
    })
  }
}

export const db = new BocadoDB()

/** Synced tables, keyed by the `kind` stored on the server. */
export const KINDS = {
  food: 'foods',
  recipe: 'recipes',
  meal: 'meals',
  diary: 'diary',
  weight: 'weights',
  profile: 'profile',
} as const
export type Kind = keyof typeof KINDS

export function table(kind: Kind): Table<Base, string> {
  return db.table(KINDS[kind])
}

export function uuid(): string {
  // crypto.randomUUID only exists on secure origins (https / localhost).
  const c = globalThis.crypto as Crypto & { randomUUID?: () => string }
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  c.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

type Listener = () => void
const listeners = new Set<Listener>()
/** Called after every local change, so sync can schedule a push. */
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function changed() {
  for (const fn of listeners) fn()
}

/** Insert or update a record, marking it for sync. */
export async function save<T extends Base>(kind: Kind, rec: Omit<T, keyof Base> & Partial<Base>): Promise<T> {
  const full = { ...rec, id: rec.id ?? uuid(), updatedAt: Date.now(), deleted: 0, dirty: 1 } as unknown as T
  await table(kind).put(full)
  changed()
  return full
}

/** Soft delete: keeps a tombstone so the deletion reaches other devices. */
export async function remove(kind: Kind, id: string): Promise<void> {
  const t = table(kind)
  const cur = await t.get(id)
  if (!cur) return
  await t.put({ ...cur, deleted: 1, dirty: 1, updatedAt: Date.now() })
  changed()
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key)
  return (m?.value as T) ?? fallback
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

export const alive = <T extends Base>(r: T | undefined): r is T => !!r && r.deleted !== 1
