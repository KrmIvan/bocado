import { describe, expect, it } from 'vitest'
import { bmr, kcalFromMacros, macroTargets, recipeSnap, scale, suggestedKcal, sumItems } from './nutrition'
import { dayKey, shiftDay, lastDays } from './dates'
import { matches, BASIC_FOODS } from './basicFoods'
import { normalize } from './off'

const rice = { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 }

describe('nutrition', () => {
  it('scales per-100 g values', () => {
    const n = scale(rice, 200)
    expect(n.kcal).toBeCloseTo(260)
    expect(n.carbs).toBeCloseTo(56.4)
  })
  it('sums items', () => {
    const n = sumItems([{ food: { name: 'a', per100: rice }, grams: 100 }, { food: { name: 'b', per100: rice }, grams: 50 }])
    expect(n.kcal).toBeCloseTo(195)
  })
  it('computes kcal from macros', () => {
    expect(kcalFromMacros({ protein: 10, carbs: 10, fat: 10 })).toBe(170)
  })
  it('builds a recipe snapshot per 100 g and per serving', () => {
    const s = recipeSnap({ name: 'r', servings: 2, items: [{ food: { name: 'a', per100: { kcal: 100, protein: 10, carbs: 0, fat: 0 } }, grams: 300 }, { food: { name: 'b', per100: { kcal: 0, protein: 0, carbs: 0, fat: 0 } }, grams: 100 }] })
    expect(s.per100.kcal).toBeCloseTo(75) // 300 kcal over 400 g
    expect(s.servingG).toBe(200)
    expect(scale(s.per100, s.servingG!).kcal).toBeCloseTo(150)
  })
  it('handles an empty recipe', () => {
    const s = recipeSnap({ name: 'r', servings: 2, items: [] })
    expect(s.per100.kcal).toBe(0)
    expect(s.servingG).toBeUndefined()
  })
  it('Mifflin-St Jeor BMR', () => {
    expect(bmr('male', 80, 180, 30)).toBeCloseTo(1780)
    expect(bmr('female', 60, 165, 30)).toBeCloseTo(1320.25)
  })
  it('suggested kcal applies activity and goal, with a floor', () => {
    const p = { sex: 'male' as const, weightKg: 80, heightCm: 180, birthYear: 1996, activity: 'moderate' as const, goal: 'maintain' as const }
    expect(suggestedKcal(p, 2026)).toBe(2760) // 1780 * 1.55 = 2759
    expect(suggestedKcal({ ...p, goal: 'lose' }, 2026)).toBe(2260)
    expect(suggestedKcal({ ...p, sex: 'female', weightKg: 40, heightCm: 140, activity: 'sedentary', goal: 'lose' }, 2026)).toBe(1200)
  })
  it('macro gram targets', () => {
    const t = macroTargets({ kcalTarget: 2000, proteinPct: 30, carbsPct: 40, fatPct: 30 })
    expect(t.protein).toBe(150)
    expect(t.carbs).toBe(200)
    expect(t.fat).toBeCloseTo(66.67, 1)
  })
  it('fixed gram macro targets ignore percentages', () => {
    const t = macroTargets({ kcalTarget: 2000, proteinPct: 30, carbsPct: 40, fatPct: 30, macroMode: 'g', proteinG: 160, carbsG: 180, fatG: 60 })
    expect(t).toEqual({ protein: 160, carbs: 180, fat: 60 })
  })
})

describe('dates', () => {
  it('uses the local day, not UTC', () => {
    expect(dayKey(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01')
  })
  it('shifts across months and DST', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDay('2026-03-28', 2)).toBe('2026-03-30')
    expect(lastDays(3, '2026-01-02')).toEqual(['2025-12-31', '2026-01-01', '2026-01-02'])
  })
})

describe('basic foods', () => {
  it('matches without accents and in any word order', () => {
    expect(matches('Plátano', 'platano')).toBe(true)
    expect(matches('Pechuga de pollo a la plancha', 'pollo plancha')).toBe(true)
    expect(matches('Manzana', 'pera')).toBe(false)
  })
  it('has unique ids and sane values', () => {
    const ids = new Set(BASIC_FOODS.map((f) => f.id))
    expect(ids.size).toBe(BASIC_FOODS.length)
    for (const f of BASIC_FOODS) {
      const { kcal, protein, carbs, fat } = f.per100
      expect(protein + carbs + fat, f.name).toBeLessThanOrEqual(100.5)
      // Stated kcal within 20% (or 25 kcal) of Atwater estimate; alcohol excluded.
      if (!/Cerveza|Vino/.test(f.name)) {
        const est = protein * 4 + carbs * 4 + fat * 9
        expect(Math.abs(kcal - est), f.name).toBeLessThanOrEqual(Math.max(25, kcal * 0.2))
      }
    }
  })
})

describe('Open Food Facts normalize', () => {
  it('reads kcal and macros', () => {
    const f = normalize({ code: '123', product_name: 'Cereal', brands: 'ACME, Other', serving_quantity: 30, serving_size: '30 g', nutriments: { 'energy-kcal_100g': 383.2, proteins_100g: 7, carbohydrates_100g: 84, fat_100g: 0.9 } })!
    expect(f.name).toBe('Cereal')
    expect(f.brand).toBe('ACME')
    expect(f.per100.kcal).toBe(383.2)
    expect(f.servingG).toBe(30)
  })
  it('prefers the Spanish name and strips xx: brand prefixes', () => {
    const f = normalize({ code: '1', product_name: 'Yaourt', product_name_es: 'Yogur', brands: ['xx:carrefour'], nutriments: { 'energy-kcal_100g': 60, proteins_100g: 3, carbohydrates_100g: 4, fat_100g: 3 } })!
    expect(f.name).toBe('Yogur')
    expect(f.brand).toBe('carrefour')
  })
  it('converts kJ and estimates kcal when missing', () => {
    expect(normalize({ code: '1', product_name: 'x', nutriments: { 'energy-kj_100g': 418.4 } })!.per100.kcal).toBe(100)
    const est = normalize({ code: '1', product_name: 'x', nutriments: { proteins_100g: 10, carbohydrates_100g: 10, fat_100g: 10 } })!
    expect(est.per100.kcal).toBe(170)
    expect(est.kcalEstimated).toBe(true)
  })
  it('rejects products with no name or no nutrition', () => {
    expect(normalize({ code: '1', product_name: '', nutriments: { 'energy-kcal_100g': 1 } })).toBeNull()
    expect(normalize({ code: '1', product_name: 'x', nutriments: {} })).toBeNull()
  })
})
