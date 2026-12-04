import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive, save } from '../db'
import { BASIC_FOODS, matches } from '../basicFoods'
import { fmt, recipeSnap, scale, sumItems } from '../nutrition'
import { searchFoods, type OffFood } from '../off'
import { addToDiary, logSavedMeal, rememberFood, snapOf } from '../store'
import { MEAL_LABEL, type Food, type FoodSnap, type MealKey, type Recipe, type SavedMeal } from '../types'
import { Screen, Sheet, useToast } from './common'
import { IconScan, IconSearch, IconStar } from './icons'
import { Scanner } from './Scanner'
import { FoodForm } from './FoodForm'

type Tab = 'recent' | 'fav' | 'mine' | 'recipes' | 'meals'

/** A food not yet stored locally (from search or the built-in list). */
type Candidate = { food: Food; stored: boolean; estimated?: boolean }

function offToFood(f: OffFood): Food {
  return {
    id: `off:${f.barcode || f.name}`,
    name: f.name,
    brand: f.brand,
    barcode: f.barcode || undefined,
    per100: f.per100,
    servingG: f.servingG,
    servingLabel: f.servingG ? 'ración' : undefined,
    source: 'off',
    updatedAt: 0,
    deleted: 0,
    dirty: 0,
  }
}

export interface AddFoodProps {
  date?: string
  meal?: MealKey
  onClose: () => void
  /** Ingredient picker mode (recipes, saved meals): return the choice instead of logging it. */
  onPick?: (snap: FoodSnap, grams: number) => void
}

