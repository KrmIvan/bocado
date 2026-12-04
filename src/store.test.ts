import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, remove, save } from './db'
import { remoteWins } from './sync'
import { addToDiary, copyMeal, dayEntries, exportAll, importAll, logWeight, getProfile } from './store'
import type { Base, DiaryEntry } from './types'

const snap = { name: 'Arroz', per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 } }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('sync conflict rule', () => {
  const local = (updatedAt: number, dirty: 0 | 1): Base => ({ id: 'x', updatedAt, dirty, deleted: 0 })
  it('takes remote when there is no local copy', () => expect(remoteWins(undefined, { updated_at: 1 })).toBe(true))
  it('newest wins', () => {
    expect(remoteWins(local(5, 0), { updated_at: 6 })).toBe(true)
    expect(remoteWins(local(7, 1), { updated_at: 6 })).toBe(false)
  })
  it('on a tie, an unpushed local change is kept', () => {
    expect(remoteWins(local(6, 1), { updated_at: 6 })).toBe(false)
    expect(remoteWins(local(6, 0), { updated_at: 6 })).toBe(true)
  })
})

describe('store', () => {
  it('records are dirty after save and tombstoned on delete', async () => {
    await addToDiary('2026-12-04', 'lunch', snap, 200)
    const [e] = await dayEntries('2026-12-04')
    expect(e.dirty).toBe(1)
    await remove('diary', e.id)
    expect(await dayEntries('2026-12-04')).toHaveLength(0)
    expect((await db.diary.get(e.id))!.deleted).toBe(1)
  })
  it('copies a meal from another day', async () => {
    await addToDiary('2026-12-03', 'breakfast', snap, 50)
    await addToDiary('2026-12-03', 'breakfast', snap, 70)
    await addToDiary('2026-12-03', 'dinner', snap, 70)
    expect(await copyMeal('2026-12-03', '2026-12-04', 'breakfast')).toBe(2)
    const today = await dayEntries('2026-12-04')
    expect(today.map((e) => e.grams).sort()).toEqual([50, 70])
  })
  it('one weight per day, and it updates the profile weight', async () => {
    await logWeight(80, '2026-12-01')
    await logWeight(79.5, '2026-12-01')
    expect(await db.weights.count()).toBe(1)
    expect((await getProfile()).weightKg).toBe(79.5)
    await logWeight(81, '2026-11-01') // older entry: profile keeps the latest
    expect((await getProfile()).weightKg).toBe(79.5)
  })
  it('export then import round-trips and keeps newer local edits', async () => {
    await addToDiary('2026-12-04', 'lunch', snap, 100)
    const json = await exportAll()
    const [e] = await dayEntries('2026-12-04')
    await save<DiaryEntry>('diary', { ...e, grams: 300 }) // newer local edit
    await save<DiaryEntry>('diary', { date: '2026-12-05', meal: 'lunch', food: snap, grams: 10 })
    const n = await importAll(json)
    expect(n).toBe(0)
    expect((await db.diary.get(e.id))!.grams).toBe(300)
    await Promise.all(db.tables.map((t) => t.clear()))
    expect(await importAll(json)).toBeGreaterThan(0)
    expect(await dayEntries('2026-12-04')).toHaveLength(1)
  })
  it('rejects files that are not a backup', async () => {
    await expect(importAll('{"hello":1}')).rejects.toThrow()
  })
})
