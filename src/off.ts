// Open Food Facts client. Data is open (ODbL): attribution shown in Ajustes.
// Search is rate limited on their side (~10/min), so callers search on submit
// or after a pause, never per keystroke.
import type { Nutr } from './types'
import { kcalFromMacros } from './nutrition'

export interface OffFood {
  barcode: string
  name: string
  brand?: string
  per100: Nutr
  servingG?: number
  servingLabel?: string
  /** true when kcal was missing and computed from macros. */
  kcalEstimated?: boolean
  /** true when the product exists but has no nutrition data: ask the user to fill it. */
  incomplete?: boolean
}

const FIELDS = [
  'code',
  'product_name',
  'product_name_es',
  'generic_name_es',
  'brands',
  'nutriments',
  'serving_size',
  'serving_quantity',
].join(',')

type Raw = Record<string, unknown> & { nutriments?: Record<string, unknown> }

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : undefined
}

function cleanBrand(b: unknown): string | undefined {
  const s = Array.isArray(b) ? b[0] : b
  if (typeof s !== 'string' || !s.trim()) return undefined
  return s.split(',')[0].replace(/^xx:/, '').trim()
}

/** Normalise an OFF product into our shape. Returns null if it has no usable nutrition. */
export function normalize(p: Raw): OffFood | null {
  const n = p.nutriments ?? {}
  const name =
    (p.product_name_es as string) || (p.product_name as string) || (p.generic_name_es as string) || ''
  if (!name.trim()) return null
  const protein = num(n['proteins_100g']) ?? 0
  const carbs = num(n['carbohydrates_100g']) ?? 0
  const fat = num(n['fat_100g']) ?? 0
  let kcal = num(n['energy-kcal_100g'])
  if (kcal === undefined) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g'])
    if (kj !== undefined) kcal = kj / 4.184
  }
  let kcalEstimated = false
  if (kcal === undefined) {
    if (protein + carbs + fat === 0) return null
    kcal = kcalFromMacros({ protein, carbs, fat })
    kcalEstimated = true
  }
  const servingG = num(p.serving_quantity)
  return {
    barcode: String(p.code ?? ''),
    name: name.trim(),
    brand: cleanBrand(p.brands),
    per100: {
      kcal: Math.round(kcal * 10) / 10,
      protein,
      carbs,
      fat,
      fiber: num(n['fiber_100g']),
      sugar: num(n['sugars_100g']),
      salt: num(n['salt_100g']),
    },
    servingG: servingG && servingG > 0 ? servingG : undefined,
    servingLabel: typeof p.serving_size === 'string' && p.serving_size ? p.serving_size : undefined,
    kcalEstimated,
  }
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Search products, preferring ones sold in Spain. */
export async function searchFoods(query: string, signal?: AbortSignal): Promise<OffFood[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const out: OffFood[] = []
  try {
    const u = new URL('https://search.openfoodfacts.org/search')
    u.searchParams.set('q', `${q} countries:"en:spain"`)
    u.searchParams.set('page_size', '25')
    u.searchParams.set('langs', 'es')
    u.searchParams.set('fields', FIELDS)
    const data = (await getJson(u.toString(), signal)) as { hits?: Raw[] }
    for (const h of data.hits ?? []) {
      const f = normalize(h)
      if (f) out.push(f)
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  if (out.length > 0) return dedupe(out)
  // Fallback: the classic search endpoint.
  const u = new URL('https://world.openfoodfacts.org/cgi/search.pl')
  u.searchParams.set('search_terms', q)
  u.searchParams.set('search_simple', '1')
  u.searchParams.set('json', '1')
  u.searchParams.set('page_size', '25')
  u.searchParams.set('lc', 'es')
  u.searchParams.set('fields', FIELDS)
  const data = (await getJson(u.toString(), signal)) as { products?: Raw[] }
  return dedupe((data.products ?? []).map(normalize).filter((f): f is OffFood => !!f))
}

function dedupe(list: OffFood[]): OffFood[] {
  const seen = new Set<string>()
  return list.filter((f) => {
    const k = f.barcode || `${f.name}|${f.brand}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Look up a barcode. Returns null when the product is unknown. */
export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<OffFood | null> {
  const clean = code.replace(/\D/g, '')
  if (!clean) return null
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${clean}?fields=${FIELDS}`,
    { signal, headers: { Accept: 'application/json' } },
  )
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { status?: number; product?: Raw }
  if (!data.product || data.status === 0) return null
  const f = normalize({ ...data.product, code: clean })
  if (f) return f
  const p = data.product
  return {
    barcode: clean,
    name: String(p.product_name_es || p.product_name || '').trim(),
    brand: cleanBrand(p.brands),
    per100: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    incomplete: true,
  }
}
