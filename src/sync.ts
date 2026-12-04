// Optional sync to the owner's Supabase project, so phone and PC share data.
// Local IndexedDB stays the source the UI reads; sync pushes dirty records and
// pulls everything changed on the server since the last pull. Conflicts: the
// newest `updatedAt` wins, per record. Deletes travel as tombstones.
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import { db, getMeta, KINDS, onLocalChange, setMeta, table, type Kind } from './db'
import type { Base } from './types'

export interface SyncConfig {
  url: string
  key: string
}

interface RemoteRow {
  kind: Kind
  id: string
  data: Record<string, unknown>
  deleted: boolean
  updated_at: number
  server_at: string
}

const CFG_KEY = 'bocado.supabase'

export function getConfig(): SyncConfig | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null') as SyncConfig | null
    if (saved?.url && saved?.key) return saved
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  return url && key ? { url, key } : null
}

export function setConfig(cfg: SyncConfig | null) {
  if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify({ url: cfg.url.trim(), key: cfg.key.trim() }))
  else localStorage.removeItem(CFG_KEY)
  client = null
}

let client: SupabaseClient | null = null
export function supa(): SupabaseClient | null {
  if (client) return client
  const cfg = getConfig()
  if (!cfg) return null
  client = createClient(cfg.url, cfg.key, { auth: { persistSession: true, storageKey: 'bocado.auth' } })
  return client
}

/** Pure conflict rule, exported for tests: should the remote row replace the local one? */
export function remoteWins(local: Base | undefined, remote: { updated_at: number }): boolean {
  if (!local) return true
  if (remote.updated_at > local.updatedAt) return true
  if (remote.updated_at === local.updatedAt) return local.dirty !== 1
  return false
}

export type SyncState =
  | { status: 'off' }
  | { status: 'signed-out' }
  | { status: 'idle'; lastSync?: number; email?: string }
  | { status: 'syncing'; email?: string }
  | { status: 'error'; message: string; email?: string }

let state: SyncState = { status: 'off' }
const subs = new Set<(s: SyncState) => void>()
function set(s: SyncState) {
  state = s
  for (const f of subs) f(s)
}
export function syncState() {
  return state
}
export function onSyncState(f: (s: SyncState) => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

async function session(): Promise<Session | null> {
  const c = supa()
  if (!c) return null
  const { data } = await c.auth.getSession()
  return data.session
}

function strip(rec: Base): Record<string, unknown> {
  // `dirty` is local bookkeeping only.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { dirty, ...rest } = rec
  return rest
}

async function push(c: SupabaseClient): Promise<number> {
  let n = 0
  for (const kind of Object.keys(KINDS) as Kind[]) {
    const t = table(kind)
    const dirty = await t.where('dirty').equals(1).toArray()
    for (let i = 0; i < dirty.length; i += 200) {
      const batch = dirty.slice(i, i + 200)
      const rows = batch.map((r) => ({
        kind,
        id: r.id,
        data: strip(r),
        deleted: r.deleted === 1,
        updated_at: r.updatedAt,
      }))
      const { error } = await c.from('records').upsert(rows, { onConflict: 'user_id,kind,id' })
      if (error) throw new Error(error.message)
      // Clear the flag only if nothing changed the record while pushing.
      await db.transaction('rw', t, async () => {
        for (const r of batch) {
          const cur = await t.get(r.id)
          if (cur && cur.updatedAt === r.updatedAt) await t.put({ ...cur, dirty: 0 })
        }
      })
      n += batch.length
    }
  }
  return n
}

async function pull(c: SupabaseClient, userId: string): Promise<number> {
  const cursorKey = `pullCursor:${userId}`
  let cursor = await getMeta<string>(cursorKey, '1970-01-01T00:00:00Z')
  let n = 0
  let first = true
  for (;;) {
    // First page overlaps 5 s so rows committed out of order are not skipped.
    // Re-applying a row is harmless. Later pages continue exactly from the cursor.
    const since = first ? new Date(new Date(cursor).getTime() - 5000).toISOString() : cursor
    first = false
    const { data, error } = await c
      .from('records')
      .select('kind,id,data,deleted,updated_at,server_at')
      .gt('server_at', since)
      .order('server_at', { ascending: true })
      .limit(1000)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as RemoteRow[]
    for (const row of rows) {
      if (!(row.kind in KINDS)) continue
      const t = table(row.kind)
      const local = await t.get(row.id)
      if (remoteWins(local, row)) {
        await t.put({ ...(row.data as unknown as Base), id: row.id, updatedAt: row.updated_at, deleted: row.deleted ? 1 : 0, dirty: 0 })
        n++
      }
    }
    const last = rows.at(-1)?.server_at
    if (!last || last === cursor) break
    cursor = last
    await setMeta(cursorKey, cursor)
    if (rows.length < 1000) break
  }
  return n
}

let running: Promise<void> | null = null
let again = false

/** Push then pull. Safe to call often: concurrent calls coalesce. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      const c = supa()
      if (!c) {
        set({ status: 'off' })
        return
      }
      const s = await session()
      if (!s) {
        set({ status: 'signed-out' })
        return
      }
      const email = s.user.email
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        set({ status: 'error', message: 'Sin conexión. Se sincronizará al volver.', email })
        return
      }
      set({ status: 'syncing', email })
      try {
        await push(c)
        await pull(c, s.user.id)
        await setMeta('lastSync', Date.now())
        set({ status: 'idle', lastSync: Date.now(), email })
      } catch (e) {
        set({ status: 'error', message: (e as Error).message, email })
      }
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

let timer: ReturnType<typeof setTimeout> | undefined
function schedule(ms = 2500) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

/** Wire up automatic sync: after local changes, on focus, when back online. */
export function startAutoSync() {
  onLocalChange(() => schedule())
  window.addEventListener('online', () => schedule(500))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') schedule(300)
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, 60_000)
  const c = supa()
  c?.auth.onAuthStateChange(() => schedule(100))
  void syncNow()
}

export async function signIn(email: string, password: string) {
  const c = supa()
  if (!c) throw new Error('Configura primero tu proyecto de Supabase.')
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) {
    if (/invalid login/i.test(error.message)) throw new Error('Email o contraseña incorrectos.')
    if (/not confirmed/i.test(error.message)) throw new Error('Tienes que confirmar el email antes de entrar.')
    throw new Error(error.message)
  }
  await syncNow()
}

export async function signUp(email: string, password: string): Promise<'signed-in' | 'confirm-email'> {
  const c = supa()
  if (!c) throw new Error('Configura primero tu proyecto de Supabase.')
  const { data, error } = await c.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: location.origin + location.pathname },
  })
  if (error) throw new Error(error.message)
  if (data.session) {
    await syncNow()
    return 'signed-in'
  }
  return 'confirm-email'
}

export async function signOut() {
  const c = supa()
  await c?.auth.signOut()
  set({ status: 'signed-out' })
}
