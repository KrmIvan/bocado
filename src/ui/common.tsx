import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive } from '../db'
import { DEFAULT_PROFILE } from '../store'
import { fmt, macroTargets } from '../nutrition'
import type { Nutr, Profile } from '../types'
import { IconBack, IconClose } from './icons'

export function useProfile(): Profile {
  const p = useLiveQuery(() => db.profile.get('me'), [])
  return alive(p) ? { ...DEFAULT_PROFILE, ...p } : DEFAULT_PROFILE
}

/* ---------- toast ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const t = useRef<ReturnType<typeof setTimeout>>()
  const show = (m: string) => {
    setMsg(m)
    clearTimeout(t.current)
    t.current = setTimeout(() => setMsg(null), 2600)
  }
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg &&
        createPortal(
          <div className="toast" role="status">
            {msg}
          </div>,
          document.body,
        )}
    </ToastCtx.Provider>
  )
}

/* ---------- overlays ---------- */
// Overlays render in their own layer on <body>. Only the top-most one is
// interactive: the app and lower overlays become `inert` (no focus, no clicks,
// hidden from screen readers), and only the top one reacts to Escape.
const stack: HTMLElement[] = []
function refreshInert() {
  const root = document.getElementById('root')
  const top = stack[stack.length - 1]
  const hide = (el: HTMLElement | null | undefined, on: boolean) => {
    if (!el) return
    el.toggleAttribute('inert', on)
    if (on) el.setAttribute('aria-hidden', 'true')
    else el.removeAttribute('aria-hidden')
  }
  hide(root, stack.length > 0)
  for (const el of stack) hide(el, el !== top)
}

function useLayer(onClose: () => void): HTMLElement {
  const [el] = useState(() => {
    const d = document.createElement('div')
    d.className = 'layer'
    return d
  })
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    document.body.appendChild(el)
    stack.push(el)
    refreshInert()
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === el) close.current()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      stack.splice(stack.indexOf(el), 1)
      el.remove()
      refreshInert()
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true })
    }
  }, [el])
  return el
}

/** Bottom sheet on phones, centred dialog on wide screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const layer = useLayer(onClose)
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 style={{ flex: 1 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>,
    layer,
  )
}

/** Full-screen page that slides over the current tab. */
export function Screen({
  title,
  onBack,
  actions,
  children,
}: {
  title: string
  onBack: () => void
  actions?: ReactNode
  children: ReactNode
}) {
  const layer = useLayer(onBack)
  return createPortal(
    <div className="screen" role="dialog" aria-modal="true" aria-label={title}>
      <div className="screen-head">
        <button className="icon-btn" onClick={onBack} aria-label="Volver">
          <IconBack />
        </button>
        <h2 style={{ flex: 1 }}>{title}</h2>
        {actions}
      </div>
      <div className="screen-body">{children}</div>
    </div>,
    layer,
  )
}

/* ---------- summary widgets ---------- */
export function Ring({ eaten, target }: { eaten: number; target: number }) {
  const r = 88
  const c = 2 * Math.PI * r
  const pct = target > 0 ? Math.min(1, eaten / target) : 0
  const left = Math.round(target - eaten)
  const over = left < 0
  return (
    <div className="ring" role="img" aria-label={`${fmt(eaten)} de ${fmt(target)} kcal`}>
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--ring-track)" strokeWidth="14" />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke={over ? 'var(--danger)' : 'var(--accent)'}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          style={{ transition: 'stroke-dasharray 300ms' }}
        />
      </svg>
      <div className="center">
        <span className={`big num ${over ? 'over' : ''}`}>{fmt(Math.abs(left))}</span>
        <span className="small muted">{over ? 'kcal de más' : 'kcal restantes'}</span>
      </div>
    </div>
  )
}

export function MacroBars({ total, profile }: { total: Nutr; profile: Profile }) {
  const t = macroTargets(profile)
  const rows = [
    { key: 'protein', label: 'Proteína', v: total.protein, goal: t.protein },
    { key: 'carbs', label: 'Carbohidratos', v: total.carbs, goal: t.carbs },
    { key: 'fat', label: 'Grasa', v: total.fat, goal: t.fat },
  ]
  return (
    <div className="macros">
      {rows.map((m) => (
        <div className="macro" key={m.key}>
          <span className={`name m-${m.key}`}>{m.label}</span>
          <div className={`bar m-${m.key}`} aria-hidden>
            <i style={{ width: `${Math.min(100, (m.v / Math.max(1, m.goal)) * 100)}%` }} />
          </div>
          <span className="xs muted num">
            {fmt(m.v)} / {fmt(m.goal)} g
          </span>
        </div>
      ))}
    </div>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  step = 'any',
  min = 0,
  hint,
  ...rest
}: {
  label: string
  value: number | ''
  onChange: (v: number | '') => void
  step?: string
  min?: number
  hint?: string
  className?: string
  autoFocus?: boolean
  required?: boolean
}) {
  return (
    <label className={`field ${rest.className ?? ''}`}>
      <span>
        {label} {hint && <span className="hint">{hint}</span>}
      </span>
      <input
        className="input num"
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={value}
        autoFocus={rest.autoFocus}
        required={rest.required}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
    </label>
  )
}
