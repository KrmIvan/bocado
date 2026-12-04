import { useState, type ReactNode } from 'react'
import { save } from '../db'
import { fmt, kcalFromMacros } from '../nutrition'
import type { Food } from '../types'
import { NumberField, Screen } from './common'

type Num = number | ''

export function FoodForm({
  initial,
  existing,
  onClose,
  onSaved,
  actions,
}: {
  actions?: ReactNode
  initial?: { barcode?: string; name?: string; brand?: string }
  existing?: Food
  onClose: () => void
  onSaved: (f: Food) => void
}) {
  const e = existing
  const [name, setName] = useState(e?.name ?? initial?.name ?? '')
  const [brand, setBrand] = useState(e?.brand ?? initial?.brand ?? '')
  const [barcode, setBarcode] = useState(e?.barcode ?? initial?.barcode ?? '')
  const [kcal, setKcal] = useState<Num>(e?.per100.kcal ?? '')
  const [protein, setProtein] = useState<Num>(e?.per100.protein ?? '')
  const [carbs, setCarbs] = useState<Num>(e?.per100.carbs ?? '')
  const [fat, setFat] = useState<Num>(e?.per100.fat ?? '')
  const [fiber, setFiber] = useState<Num>(e?.per100.fiber ?? '')
  const [sugar, setSugar] = useState<Num>(e?.per100.sugar ?? '')
  const [salt, setSalt] = useState<Num>(e?.per100.salt ?? '')
  const [servingG, setServingG] = useState<Num>(e?.servingG ?? '')
  const [servingLabel, setServingLabel] = useState(e?.servingLabel ?? '')
  const [err, setErr] = useState<string | null>(null)

  const macros = { protein: Number(protein) || 0, carbs: Number(carbs) || 0, fat: Number(fat) || 0 }
  const computed = kcalFromMacros(macros)
  const opt = (v: Num) => (v === '' ? undefined : Number(v))

  return (
    <Screen title={e ? 'Editar alimento' : 'Crear alimento'} onBack={onClose} actions={actions}>
      <form
        className="stack"
        onSubmit={async (ev) => {
          ev.preventDefault()
          if (!name.trim()) return setErr('Ponle un nombre.')
          const k = kcal === '' ? computed : Number(kcal)
          if (!(k >= 0) || k > 900) return setErr('Las kcal por 100 g deben estar entre 0 y 900.')
          if (macros.protein + macros.carbs + macros.fat > 100.5) return setErr('Proteína + carbohidratos + grasa no pueden pasar de 100 g por cada 100 g.')
          const f = await save<Food>('food', {
            ...(e ?? {}),
            id: e?.id,
            name: name.trim(),
            brand: brand.trim() || undefined,
            barcode: barcode.replace(/\D/g, '') || undefined,
            per100: { kcal: k, ...macros, fiber: opt(fiber), sugar: opt(sugar), salt: opt(salt) },
            servingG: opt(servingG) || undefined,
            servingLabel: opt(servingG) ? servingLabel.trim() || 'ración' : undefined,
            source: e?.source ?? 'custom',
          })
          onSaved(f)
        }}
      >
        <p className="muted small">Copia los valores de la etiqueta, columna «por 100 g» (o 100 ml).</p>
        <div className="form-grid">
          <label className="field full">
            <span>Nombre</span>
            <input className="input" value={name} onChange={(x) => setName(x.target.value)} required autoFocus={!name} />
          </label>
          <label className="field">
            <span>Marca <span className="hint">opcional</span></span>
            <input className="input" value={brand} onChange={(x) => setBrand(x.target.value)} />
          </label>
          <label className="field">
            <span>Código de barras <span className="hint">opcional</span></span>
            <input className="input num" inputMode="numeric" value={barcode} onChange={(x) => setBarcode(x.target.value)} />
          </label>
          <NumberField
            className="full"
            label="Energía (kcal)"
            hint={kcal === '' && computed > 0 ? `vacío = ${fmt(computed)} calculadas` : 'por 100 g'}
            value={kcal}
            onChange={setKcal}
          />
          <NumberField label="Proteína (g)" value={protein} onChange={setProtein} />
          <NumberField label="Carbohidratos (g)" value={carbs} onChange={setCarbs} />
          <NumberField label="Grasa (g)" value={fat} onChange={setFat} />
          <NumberField label="Fibra (g)" hint="opcional" value={fiber} onChange={setFiber} />
          <NumberField label="Azúcares (g)" hint="opcional" value={sugar} onChange={setSugar} />
          <NumberField label="Sal (g)" hint="opcional" value={salt} onChange={setSalt} />
          <NumberField label="Tamaño de ración (g)" hint="opcional" value={servingG} onChange={setServingG} />
          <label className="field">
            <span>Nombre de la ración</span>
            <input className="input" placeholder="p. ej. 1 yogur, 1 lata" value={servingLabel} onChange={(x) => setServingLabel(x.target.value)} disabled={!servingG} />
          </label>
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary block" type="submit">
          Guardar alimento
        </button>
      </form>
    </Screen>
  )
}
