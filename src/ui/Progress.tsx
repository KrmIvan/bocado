import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive, remove } from '../db'
import { dayKey, lastDays, parseDay } from '../dates'
import { fmt, scale } from '../nutrition'
import { logWeight } from '../store'
import type { WeightEntry } from '../types'
import { useProfile, useToast } from './common'

const RANGES = [
  [30, '1 mes'],
  [90, '3 meses'],
  [365, '1 año'],
] as const

export function Progress() {
  const profile = useProfile()
  const toast = useToast()
  const [range, setRange] = useState<number>(90)
  const [kg, setKg] = useState('')
  const [date, setDate] = useState(dayKey())
  const weights = useLiveQuery(async () => (await db.weights.orderBy('date').toArray()).filter(alive), []) ?? []
  const days14 = lastDays(14)
  const diary = useLiveQuery(async () => (await db.diary.where('date').between(days14[0], days14[13], true, true).toArray()).filter(alive), [days14[0]]) ?? []

  const kcalByDay = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of diary) m.set(e.date, (m.get(e.date) ?? 0) + scale(e.food.per100, e.grams).kcal)
    return days14.map((d) => ({ d, kcal: m.get(d) ?? 0 }))
  }, [diary, days14])

  const from = lastDays(range)[0]
  const shown = weights.filter((w) => w.date >= from)
  const latest = weights.at(-1)
  const first = shown[0]
  const last7 = kcalByDay.slice(-7).filter((x) => x.kcal > 0)
  const avg7 = last7.length ? last7.reduce((s, x) => s + x.kcal, 0) / last7.length : 0

  return (
    <>
      <header className="page-head">
        <h1>Progreso</h1>
      </header>
      <div className="grid-2">
        <div className="stack sticky">
          <section className="card stack" aria-label="Apuntar peso">
            <h2>Peso</h2>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const v = parseFloat(kg.replace(',', '.'))
                if (!(v > 20 && v < 400)) return toast('Escribe un peso válido en kg')
                await logWeight(Math.round(v * 10) / 10, date)
                setKg('')
                toast('Peso guardado')
              }}
            >
              <div className="form-grid">
                <label className="field">
                  <span>Kg</span>
                  <input className="input big num" inputMode="decimal" placeholder={latest ? fmt(latest.kg, 1) : '70,0'} value={kg} onChange={(e) => setKg(e.target.value)} />
                </label>
                <label className="field">
                  <span>Fecha</span>
                  <input className="input" type="date" value={date} max={dayKey()} onChange={(e) => setDate(e.target.value || dayKey())} />
                </label>
              </div>
              <button className="btn primary block" type="submit" disabled={!kg}>Guardar peso</button>
            </form>
            <div className="stat-row">
              <div>
                <strong>{latest ? fmt(latest.kg, 1) : '—'}</strong>
                <span className="xs muted">Actual (kg)</span>
              </div>
              <div>
                <strong>{latest && first ? `${latest.kg - first.kg > 0 ? '+' : ''}${fmt(latest.kg - first.kg, 1)}` : '—'}</strong>
                <span className="xs muted">Cambio ({RANGES.find((r) => r[0] === range)?.[1]})</span>
              </div>
              <div>
                <strong>{profile.goalWeightKg ? fmt(profile.goalWeightKg, 1) : '—'}</strong>
                <span className="xs muted">Objetivo (kg)</span>
              </div>
            </div>
          </section>
          <section className="card">
            <div className="stat-row">
              <div>
                <strong>{fmt(avg7)}</strong>
                <span className="xs muted">Media kcal (7 días)</span>
              </div>
              <div>
                <strong>{fmt(profile.kcalTarget)}</strong>
                <span className="xs muted">Objetivo diario</span>
              </div>
              <div>
                <strong>{last7.length}/7</strong>
                <span className="xs muted">Días apuntados</span>
              </div>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card stack" aria-label="Evolución del peso">
            <div className="row">
              <h2 style={{ flex: 1 }}>Evolución del peso</h2>
            </div>
            <div className="segmented" role="toolbar" aria-label="Periodo">
              {RANGES.map(([d, l]) => (
                <button key={d} aria-pressed={range === d} onClick={() => setRange(d)}>
                  {l}
                </button>
              ))}
            </div>
            <WeightChart data={shown} goal={profile.goalWeightKg} from={from} />
          </section>
          <section className="card stack" aria-label="Calorías de los últimos 14 días">
            <h2>Calorías, últimos 14 días</h2>
            <KcalChart data={kcalByDay} target={profile.kcalTarget} />
          </section>
          {weights.length > 0 && (
            <section className="card flush" aria-label="Historial de peso">
              <div className="card-head"><h3>Historial</h3></div>
              <ul className="list">
                {[...weights].reverse().slice(0, 30).map((w) => (
                  <li key={w.id} className="row" style={{ padding: '6px 16px' }}>
                    <span style={{ flex: 1 }}>{parseDay(w.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    <strong className="num">{fmt(w.kg, 1)} kg</strong>
                    <button className="icon-btn" aria-label={`Borrar peso del ${w.date}`} onClick={() => remove('weight', w.id)}>×</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}

const W = 600
const H = 220
const PAD = { l: 40, r: 12, t: 12, b: 26 }

function WeightChart({ data, goal, from }: { data: WeightEntry[]; goal?: number; from: string }) {
  if (data.length === 0) return <p className="empty">Apunta tu peso para ver la gráfica.</p>
  // Start the axis at the first weigh-in when history is shorter than the range.
  const start = data[0].date > from ? data[0].date : from
  const t1 = parseDay(dayKey()).getTime()
  const t0 = Math.min(parseDay(start).getTime(), t1 - 6 * 86_400_000)
  const vals = data.map((d) => d.kg).concat(goal ? [goal] : [])
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  if (hi - lo < 2) {
    lo -= 1
    hi += 1
  }
  const pad = (hi - lo) * 0.1
  lo -= pad
  hi += pad
  const x = (date: string) => PAD.l + ((parseDay(date).getTime() - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad]
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(d.date).toFixed(1)},${y(d.kg).toFixed(1)}`).join(' ')
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Peso: de ${fmt(data[0].kg, 1)} a ${fmt(data.at(-1)!.kg, 1)} kg`}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">{fmt(t, 1)}</text>
        </g>
      ))}
      {goal && <line className="goal" x1={PAD.l} x2={W - PAD.r} y1={y(goal)} y2={y(goal)} />}
      <path className="line" d={path} />
      {data.length <= 60 && data.map((d) => <circle key={d.id} className="dot" cx={x(d.date)} cy={y(d.kg)} r={3.5} />)}
      <text x={PAD.l} y={H - 6}>{new Date(t0).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</text>
      <text x={W - PAD.r} y={H - 6} textAnchor="end">Hoy</text>
    </svg>
  )
}

function KcalChart({ data, target }: { data: { d: string; kcal: number }[]; target: number }) {
  const hi = Math.max(target * 1.25, ...data.map((d) => d.kcal))
  const bw = (W - PAD.l - PAD.r) / data.length
  const y = (v: number) => PAD.t + (1 - v / hi) * (H - PAD.t - PAD.b)
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Calorías por día frente al objetivo">
      {[0, target].map((t) => (
        <text key={t} x={PAD.l - 6} y={y(t) + 4} textAnchor="end">{fmt(t)}</text>
      ))}
      {data.map((d, i) => {
        const h = d.kcal > 0 ? H - PAD.b - y(d.kcal) : 4
        const cls = d.kcal === 0 ? 'bar-empty' : d.kcal > target * 1.05 ? 'bar-over' : 'bar-ok'
        const day = parseDay(d.d)
        return (
          <g key={d.d}>
            <rect className={cls} x={PAD.l + i * bw + bw * 0.18} width={bw * 0.64} y={H - PAD.b - h} height={h} rx={4}>
              <title>{`${day.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}: ${fmt(d.kcal)} kcal`}</title>
            </rect>
            <text x={PAD.l + i * bw + bw / 2} y={H - 8} textAnchor="middle">
              {day.toLocaleDateString('es-ES', { weekday: 'narrow' })}
            </text>
          </g>
        )
      })}
      <line className="goal" x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} />
    </svg>
  )
}
