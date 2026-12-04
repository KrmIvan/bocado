import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive, remove, save } from '../db'
import { fmt, recipeSnap, scale, sumItems } from '../nutrition'
import type { Food, Item, Recipe, SavedMeal } from '../types'
import { NumberField, Screen, useToast } from './common'
import { IconPlus } from './icons'
import { AddFood } from './AddFood'
import { FoodForm } from './FoodForm'

type Section = 'recipes' | 'meals' | 'foods'

export function Recipes() {
  const [section, setSection] = useState<Section>('recipes')
  const recipes = useLiveQuery(async () => (await db.recipes.toArray()).filter(alive).sort((a, b) => a.name.localeCompare(b.name)), []) ?? []
  const meals = useLiveQuery(async () => (await db.meals.toArray()).filter(alive).sort((a, b) => a.name.localeCompare(b.name)), []) ?? []
  const foods = useLiveQuery(async () => (await db.foods.toArray()).filter((f) => alive(f) && f.source === 'custom').sort((a, b) => a.name.localeCompare(b.name)), []) ?? []
  const [editRecipe, setEditRecipe] = useState<Recipe | 'new' | null>(null)
  const [editMeal, setEditMeal] = useState<SavedMeal | null>(null)
  const [editFood, setEditFood] = useState<Food | 'new' | null>(null)

  return (
    <>
      <header className="page-head">
        <h1>Recetas y comidas</h1>
      </header>
      <div className="segmented" role="toolbar" aria-label="Sección" style={{ marginBottom: 16, maxWidth: 520 }}>
        {(
          [
            ['recipes', 'Recetas'],
            ['meals', 'Comidas'],
            ['foods', 'Mis alimentos'],
          ] as [Section, string][]
        ).map(([k, l]) => (
          <button key={k} aria-pressed={section === k} onClick={() => setSection(k)}>
            {l}
          </button>
        ))}
      </div>

      {section === 'recipes' && (
        <div className="card flush">
          <div className="card-head">
            <h2>Recetas</h2>
            <button className="btn sm primary" onClick={() => setEditRecipe('new')}>
              <IconPlus width={18} height={18} /> Nueva
            </button>
          </div>
          {recipes.length === 0 ? (
            <p className="empty">Crea una receta con sus ingredientes y raciones, y apúntala en el diario con un toque.</p>
          ) : (
            <ul className="list">
              {recipes.map((r) => {
                const s = recipeSnap(r)
                const per = scale(s.per100, s.servingG ?? 0)
                return (
                  <li key={r.id}>
                    <button className="item" onClick={() => setEditRecipe(r)}>
                      <div className="main-txt">
                        <div className="title">{r.name}</div>
                        <div className="sub">
                          {r.servings} {r.servings === 1 ? 'ración' : 'raciones'} · P {fmt(per.protein)} · C {fmt(per.carbs)} · G {fmt(per.fat)} por ración
                        </div>
                      </div>
                      <span className="kcal">{fmt(per.kcal)} <span className="xs muted">kcal</span></span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {section === 'meals' && (
        <div className="card flush">
          <div className="card-head">
            <h2>Comidas guardadas</h2>
          </div>
          {meals.length === 0 ? (
            <p className="empty">En el diario, abre el menú ··· de una comida y elige «Guardar como comida».</p>
          ) : (
            <ul className="list">
              {meals.map((m) => (
                <li key={m.id}>
                  <button className="item" onClick={() => setEditMeal(m)}>
                    <div className="main-txt">
                      <div className="title">{m.name}</div>
                      <div className="sub">{m.items.map((i) => i.food.name).join(', ')}</div>
                    </div>
                    <span className="kcal">{fmt(sumItems(m.items).kcal)} <span className="xs muted">kcal</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {section === 'foods' && (
        <div className="card flush">
          <div className="card-head">
            <h2>Mis alimentos</h2>
            <button className="btn sm primary" onClick={() => setEditFood('new')}>
              <IconPlus width={18} height={18} /> Nuevo
            </button>
          </div>
          {foods.length === 0 ? (
            <p className="empty">Los alimentos que crees a mano aparecerán aquí.</p>
          ) : (
            <ul className="list">
              {foods.map((f) => (
                <li key={f.id}>
                  <button className="item" onClick={() => setEditFood(f)}>
                    <div className="main-txt">
                      <div className="title">{f.name}</div>
                      <div className="sub">{f.brand ? `${f.brand} · ` : ''}por 100 g · P {fmt(f.per100.protein, 1)} · C {fmt(f.per100.carbs, 1)} · G {fmt(f.per100.fat, 1)}</div>
                    </div>
                    <span className="kcal">{fmt(f.per100.kcal)} <span className="xs muted">kcal</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editRecipe && <RecipeEditor recipe={editRecipe === 'new' ? null : editRecipe} onClose={() => setEditRecipe(null)} />}
      {editMeal && <MealEditor meal={editMeal} onClose={() => setEditMeal(null)} />}
      {editFood && (
        <FoodEditor food={editFood === 'new' ? undefined : editFood} onClose={() => setEditFood(null)} />
      )}
    </>
  )
}

function FoodEditor({ food, onClose }: { food?: Food; onClose: () => void }) {
  const toast = useToast()
  return (
    <FoodForm
      existing={food}
      onClose={onClose}
      onSaved={() => {
        toast('Alimento guardado')
        onClose()
      }}
      actions={
        food && (
          <button
            className="btn sm danger"
            onClick={async () => {
              if (!confirm(`¿Borrar «${food.name}»? Los días ya apuntados no cambian.`)) return
              await remove('food', food.id)
              onClose()
            }}
          >
            Borrar
          </button>
        )
      }
    />
  )
}

function ItemsList({ items, setItems }: { items: Item[]; setItems: (i: Item[]) => void }) {
  if (!items.length) return <p className="empty">Sin ingredientes todavía.</p>
  return (
    <ul className="list">
      {items.map((it, i) => (
        <li key={i} className="row" style={{ padding: '8px 12px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="title" style={{ fontWeight: 600 }}>{it.food.name}</div>
            <div className="xs muted">{fmt(scale(it.food.per100, it.grams).kcal)} kcal</div>
          </div>
          <input
            className="input num"
            style={{ width: 90 }}
            inputMode="decimal"
            aria-label={`Gramos de ${it.food.name}`}
            value={it.grams}
            onChange={(e) => {
              const g = Number(e.target.value.replace(',', '.'))
              setItems(items.map((x, j) => (j === i ? { ...x, grams: Number.isFinite(g) ? g : 0 } : x)))
            }}
          />
          <span className="small muted">g</span>
          <button className="icon-btn" aria-label={`Quitar ${it.food.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
            ×
          </button>
        </li>
      ))}
    </ul>
  )
}

function RecipeEditor({ recipe, onClose }: { recipe: Recipe | null; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(recipe?.name ?? '')
  const [servings, setServings] = useState<number | ''>(recipe?.servings ?? 4)
  const [items, setItems] = useState<Item[]>(recipe?.items ?? [])
  const [picking, setPicking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const snap = recipeSnap({ name, servings: Number(servings) || 1, items })
  const per = scale(snap.per100, snap.servingG ?? 0)
  const total = sumItems(items)

  return (
    <Screen
      title={recipe ? 'Editar receta' : 'Nueva receta'}
      onBack={onClose}
      actions={
        recipe && (
          <button
            className="btn sm danger"
            onClick={async () => {
              if (!confirm(`¿Borrar la receta «${recipe.name}»? Los días ya apuntados no cambian.`)) return
              await remove('recipe', recipe.id)
              onClose()
            }}
          >
            Borrar
          </button>
        )
      }
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return setErr('Ponle un nombre.')
          if (!items.length) return setErr('Añade al menos un ingrediente.')
          await save<Recipe>('recipe', { ...(recipe ?? {}), id: recipe?.id, name: name.trim(), servings: Number(servings) || 1, items: items.filter((i) => i.grams > 0) })
          toast('Receta guardada')
          onClose()
        }}
      >
        <div className="form-grid">
          <label className="field full">
            <span>Nombre</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!recipe} required />
          </label>
          <NumberField label="Raciones" value={servings} onChange={setServings} step="1" min={1} />
          <div className="field">
            <span>Peso total</span>
            <p className="num" style={{ padding: '10px 0' }}>{fmt(items.reduce((s, i) => s + i.grams, 0))} g</p>
          </div>
        </div>
        <section className="card flush">
          <div className="card-head">
            <h3>Ingredientes</h3>
            <button type="button" className="btn sm" onClick={() => setPicking(true)}>
              <IconPlus width={18} height={18} /> Añadir
            </button>
          </div>
          <ItemsList items={items} setItems={setItems} />
        </section>
        <div className="preview" aria-live="polite">
          <div><strong>{fmt(per.kcal)}</strong><span>kcal/ración</span></div>
          <div><strong className="m-protein">{fmt(per.protein, 1)}</strong><span>Prot. g</span></div>
          <div><strong className="m-carbs">{fmt(per.carbs, 1)}</strong><span>Carb. g</span></div>
          <div><strong className="m-fat">{fmt(per.fat, 1)}</strong><span>Grasa g</span></div>
        </div>
        <p className="xs muted">Receta completa: {fmt(total.kcal)} kcal. Si pesas la olla al final, puedes apuntar gramos en lugar de raciones.</p>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary block" type="submit">Guardar receta</button>
      </form>
      {picking && (
        <AddFood
          onClose={() => setPicking(false)}
          onPick={(food, grams) => setItems((cur) => [...cur, { food, grams }])}
        />
      )}
    </Screen>
  )
}

function MealEditor({ meal, onClose }: { meal: SavedMeal; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(meal.name)
  const [items, setItems] = useState<Item[]>(meal.items)
  const [picking, setPicking] = useState(false)
  return (
    <Screen
      title="Comida guardada"
      onBack={onClose}
      actions={
        <button
          className="btn sm danger"
          onClick={async () => {
            if (!confirm(`¿Borrar «${meal.name}»?`)) return
            await remove('meal', meal.id)
            onClose()
          }}
        >
          Borrar
        </button>
      }
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          await save<SavedMeal>('meal', { ...meal, name: name.trim() || meal.name, items: items.filter((i) => i.grams > 0) })
          toast('Comida guardada')
          onClose()
        }}
      >
        <label className="field">
          <span>Nombre</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <section className="card flush">
          <div className="card-head">
            <h3>Alimentos</h3>
            <span className="meal-total">{fmt(sumItems(items).kcal)} kcal</span>
            <button type="button" className="btn sm" onClick={() => setPicking(true)}>
              <IconPlus width={18} height={18} /> Añadir
            </button>
          </div>
          <ItemsList items={items} setItems={setItems} />
        </section>
        <button className="btn primary block" type="submit">Guardar</button>
      </form>
      {picking && <AddFood onClose={() => setPicking(false)} onPick={(food, grams) => setItems((c) => [...c, { food, grams }])} />}
    </Screen>
  )
}
