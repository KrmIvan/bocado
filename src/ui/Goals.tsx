import { useEffect, useRef, useState } from 'react'
import { ACTIVITY_LABEL, fmt, macroTargets, suggestedKcal } from '../nutrition'
import { saveProfile } from '../store'
import type { Activity, GoalKind, Profile } from '../types'
import { NumberField, Sheet, useProfile, useToast } from './common'

type Num = number | ''
type Mode = 'pct' | 'g'

const PRESETS: { label: string; p: number; c: number; f: number }[] = [
  { label: 'Equilibrado', p: 25, c: 45, f: 30 },
  { label: 'Alto en proteína', p: 35, c: 35, f: 30 },
  { label: 'Bajo en carbohidratos', p: 30, c: 20, f: 50 },
]

const n = (v: Num) => (v === '' ? 0 : v)

/** Daily targets the owner sets by hand: kcal, macros (grams or %), goal weight. */
export function GoalsForm({ onSaved }: { onSaved?: () => void }) {
  const saved = useProfile()
  const toast = useToast()
  const [kcal, setKcal] = useState<Num>(saved.kcalTarget)
  const [mode, setMode] = useState<Mode>(saved.macroMode ?? 'pct')
  const [pct, setPct] = useState<[Num, Num, Num]>([saved.proteinPct, saved.carbsPct, saved.fatPct])
  const g0 = macroTargets(saved)
  const [grams, setGrams] = useState<[Num, Num, Num]>([Math.round(g0.protein), Math.round(g0.carbs), Math.round(g0.fat)])
  const [goalWeight, setGoalWeight] = useState<Num>(saved.goalWeightKg ?? '')
  const [err, setErr] = useState<string | null>(null)
  const touched = useRef(false)

  // Follow changes made on another device, but never overwrite what the user is typing.
  useEffect(() => {
    if (touched.current) return
    setKcal(saved.kcalTarget)
    setMode(saved.macroMode ?? 'pct')
    setPct([saved.proteinPct, saved.carbsPct, saved.fatPct])
    const g = macroTargets(saved)
    setGrams([Math.round(g.protein), Math.round(g.carbs), Math.round(g.fat)])
    setGoalWeight(saved.goalWeightKg ?? '')
  }, [saved.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const pctSum = n(pct[0]) + n(pct[1]) + n(pct[2])
  const fromPct = macroTargets({ kcalTarget: n(kcal), proteinPct: n(pct[0]), carbsPct: n(pct[1]), fatPct: n(pct[2]) })
  const gramsKcal = n(grams[0]) * 4 + n(grams[1]) * 4 + n(grams[2]) * 9

  function switchMode(m: Mode) {
    if (m === mode) return
    touched.current = true
    if (m === 'g') setGrams([Math.round(fromPct.protein), Math.round(fromPct.carbs), Math.round(fromPct.fat)])
    else if (gramsKcal > 0) {
      const p = Math.round((n(grams[0]) * 4 * 100) / gramsKcal)
      const f = Math.round((n(grams[2]) * 9 * 100) / gramsKcal)
      setPct([p, 100 - p - f, f])
    }
    setMode(m)
  }

  return (
    <form
      className="stack"
      onInput={() => (touched.current = true)}
      onSubmit={async (e) => {
        e.preventDefault()
        setErr(null)
        const k = n(kcal)
        if (k < 800 || k > 8000) return setErr('Pon unas calorías diarias entre 800 y 8000.')
        if (mode === 'pct' && pctSum !== 100) return setErr(`Los porcentajes suman ${pctSum}. Deben sumar 100.`)
        const next: Profile = {
          ...saved,
          autoKcal: false,
          kcalTarget: Math.round(k),
          macroMode: mode,
          goalWeightKg: goalWeight === '' ? undefined : goalWeight,
        }
        if (mode === 'pct') {
          next.proteinPct = n(pct[0])
          next.carbsPct = n(pct[1])
          next.fatPct = n(pct[2])
        } else {
          next.proteinG = n(grams[0])
          next.carbsG = n(grams[1])
          next.fatG = n(grams[2])
        }
        await saveProfile(next)
        touched.current = false
        toast('Objetivo guardado')
        onSaved?.()
      }}
    >
      <label className="field">
        <span>Calorías diarias</span>
        <input
          className="input big num"
          type="number"
          inputMode="numeric"
          step="10"
          min={0}
          value={kcal}
          onChange={(e) => setKcal(e.target.value === '' ? '' : Number(e.target.value))}
          aria-label="Calorías diarias"
        />
      </label>

      <div className="field">
        <span>Macros</span>
        <div className="segmented" role="toolbar" aria-label="Macros en">
          <button type="button" aria-pressed={mode === 'g'} onClick={() => switchMode('g')}>Gramos</button>
          <button type="button" aria-pressed={mode === 'pct'} onClick={() => switchMode('pct')}>Porcentaje</button>
        </div>
      </div>

      {mode === 'g' ? (
        <>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <NumberField label="Proteína (g)" value={grams[0]} onChange={(v) => setGrams([v, grams[1], grams[2]])} step="1" />
            <NumberField label="Carbos (g)" value={grams[1]} onChange={(v) => setGrams([grams[0], v, grams[2]])} step="1" />
            <NumberField label="Grasa (g)" value={grams[2]} onChange={(v) => setGrams([grams[0], grams[1], v])} step="1" />
          </div>
          <div className="row wrap small">
            <span className="muted">
              Tus macros suman <strong className="num">{fmt(gramsKcal)}</strong> kcal
              {Math.abs(gramsKcal - n(kcal)) > 20 && ` (objetivo ${fmt(n(kcal))})`}.
            </span>
            {Math.abs(gramsKcal - n(kcal)) > 20 && gramsKcal > 0 && (
              <button type="button" className="btn sm ghost" onClick={() => setKcal(Math.round(gramsKcal / 10) * 10)}>
                Usar {fmt(Math.round(gramsKcal / 10) * 10)} kcal
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="row wrap">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.label}
                className="btn sm"
                aria-pressed={pct[0] === p.p && pct[1] === p.c && pct[2] === p.f}
                onClick={() => {
                  touched.current = true
                  setPct([p.p, p.c, p.f])
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <NumberField label="Proteína %" value={pct[0]} onChange={(v) => setPct([v, pct[1], pct[2]])} step="1" />
            <NumberField label="Carbos %" value={pct[1]} onChange={(v) => setPct([pct[0], v, pct[2]])} step="1" />
            <NumberField label="Grasa %" value={pct[2]} onChange={(v) => setPct([pct[0], pct[1], v])} step="1" />
          </div>
          <p className={pctSum === 100 ? 'small muted' : 'error'}>
            {pctSum === 100
              ? `${fmt(fromPct.protein)} g proteína · ${fmt(fromPct.carbs)} g carbohidratos · ${fmt(fromPct.fat)} g grasa`
              : `Los porcentajes suman ${pctSum}. Deben sumar 100.`}
          </p>
        </>
      )}

      <NumberField label="Peso objetivo (kg)" hint="opcional" value={goalWeight} onChange={setGoalWeight} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary block" type="submit">Guardar objetivo</button>
    </form>
  )
}

export function GoalsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Mi objetivo diario" onClose={onClose}>
      <GoalsForm onSaved={onClose} />
    </Sheet>
  )
}

/** Optional helper: suggests kcal from body data. Never changes the target unless asked. */
export function CalculatorCard() {
  const saved = useProfile()
  const toast = useToast()
  const [p, setP] = useState<Profile>(saved)
  const touched = useRef(false)
  useEffect(() => {
    if (!touched.current) setP(saved)
  }, [saved.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    touched.current = true
    setP((x) => ({ ...x, [k]: v }))
  }
  const valid = p.heightCm > 100 && p.weightKg > 25 && p.birthYear > 1900
  const suggested = valid ? suggestedKcal(p) : 0

  async function store(useIt: boolean) {
    const base = { ...saved, sex: p.sex, birthYear: p.birthYear, heightCm: p.heightCm, weightKg: p.weightKg, activity: p.activity, goal: p.goal, autoKcal: false }
    await saveProfile(useIt ? { ...base, kcalTarget: suggested } : base)
    touched.current = false
    toast(useIt ? `Objetivo: ${fmt(suggested)} kcal` : 'Datos guardados')
  }

  return (
    <section className="card stack" aria-label="Calculadora de calorías">
      <div>
        <h2>Calculadora</h2>
        <p className="small muted">Opcional. Te sugiere unas calorías según tus datos; tu objetivo solo cambia si pulsas «Usar».</p>
      </div>
      <div className="form-grid">
        <label className="field">
          <span>Sexo</span>
          <select className="input" value={p.sex} onChange={(e) => set('sex', e.target.value as Profile['sex'])}>
            <option value="male">Hombre</option>
            <option value="female">Mujer</option>
          </select>
        </label>
        <NumberField label="Año de nacimiento" value={p.birthYear} onChange={(v) => set('birthYear', Number(v) || 0)} step="1" min={1900} />
        <NumberField label="Altura (cm)" value={p.heightCm} onChange={(v) => set('heightCm', Number(v) || 0)} />
        <NumberField label="Peso (kg)" value={p.weightKg} onChange={(v) => set('weightKg', Number(v) || 0)} />
        <label className="field full">
          <span>Actividad</span>
          <select className="input" value={p.activity} onChange={(e) => set('activity', e.target.value as Activity)}>
            {(Object.keys(ACTIVITY_LABEL) as Activity[]).map((a) => (
              <option key={a} value={a}>{ACTIVITY_LABEL[a]}</option>
            ))}
          </select>
        </label>
        <label className="field full">
          <span>Quiero</span>
          <select className="input" value={p.goal} onChange={(e) => set('goal', e.target.value as GoalKind)}>
            <option value="lose">Perder peso (−500 kcal/día)</option>
            <option value="maintain">Mantener</option>
            <option value="gain">Ganar peso (+300 kcal/día)</option>
          </select>
        </label>
      </div>
      <p>
        Sugerido: <strong className="num">{valid ? `${fmt(suggested)} kcal` : '—'}</strong>{' '}
        <span className="xs muted">(Mifflin-St Jeor, orientativo)</span>
      </p>
      <div className="row wrap">
        <button className="btn primary" disabled={!valid} onClick={() => store(true)}>
          Usar {valid ? fmt(suggested) : ''} kcal como objetivo
        </button>
        <button className="btn ghost" onClick={() => store(false)}>Solo guardar datos</button>
      </div>
    </section>
  )
}