export function AddFood({ date, meal, onClose, onPick }: AddFoodProps) {
  const toast = useToast()
  const picker = !!onPick
  const [tab, setTab] = useState<Tab>('recent')
  const [q, setQ] = useState('')
  const [online, setOnline] = useState<{ q: string; list: OffFood[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [netError, setNetError] = useState<string | null>(null)
  const [detail, setDetail] = useState<Candidate | { recipe: Recipe } | null>(null)
  const [mealSheet, setMealSheet] = useState<SavedMeal | null>(null)
  const [scanning, setScanning] = useState(false)
  const [creating, setCreating] = useState<{ barcode?: string; name?: string; brand?: string } | null>(null)
  const abort = useRef<AbortController>()

  const foods = useLiveQuery(async () => (await db.foods.toArray()).filter(alive), []) ?? []
  const recipes = useLiveQuery(async () => (await db.recipes.toArray()).filter(alive), []) ?? []
  const meals = useLiveQuery(async () => (await db.meals.toArray()).filter(alive), []) ?? []

  const query = q.trim()

  const local = useMemo(() => {
    if (!query) return []
    const mine = foods.filter((f) => matches(`${f.name} ${f.brand ?? ''}`, query))
    const ids = new Set(mine.map((f) => f.id))
    const basics = BASIC_FOODS.filter((f) => !ids.has(f.id) && matches(f.name, query))
    return [...mine, ...basics].slice(0, 40)
  }, [foods, query])

  const localRecipes = useMemo(() => (query ? recipes.filter((r) => matches(r.name, query)) : []), [recipes, query])

  async function runSearch(text: string) {
    const t = text.trim()
    if (t.length < 3) return
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setLoading(true)
    setNetError(null)
    try {
      const list = await searchFoods(t, ctl.signal)
      setOnline({ q: t, list })
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setNetError(navigator.onLine ? 'La búsqueda online no responde. Prueba otra vez en un momento.' : 'Sin conexión: solo se muestran tus alimentos y los básicos.')
    } finally {
      if (abort.current === ctl) setLoading(false)
    }
  }

  // Online search after a pause in typing (OFF allows ~10 searches/min).
  useEffect(() => {
    if (query.length < 3 || online?.q === query) return
    const t = setTimeout(() => void runSearch(query), 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const title = picker ? 'Añadir ingrediente' : `Añadir a ${MEAL_LABEL[meal!]}`

  function openFood(f: Food, stored: boolean, estimated?: boolean) {
    setDetail({ food: f, stored, estimated })
  }

  const recent = useMemo(
    () => foods.filter((f) => f.lastUsed).sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0)).slice(0, 40),
    [foods],
  )
  const favs = foods.filter((f) => f.fav === 1)
  const mine = foods.filter((f) => f.source === 'custom')

  const tabs: [Tab, string][] = [
    ['recent', 'Recientes'],
    ['fav', 'Favoritos'],
    ['mine', 'Mis alimentos'],
    ['recipes', 'Recetas'],
    ...(picker ? [] : ([['meals', 'Comidas guardadas']] as [Tab, string][])),
  ]

  return (
    <Screen title={title} onBack={onClose}>
      <form
        className="search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          void runSearch(q)
        }}
      >
        <input
          className="input"
          type="search"
          placeholder="Buscar alimento o marca"
          aria-label="Buscar alimento"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          enterKeyHint="search"
        />
        <button type="submit" className="icon-btn" aria-label="Buscar">
          <IconSearch />
        </button>
        <button type="button" className="btn primary" onClick={() => setScanning(true)} aria-label="Escanear código de barras">
          <IconScan width={20} height={20} /> <span>Escanear</span>
        </button>
      </form>

      {!query && (
        <>
          <div className="tabs" role="toolbar" aria-label="Listas" style={{ marginTop: 12 }}>
            {tabs.map(([k, label]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>
          <div className="card flush">
            {tab === 'recent' && <FoodList foods={recent} onOpen={(f) => openFood(f, true)} empty="Aquí aparecerán los alimentos que vayas usando. Busca uno arriba o escanea un código." />}
            {tab === 'fav' && <FoodList foods={favs} onOpen={(f) => openFood(f, true)} empty="Marca alimentos con la estrella para tenerlos a mano." />}
            {tab === 'mine' && (
              <>
                <FoodList foods={mine} onOpen={(f) => openFood(f, true)} empty="Todavía no has creado alimentos." />
                <div style={{ padding: 12 }}>
                  <button className="btn block" onClick={() => setCreating({})}>
                    Crear alimento
                  </button>
                </div>
              </>
            )}
            {tab === 'recipes' && (
              <RecipeList recipes={recipes} onOpen={(r) => setDetail({ recipe: r })} empty="Crea recetas en la pestaña Recetas." />
            )}
            {tab === 'meals' && (
              <ul className="list">
                {meals.length === 0 && <li className="empty">Guarda una comida desde el menú ··· de Desayuno, Comida, Cena o Snacks.</li>}
                {meals.map((m) => {
                  const n = sumItems(m.items)
                  return (
                    <li key={m.id}>
                      <button className="item" onClick={() => setMealSheet(m)}>
                        <div className="main-txt">
                          <div className="title">{m.name}</div>
                          <div className="sub">{m.items.map((i) => i.food.name).join(', ')}</div>
                        </div>
                        <span className="kcal">{fmt(n.kcal)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {query && (
        <div className="stack" style={{ marginTop: 12 }}>
          {(local.length > 0 || localRecipes.length > 0) && (
            <section className="card flush" aria-label="Tus alimentos y básicos">
              <RecipeList recipes={localRecipes} onOpen={(r) => setDetail({ recipe: r })} />
              {localRecipes.length > 0 && local.length > 0 && <hr className="divider" />}
              <FoodList foods={local} onOpen={(f) => openFood(f, f.source !== 'builtin' || foods.some((x) => x.id === f.id))} />
            </section>
          )}
          <section className="card flush" aria-label="Resultados de Open Food Facts" aria-busy={loading}>
            <div className="card-head">
              <h3>Productos</h3>
              <span className="xs muted">Open Food Facts</span>
            </div>
            {query.length < 3 && <p className="empty">Escribe al menos 3 letras para buscar productos.</p>}
            {loading && <p className="empty">Buscando…</p>}
            {netError && <p className="empty">{netError}</p>}
            {!loading && online?.q === query && online.list.length === 0 && (
              <p className="empty">Sin resultados para «{query}».</p>
            )}
            {!loading && online?.q === query && (
              <FoodList foods={online.list.map(offToFood)} onOpen={(f) => openFood(f, false, online.list.find((o) => `off:${o.barcode || o.name}` === f.id)?.kcalEstimated)} />
            )}
            <div style={{ padding: 12 }}>
              <button className="btn block ghost" onClick={() => setCreating({ name: query })}>
                ¿No está? Crear «{query}»
              </button>
            </div>
          </section>
        </div>
      )}

      {detail && 'food' in detail && (
        <FoodDetail
          food={detail.food}
          estimated={detail.estimated}
          confirmLabel={picker ? 'Añadir ingrediente' : `Añadir a ${MEAL_LABEL[meal!]}`}
          onClose={() => setDetail(null)}
          onConfirm={async (grams) => {
            const stored = await rememberFood(detail.food)
            const snap = snapOf(stored)
            if (onPick) onPick(snap, grams)
            else {
              await addToDiary(date!, meal!, snap, grams)
              toast(`${stored.name} añadido`)
            }
            setDetail(null)
            onClose()
          }}
        />
      )}
      {detail && 'recipe' in detail && (
        <FoodDetail
          food={{ ...(recipeSnap(detail.recipe) as Food), id: detail.recipe.id, source: 'custom', updatedAt: 0, deleted: 0, dirty: 0 }}
          isRecipe
          confirmLabel={picker ? 'Añadir ingrediente' : `Añadir a ${MEAL_LABEL[meal!]}`}
          onClose={() => setDetail(null)}
          onConfirm={async (grams) => {
            const snap = recipeSnap(detail.recipe)
            if (onPick) onPick(snap, grams)
            else {
              await addToDiary(date!, meal!, snap, grams)
              toast(`${detail.recipe.name} añadida`)
            }
            setDetail(null)
            onClose()
          }}
        />
      )}
      {mealSheet && (
        <Sheet title={mealSheet.name} onClose={() => setMealSheet(null)}>
          <ul className="list">
            {mealSheet.items.map((it, i) => (
              <li key={i} className="row" style={{ padding: '8px 0' }}>
                <span style={{ flex: 1 }}>{it.food.name}</span>
                <span className="muted small num">{fmt(it.grams)} g</span>
                <span className="kcal num" style={{ minWidth: 56, textAlign: 'right' }}>
                  {fmt(scale(it.food.per100, it.grams).kcal)}
                </span>
              </li>
            ))}
          </ul>
          <button
            className="btn primary block"
            style={{ marginTop: 12 }}
            onClick={async () => {
              await logSavedMeal(mealSheet, date!, meal!)
              toast(`${mealSheet.name} añadida`)
              setMealSheet(null)
              onClose()
            }}
          >
            Añadir todo ({fmt(sumItems(mealSheet.items).kcal)} kcal)
          </button>
        </Sheet>
      )}
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onFound={(f, stored) => {
            setScanning(false)
            openFood(f, stored)
          }}
          onMissing={(info) => {
            setScanning(false)
            setCreating(info)
          }}
        />
      )}
      {creating && (
        <FoodForm
          initial={creating}
          onClose={() => setCreating(null)}
          onSaved={(f) => {
            setCreating(null)
            openFood(f, true)
          }}
        />
      )}
    </Screen>
  )
}

function FoodList({ foods, onOpen, empty }: { foods: Food[]; onOpen: (f: Food) => void; empty?: string }) {
  if (!foods.length) return empty ? <p className="empty">{empty}</p> : null
  return (
    <ul className="list">
      {foods.map((f) => (
        <li key={f.id}>
          <button className="item" onClick={() => onOpen(f)}>
            <div className="main-txt">
              <div className="title">
                {f.name} {f.fav === 1 && <IconStar filled width={14} height={14} style={{ color: 'var(--carbs)', verticalAlign: '-2px' }} />}
              </div>
              <div className="sub">
                {f.brand ? `${f.brand} · ` : ''}
                {f.source === 'builtin' ? 'Básico · ' : f.source === 'custom' ? 'Mío · ' : ''}
                {f.servingG && f.servingLabel ? `1 ${f.servingLabel} = ${fmt(f.servingG)} g` : 'por 100 g'}
              </div>
            </div>
            <span className="kcal">
              {fmt(f.servingG ? (f.per100.kcal * f.servingG) / 100 : f.per100.kcal)}
              <span className="xs muted"> kcal</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function RecipeList({ recipes, onOpen, empty }: { recipes: Recipe[]; onOpen: (r: Recipe) => void; empty?: string }) {
  if (!recipes.length) return empty ? <p className="empty">{empty}</p> : null
  return (
    <ul className="list">
      {recipes.map((r) => {
        const s = recipeSnap(r)
        return (
          <li key={r.id}>
            <button className="item" onClick={() => onOpen(r)}>
              <div className="main-txt">
                <div className="title">
                  {r.name} <span className="badge">Receta</span>
                </div>
                <div className="sub">
                  {r.servings} {r.servings === 1 ? 'ración' : 'raciones'} · {r.items.length} ingredientes
                </div>
              </div>
              <span className="kcal">
                {fmt(s.servingG ? (s.per100.kcal * s.servingG) / 100 : 0)}
                <span className="xs muted"> kcal/ración</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function FoodDetail({
  food,
  confirmLabel,
  onConfirm,
  onClose,
  estimated,
  isRecipe,
}: {
  food: Food
  confirmLabel: string
  onConfirm: (grams: number) => void | Promise<void>
  onClose: () => void
  estimated?: boolean
  isRecipe?: boolean
}) {
  const hasServing = !!food.servingG
  const [unit, setUnit] = useState<'serving' | 'g'>(hasServing ? 'serving' : 'g')
  const [amount, setAmount] = useState<string>(hasServing ? '1' : '100')
  const [busy, setBusy] = useState(false)
  const live = useLiveQuery(() => db.foods.get(food.id), [food.id])
  const fav = live?.fav === 1
  const value = parseFloat(amount.replace(',', '.'))
  const grams = !Number.isFinite(value) || value <= 0 ? 0 : unit === 'serving' ? value * (food.servingG ?? 0) : value
  const n = scale(food.per100, grams)
  const p = food.per100

  return (
    <Sheet title={food.name} onClose={onClose}>
      <div className="stack">
        {(food.brand || isRecipe) && <p className="muted small">{isRecipe ? 'Receta' : food.brand}</p>}
        {estimated && <p className="small" style={{ color: 'var(--carbs)' }}>Este producto no indica las kcal: se han calculado con sus macros.</p>}
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!grams || busy) return
            setBusy(true)
            try {
              await onConfirm(Math.round(grams * 10) / 10)
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="form-grid">
            <label className="field">
              <span>Cantidad</span>
              <input
                className="input big num"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label="Cantidad"
                autoFocus
                onFocus={(e) => e.target.select()}
              />
            </label>
            <label className="field">
              <span>Unidad</span>
              <select
                className="input"
                value={unit}
                onChange={(e) => {
                  const u = e.target.value as 'serving' | 'g'
                  setUnit(u)
                  setAmount(u === 'serving' ? '1' : String(Math.round(food.servingG ?? 100)))
                }}
              >
                {hasServing && <option value="serving">{food.servingLabel ?? 'ración'} ({fmt(food.servingG!)} g)</option>}
                <option value="g">gramos</option>
              </select>
            </label>
          </div>
          <div className="preview" aria-live="polite">
            <div><strong>{fmt(n.kcal)}</strong><span>kcal</span></div>
            <div><strong className="m-protein">{fmt(n.protein, 1)}</strong><span>Prot. g</span></div>
            <div><strong className="m-carbs">{fmt(n.carbs, 1)}</strong><span>Carb. g</span></div>
            <div><strong className="m-fat">{fmt(n.fat, 1)}</strong><span>Grasa g</span></div>
          </div>
          <button className="btn primary block" type="submit" disabled={!grams || busy}>
            {confirmLabel}
          </button>
        </form>
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>Información nutricional por 100 g</summary>
          <table className="nutri-table" style={{ marginTop: 8 }}>
            <tbody>
              <tr><td>Energía</td><td>{fmt(p.kcal)} kcal</td></tr>
              <tr><td>Proteína</td><td>{fmt(p.protein, 1)} g</td></tr>
              <tr><td>Carbohidratos</td><td>{fmt(p.carbs, 1)} g</td></tr>
              {p.sugar != null && <tr className="sub"><td>de los cuales azúcares</td><td>{fmt(p.sugar, 1)} g</td></tr>}
              {p.fiber != null && <tr><td>Fibra</td><td>{fmt(p.fiber, 1)} g</td></tr>}
              <tr><td>Grasa</td><td>{fmt(p.fat, 1)} g</td></tr>
              {p.salt != null && <tr><td>Sal</td><td>{fmt(p.salt, 2)} g</td></tr>}
            </tbody>
          </table>
        </details>
        {!isRecipe && live && alive(live) && (
          <button className="btn ghost" onClick={() => save<Food>('food', { ...live, fav: fav ? 0 : 1 })}>
            <IconStar filled={fav} width={18} height={18} /> {fav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
          </button>
        )}
      </div>
    </Sheet>
  )
}
