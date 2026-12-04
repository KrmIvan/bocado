import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive } from '../db'
import { dayKey, dayLabel, shiftDay } from '../dates'
import { fmt, scale, sumItems, ZERO } from '../nutrition'
import { copyDay, copyMeal, deleteEntry, saveMealFrom, updateEntry } from '../store'
import { MEALS, MEAL_LABEL, type DiaryEntry, type MealKey } from '../types'
import { MacroBars, Ring, Sheet, useProfile, useToast, NumberField } from './common'
import { IconBack, IconMore, IconNext, IconPlus } from './icons'
import { AddFood } from './AddFood'
import { GoalsSheet } from './Goals'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const profile = useProfile()
  const toast = useToast()
  const entries = useLiveQuery(async () => (await db.diary.where('date').equals(date).toArray()).filter(alive), [date]) ?? []
  const [adding, setAdding] = useState<MealKey | null>(null)
  const [editing, setEditing] = useState<DiaryEntry | null>(null)
  const [menu, setMenu] = useState<MealKey | null>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const [goals, setGoals] = useState(false)

  const total = entries.length ? sumItems(entries) : ZERO
  const today = dayKey()

  async function copyFromYesterday(meal: MealKey) {
    setMenu(null)
    const n = await copyMeal(shiftDay(date, -1), date, meal)
    toast(n ? `${n} alimento${n > 1 ? 's' : ''} copiado${n > 1 ? 's' : ''} de ayer` : 'Ayer no había nada en esta comida')
  }

  async function saveAsMeal(meal: MealKey) {
    setMenu(null)
    const items = entries.filter((e) => e.meal === meal)
    if (!items.length) return toast('No hay nada que guardar')
    const name = prompt('Nombre de la comida guardada', `${MEAL_LABEL[meal]} habitual`)
    if (!name?.trim()) return
    await saveMealFrom(
      name.trim(),
      items.map((e) => ({ food: e.food, grams: e.grams })),
    )
    toast('Comida guardada. La encontrarás al añadir alimentos.')
  }

  return (
    <>
      <header className="page-head">
        <div className="day-switch" style={{ flex: 1 }}>
          <button className="icon-btn" aria-label="Día anterior" onClick={() => setDate(shiftDay(date, -1))}>
            <IconBack />
          </button>
          <button
            className="label"
            aria-label={`Elegir fecha (${dayLabel(date, today)})`}
            onClick={() => {
              const el = dateInput.current
              if (!el) return
              try {
                el.showPicker()
              } catch {
                el.focus()
              }
            }}
          >
            {dayLabel(date, today)}
          </button>
          <input
            ref={dateInput}
            type="date"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <button className="icon-btn" aria-label="Día siguiente" onClick={() => setDate(shiftDay(date, 1))}>
            <IconNext />
          </button>
        </div>
        {date !== today && (
          <button className="btn sm ghost" onClick={() => setDate(today)}>
            Hoy
          </button>
        )}
      </header>

      <div className="grid-2">
        <section className="card sticky" aria-label="Resumen del día">
          <div className="summary">
            <Ring eaten={total.kcal} target={profile.kcalTarget} />
            <div className="kcal-line">
              <button className="goal-btn" onClick={() => setGoals(true)} aria-label={`Objetivo ${fmt(profile.kcalTarget)} kcal. Cambiar objetivo`}>
                <strong className="num">{fmt(profile.kcalTarget)}</strong>
                <span className="xs muted">Objetivo ✎</span>
              </button>
              <div>
                <strong className="num">{fmt(total.kcal)}</strong>
                <span className="xs muted">Comido</span>
              </div>
            </div>
            <MacroBars total={total} profile={profile} />
          </div>
        </section>

        <div className="stack">
          {MEALS.map((meal) => {
            const list = entries.filter((e) => e.meal === meal).sort((a, b) => a.updatedAt - b.updatedAt)
            const kcal = list.reduce((s, e) => s + scale(e.food.per100, e.grams).kcal, 0)
            return (
              <section className="card flush rel" key={meal} aria-label={MEAL_LABEL[meal]}>
                <div className="card-head">
                  <h3>{MEAL_LABEL[meal]}</h3>
                  {list.length > 0 && <span className="meal-total">{fmt(kcal)} kcal</span>}
                  <button className="icon-btn" aria-label={`Opciones de ${MEAL_LABEL[meal]}`} aria-haspopup="menu" onClick={() => setMenu(menu === meal ? null : meal)}>
                    <IconMore />
                  </button>
                  <button className="icon-btn add-btn" aria-label={`Añadir a ${MEAL_LABEL[meal]}`} onClick={() => setAdding(meal)}>
                    <IconPlus />
                  </button>
                </div>
                {menu === meal && (
                  <div className="menu" role="menu">
                    <button role="menuitem" onClick={() => copyFromYesterday(meal)}>Copiar de ayer</button>
                    <button role="menuitem" onClick={() => saveAsMeal(meal)}>Guardar como comida</button>
                  </div>
                )}
                {list.length > 0 && (
                  <ul className="list">
                    {list.map((e) => {
                      const n = scale(e.food.per100, e.grams)
                      return (
                        <li key={e.id}>
                          <button className="item" onClick={() => setEditing(e)}>
                            <div className="main-txt">
                              <div className="title">{e.food.name}</div>
                              <div className="sub">
                                {portionText(e.grams, e.food.servingG, e.food.servingLabel)}
                                {e.food.brand ? ` · ${e.food.brand}` : ''} · P {fmt(n.protein)} · C {fmt(n.carbs)} · G {fmt(n.fat)}
                              </div>
                            </div>
                            <span className="kcal">{fmt(n.kcal)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
          {entries.length === 0 && (
            <div className="empty">
              <p>Nada apuntado {date === today ? 'hoy' : 'este día'}. Pulsa + en una comida para empezar.</p>
              <button
                className="btn sm ghost"
                style={{ marginTop: 8 }}
                onClick={async () => {
                  const n = await copyDay(shiftDay(date, -1), date)
                  toast(n ? `Copiado el día anterior (${n})` : 'El día anterior está vacío')
                }}
              >
                Copiar el día anterior entero
              </button>
            </div>
          )}
        </div>
      </div>

      {adding && <AddFood date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
      {goals && <GoalsSheet onClose={() => setGoals(false)} />}
    </>
  )
}

export function portionText(grams: number, servingG?: number, servingLabel?: string): string {
  if (servingG && servingLabel) {
    const n = grams / servingG
    if (Math.abs(n - Math.round(n * 4) / 4) < 0.01) return `${fmt(n, 2)} ${servingLabel} (${fmt(grams)} g)`
  }
  return `${fmt(grams)} g`
}

function EntrySheet({ entry, onClose }: { entry: DiaryEntry; onClose: () => void }) {
  const [grams, setGrams] = useState<number | ''>(entry.grams)
  const [meal, setMeal] = useState<MealKey>(entry.meal)
  const n = scale(entry.food.per100, Number(grams) || 0)
  return (
    <Sheet title={entry.food.name} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!grams || grams <= 0) return
          await updateEntry(entry, { grams: Number(grams), meal })
          onClose()
        }}
      >
        <div className="form-grid">
          <NumberField label="Cantidad" hint="g" value={grams} onChange={setGrams} autoFocus />
          <label className="field">
            <span>Comida</span>
            <select className="input" value={meal} onChange={(e) => setMeal(e.target.value as MealKey)}>
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {MEAL_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {entry.food.servingG && (
          <div className="row wrap">
            {[0.5, 1, 2].map((k) => (
              <button type="button" key={k} className="btn sm" onClick={() => setGrams(Math.round(entry.food.servingG! * k))}>
                {fmt(k, 1)} {entry.food.servingLabel ?? 'ración'}
              </button>
            ))}
          </div>
        )}
        <div className="preview">
          <div><strong>{fmt(n.kcal)}</strong><span>kcal</span></div>
          <div><strong className="m-protein">{fmt(n.protein, 1)}</strong><span>Prot.</span></div>
          <div><strong className="m-carbs">{fmt(n.carbs, 1)}</strong><span>Carb.</span></div>
          <div><strong className="m-fat">{fmt(n.fat, 1)}</strong><span>Grasa</span></div>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              await deleteEntry(entry.id)
              onClose()
            }}
          >
            Quitar
          </button>
          <span className="spacer" />
          <button className="btn primary" type="submit" disabled={!grams || Number(grams) <= 0}>
            Guardar
          </button>
        </div>
      </form>
    </Sheet>
  )
}
