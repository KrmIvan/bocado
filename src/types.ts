/** Nutrition values per 100 g (or 100 ml) of a food. */
export interface Nutr {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber?: number
  sugar?: number
  salt?: number
}

/** Fields every synced record has. */
export interface Base {
  id: string
  /** Client time of the last change (ms). Last write wins on sync. */
  updatedAt: number
  /** Tombstone: 1 when deleted, so the deletion syncs to other devices. */
  deleted: 0 | 1
  /** 1 when the change still has to be pushed to the server. */
  dirty: 0 | 1
}

export type FoodSource = 'custom' | 'off' | 'builtin'

export interface Food extends Base {
  name: string
  brand?: string
  barcode?: string
  per100: Nutr
  servingG?: number
  servingLabel?: string
  source: FoodSource
  fav?: 0 | 1
  lastUsed?: number
}

/** A copy of a food's data, frozen into a diary entry, recipe or meal. */
export interface FoodSnap {
  foodId?: string
  recipeId?: string
  name: string
  brand?: string
  per100: Nutr
  servingG?: number
  servingLabel?: string
}

export interface Item {
  food: FoodSnap
  grams: number
}

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type MealKey = (typeof MEALS)[number]
export const MEAL_LABEL: Record<MealKey, string> = {
  breakfast: 'Desayuno',
  lunch: 'Comida',
  dinner: 'Cena',
  snack: 'Snacks',
}

export interface DiaryEntry extends Base {
  /** Local calendar day, YYYY-MM-DD. */
  date: string
  meal: MealKey
  food: FoodSnap
  grams: number
}

export interface Recipe extends Base {
  name: string
  servings: number
  items: Item[]
  lastUsed?: number
}

export interface SavedMeal extends Base {
  name: string
  items: Item[]
}

export interface WeightEntry extends Base {
  /** id === date: one weight per day. */
  date: string
  kg: number
}

export type Sex = 'male' | 'female'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very'
export type GoalKind = 'lose' | 'maintain' | 'gain'

export interface Profile extends Base {
  id: 'me'
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  activity: Activity
  goal: GoalKind
  goalWeightKg?: number
  /** Legacy: recompute kcalTarget from the profile on save. The UI now always saves false. */
  autoKcal: boolean
  kcalTarget: number
  /** How macro targets are set: as % of kcal, or as fixed grams. */
  macroMode?: 'pct' | 'g'
  proteinPct: number
  carbsPct: number
  fatPct: number
  proteinG?: number
  carbsG?: number
  fatG?: number
}
