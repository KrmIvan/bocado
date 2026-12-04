import { db, KINDS, remove, save, alive, type Kind } from './db'
import { dayKey } from './dates'
import { remoteWins } from './sync'
import { suggestedKcal } from './nutrition'
import type { Base, DiaryEntry, Food, FoodSnap, Item, MealKey, Profile, Recipe, SavedMeal, WeightEntry } from './types'

export function snapOf(f: Food): FoodSnap {
  return {
    foodId: f.id,
    name: f.name,
    brand: f.brand,
    per100: f.per100,
    servingG: f.servingG,
    servingLabel: f.servingLabel,
  }
}

export const DEFAULT_PROFILE: Profile = {
  id: 'me',
  sex: 'male',
  birthYear: new Date().getFullYear() - 30,
  heightCm: 175,
  weightKg: 75,
  activity: 'light',
  goal: 'maintain',
  autoKcal: false,
  kcalTarget: 2200,
  macroMode: 'pct',
  proteinPct: 25,
  carbsPct: 45,
  fatPct: 30,
  updatedAt: 0,
  deleted: 0,
  dirty: 0,
}
DEFAULT_PROFILE.kcalTarget = suggestedKcal(DEFAULT_PROFILE)

export async function getProfile(): Promise<Profile> {
  const p = await db.profile.get('me')
  return alive(p) ? { ...DEFAULT_PROFILE, ...p } : DEFAULT_PROFILE
}

export async function saveProfile(p: Profile) {
  const next = { ...p }
  if (next.autoKcal) next.kcalTarget = suggestedKcal(next)
  await save<Profile>('profile', next)
}

/** Keep a food the user picked (from search, barcode or built-in) in their own list. */
export async function rememberFood(f: Omit<Food, keyof Base> & Partial<Base>): Promise<Food> {
  let existing: Food | undefined
  if (f.id) existing = await db.foods.get(f.id)
  if (!existing && f.barcode) existing = (await db.foods.where('barcode').equals(f.barcode).toArray()).find(alive)
  const base = existing && alive(existing) ? { ...f, ...existing, id: existing.id } : { ...f }
  return save<Food>('food', { ...base, lastUsed: Date.now() })
}

export async function addToDiary(date: string, meal: MealKey, food: FoodSnap, grams: number) {
  await save<DiaryEntry>('diary', { date, meal, food, grams })
  if (food.foodId) {
    const f = await db.foods.get(food.foodId)
    if (alive(f)) await save<Food>('food', { ...f, lastUsed: Date.now() })
  }
  if (food.recipeId) {
    const r = await db.recipes.get(food.recipeId)
    if (alive(r)) await save<Recipe>('recipe', { ...r, lastUsed: Date.now() })
  }
}

export async function updateEntry(e: DiaryEntry, patch: Partial<Pick<DiaryEntry, 'grams' | 'meal' | 'date'>>) {
  await save<DiaryEntry>('diary', { ...e, ...patch })
}

export const deleteEntry = (id: string) => remove('diary', id)

export async function dayEntries(date: string): Promise<DiaryEntry[]> {
  return (await db.diary.where('date').equals(date).toArray()).filter(alive)
}

export async function copyMeal(fromDate: string, toDate: string, meal: MealKey): Promise<number> {
  const src = (await dayEntries(fromDate)).filter((e) => e.meal === meal)
  for (const e of src) await save<DiaryEntry>('diary', { date: toDate, meal, food: e.food, grams: e.grams })
  return src.length
}

export async function copyDay(fromDate: string, toDate: string): Promise<number> {
  const src = await dayEntries(fromDate)
  for (const e of src) await save<DiaryEntry>('diary', { date: toDate, meal: e.meal, food: e.food, grams: e.grams })
  return src.length
}

export async function saveMealFrom(name: string, items: Item[]) {
  await save<SavedMeal>('meal', { name, items })
}

export async function logSavedMeal(m: SavedMeal, date: string, meal: MealKey) {
  for (const it of m.items) await save<DiaryEntry>('diary', { date, meal, food: it.food, grams: it.grams })
}

export async function logWeight(kg: number, date = dayKey()) {
  await save<WeightEntry>('weight', { id: date, date, kg })
  const p = await getProfile()
  // Keep the profile weight current so the calorie target follows the user.
  const latest = (await db.weights.orderBy('date').reverse().toArray()).find(alive)
  if (latest && latest.date === date) await saveProfile({ ...p, weightKg: kg })
}

/* ---------- backup ---------- */

export async function exportAll(): Promise<string> {
  const out: Record<string, unknown[]> = {}
  for (const [kind, name] of Object.entries(KINDS)) out[kind] = await db.table(name).toArray()
  return JSON.stringify({ app: 'bocado', version: 1, exportedAt: new Date().toISOString(), data: out }, null, 1)
}

/** Merge a backup in. Newer records win, like sync. Returns how many changed. */
export async function importAll(json: string): Promise<number> {
  const parsed = JSON.parse(json) as { app?: string; data?: Record<string, Base[]> }
  if (parsed.app !== 'bocado' || !parsed.data) throw new Error('No es una copia de Bocado.')
  let n = 0
  for (const [kind, rows] of Object.entries(parsed.data)) {
    if (!(kind in KINDS) || !Array.isArray(rows)) continue
    const t = db.table<Base, string>(KINDS[kind as Kind])
    for (const r of rows) {
      if (!r?.id) continue
      const local = await t.get(r.id)
      if (remoteWins(local, { updated_at: r.updatedAt })) {
        await t.put({ ...r, dirty: 1 })
        n++
      }
    }
  }
  return n
}
