import type { Activity, FoodSnap, GoalKind, Item, Nutr, Profile, Sex } from './types'

export const ZERO: Nutr = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, salt: 0 }

const KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'salt'] as const

/** Nutrition for `grams` of a food given per 100 g. */
export function scale(per100: Nutr, grams: number): Nutr {
  const f = grams / 100
  const out = { ...ZERO }
  for (const k of KEYS) out[k] = (per100[k] ?? 0) * f
  return out
}

export function add(a: Nutr, b: Nutr): Nutr {
  const out = { ...ZERO }
  for (const k of KEYS) out[k] = (a[k] ?? 0) + (b[k] ?? 0)
  return out
}

export function sumItems(items: { food: FoodSnap; grams: number }[]): Nutr {
  return items.reduce((acc, it) => add(acc, scale(it.food.per100, it.grams)), { ...ZERO })
}

/** kcal from macros (Atwater 4/4/9), used when a product has no energy value. */
export function kcalFromMacros(n: Pick<Nutr, 'protein' | 'carbs' | 'fat'>): number {
  return n.protein * 4 + n.carbs * 4 + n.fat * 9
}

/** Per-100 g values of a recipe, and the weight of one serving. */
export function recipeSnap(r: { id?: string; name: string; servings: number; items: Item[] }): FoodSnap {
  const total = sumItems(r.items)
  const grams = r.items.reduce((s, it) => s + it.grams, 0)
  const servings = Math.max(1, r.servings || 1)
  const per100 = grams > 0 ? scale(total, (100 / grams) * 100) : { ...ZERO }
  return {
    recipeId: r.id,
    name: r.name,
    per100,
    servingG: grams > 0 ? round1(grams / servings) : undefined,
    servingLabel: 'ración',
  }
}

export const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very: 1.9,
}

export const ACTIVITY_LABEL: Record<Activity, string> = {
  sedentary: 'Sedentario (poco o nada de ejercicio)',
  light: 'Ligero (1-3 días/semana)',
  moderate: 'Moderado (3-5 días/semana)',
  active: 'Activo (6-7 días/semana)',
  very: 'Muy activo (trabajo físico o doble sesión)',
}

/** Basal metabolic rate, Mifflin-St Jeor. */
export function bmr(sex: Sex, kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161)
}

export const GOAL_DELTA: Record<GoalKind, number> = { lose: -500, maintain: 0, gain: 300 }

/** Suggested daily kcal for a profile, rounded to 10. */
export function suggestedKcal(
  p: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'birthYear' | 'activity' | 'goal'>,
  year = new Date().getFullYear(),
): number {
  const age = Math.max(14, year - p.birthYear)
  const tdee = bmr(p.sex, p.weightKg, p.heightCm, age) * ACTIVITY_FACTOR[p.activity]
  const floor = p.sex === 'male' ? 1500 : 1200
  return Math.round(Math.max(floor, tdee + GOAL_DELTA[p.goal]) / 10) * 10
}

/** Gram targets: fixed grams, or derived from kcal and macro percentages. */
export function macroTargets(
  p: Pick<Profile, 'kcalTarget' | 'proteinPct' | 'carbsPct' | 'fatPct' | 'macroMode' | 'proteinG' | 'carbsG' | 'fatG'>,
) {
  if (p.macroMode === 'g') return { protein: p.proteinG ?? 0, carbs: p.carbsG ?? 0, fat: p.fatG ?? 0 }
  return {
    protein: (p.kcalTarget * p.proteinPct) / 100 / 4,
    carbs: (p.kcalTarget * p.carbsPct) / 100 / 4,
    fat: (p.kcalTarget * p.fatPct) / 100 / 9,
  }
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export function fmt(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '0'
  return n.toLocaleString('es-ES', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}
