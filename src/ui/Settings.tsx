import { useEffect, useState } from 'react'
import { ACTIVITY_LABEL, fmt, macroTargets, suggestedKcal } from '../nutrition'
import { exportAll, importAll, saveProfile } from '../store'
import { getConfig, onSyncState, setConfig, signIn, signOut, signUp, syncNow, syncState, type SyncState } from '../sync'
import type { Activity, GoalKind, Profile } from '../types'
import { NumberField, useProfile, useToast } from './common'
import { IconSync } from './icons'

export function Settings() {
  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>
      <div className="grid-2">
        <div className="stack">
          <ProfileCard />
        </div>
        <div className="stack">
          <AccountCard />
          <BackupCard />
          <AppearanceCard />
          <AboutCard />
        </div>
      </div>
    </>
  )
}

function ProfileCard() {
  const saved = useProfile()
  const toast = useToast()
  const [p, setP] = useState<Profile>(saved)
  useEffect(() => setP(saved), [saved.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }))
  const suggested = suggestedKcal(p)
  const kcal = p.autoKcal ? suggested : p.kcalTarget
  const pctSum = p.proteinPct + p.carbsPct + p.fatPct
  const g = macroTargets({ ...p, kcalTarget: kcal })

  return (
    <section className="card stack" aria-label="Perfil y objetivos">
      <h2>Perfil y objetivos</h2>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (pctSum !== 100) return toast('Los porcentajes de macros deben sumar 100')
          await saveProfile({ ...p, kcalTarget: kcal })
          toast('Objetivos guardados')
        }}
      >
        <div className="form-grid">
          <label className="field">
            <span>Sexo</span>
            <select className="input" value={p.sex} onChange={(e) => set('sex', e.target.value as Profile['sex'])}>
              <option value="male">Hombre</option>
              <option value="female">Mujer</option>
            </select>
          </label>
          <NumberField label="Año de nacimiento" value={p.birthYear} onChange={(v) => set('birthYear', Number(v) || 1990)} step="1" min={1900} />
          <NumberField label="Altura (cm)" value={p.heightCm} onChange={(v) => set('heightCm', Number(v) || 0)} />
          <NumberField label="Peso actual (kg)" value={p.weightKg} onChange={(v) => set('weightKg', Number(v) || 0)} />
          <label className="field full">
            <span>Actividad</span>
            <select className="input" value={p.activity} onChange={(e) => set('activity', e.target.value as Activity)}>
              {(Object.keys(ACTIVITY_LABEL) as Activity[]).map((a) => (
                <option key={a} value={a}>{ACTIVITY_LABEL[a]}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Objetivo</span>
            <select className="input" value={p.goal} onChange={(e) => set('goal', e.target.value as GoalKind)}>
              <option value="lose">Perder peso (−500 kcal)</option>
              <option value="maintain">Mantener</option>
              <option value="gain">Ganar peso (+300 kcal)</option>
            </select>
          </label>
          <NumberField label="Peso objetivo (kg)" hint="opcional" value={p.goalWeightKg ?? ''} onChange={(v) => set('goalWeightKg', v === '' ? undefined : Number(v))} />
        </div>

        <hr className="divider" />
        <label className="row" style={{ gap: 10 }}>
          <input type="checkbox" checked={p.autoKcal} onChange={(e) => set('autoKcal', e.target.checked)} style={{ width: 20, height: 20 }} />
          <span>Calcular calorías automáticamente <span className="muted small">(Mifflin-St Jeor: {fmt(suggested)} kcal)</span></span>
        </label>
        {!p.autoKcal && <NumberField label="Calorías diarias" value={p.kcalTarget} onChange={(v) => set('kcalTarget', Number(v) || 0)} step="10" />}

        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <NumberField label="Proteína %" value={p.proteinPct} onChange={(v) => set('proteinPct', Number(v) || 0)} step="1" />
          <NumberField label="Carbs %" value={p.carbsPct} onChange={(v) => set('carbsPct', Number(v) || 0)} step="1" />
          <NumberField label="Grasa %" value={p.fatPct} onChange={(v) => set('fatPct', Number(v) || 0)} step="1" />
        </div>
        <p className={pctSum === 100 ? 'small muted' : 'error'}>
          {pctSum === 100
            ? `${fmt(kcal)} kcal: ${fmt(g.protein)} g proteína · ${fmt(g.carbs)} g carbohidratos · ${fmt(g.fat)} g grasa`
            : `Los porcentajes suman ${pctSum}. Deben sumar 100.`}
        </p>
        <button className="btn primary block" type="submit">Guardar objetivos</button>
      </form>
    </section>
  )
}

function useSync(): SyncState {
  const [s, setS] = useState(syncState())
  useEffect(() => onSyncState(setS), [])
  return s
}

function AccountCard() {
  const toast = useToast()
  const s = useSync()
  const [cfg, setCfg] = useState(getConfig() ?? { url: '', key: '' })
  const [editCfg, setEditCfg] = useState(!getConfig())
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const signedIn = s.status === 'idle' || s.status === 'syncing' || (s.status === 'error' && !!s.email)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card stack" aria-label="Cuenta y sincronización">
      <div className="row">
        <h2 style={{ flex: 1 }}>Cuenta y sincronización</h2>
        {signedIn && (
          <button className="icon-btn" aria-label="Sincronizar ahora" onClick={() => void syncNow()} disabled={s.status === 'syncing'}>
            <IconSync />
          </button>
        )}
      </div>
      <p className="small muted">
        Sin cuenta, todo se guarda solo en este dispositivo. Con una cuenta (gratis, en tu propio proyecto de Supabase) el móvil y el PC comparten los datos.
      </p>

      {editCfg ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (!/^https:\/\/.+/.test(cfg.url) || cfg.key.length < 20) return setMsg('Revisa la URL (https://…supabase.co) y la clave anon/publishable.')
            setConfig(cfg)
            setEditCfg(false)
            setMsg(null)
            void syncNow()
          }}
        >
          <label className="field">
            <span>URL del proyecto</span>
            <input className="input" placeholder="https://xxxx.supabase.co" value={cfg.url} onChange={(e) => setCfg({ ...cfg, url: e.target.value })} autoComplete="off" />
          </label>
          <label className="field">
            <span>Clave pública (anon / publishable)</span>
            <input className="input" value={cfg.key} onChange={(e) => setCfg({ ...cfg, key: e.target.value })} autoComplete="off" />
          </label>
          <p className="xs muted">Supabase › Project Settings › API. Nunca pegues aquí la clave «service_role» ni «secret».</p>
          <button className="btn" type="submit">Guardar conexión</button>
        </form>
      ) : signedIn ? (
        <div className="stack">
          <p>
            Conectado como <strong>{'email' in s ? s.email : ''}</strong>
          </p>
          <p className="small muted" role="status">
            {s.status === 'syncing' && 'Sincronizando…'}
            {s.status === 'idle' && `Sincronizado${s.lastSync ? ' a las ' + new Date(s.lastSync).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''}`}
            {s.status === 'error' && <span className="error">{s.message}</span>}
          </p>
          <button className="btn danger" onClick={() => run(signOut)} disabled={busy}>Cerrar sesión</button>
        </div>
      ) : (
        <form className="stack" onSubmit={(e) => e.preventDefault()}>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </label>
          <div className="row">
            <button
              className="btn primary"
              disabled={busy || !email || password.length < 6}
              onClick={() => run(async () => { await signIn(email, password); toast('Sesión iniciada') })}
            >
              Entrar
            </button>
            <button
              className="btn"
              disabled={busy || !email || password.length < 6}
              onClick={() =>
                run(async () => {
                  const r = await signUp(email, password)
                  setMsg(r === 'confirm-email' ? 'Cuenta creada. Abre el enlace que te ha llegado por email y luego pulsa Entrar.' : null)
                })
              }
            >
              Crear cuenta
            </button>
          </div>
        </form>
      )}
      {msg && <p className="small" role="alert">{msg}</p>}
      {!editCfg && (
        <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setEditCfg(true)}>
          Cambiar proyecto de Supabase
        </button>
      )}
    </section>
  )
}

function BackupCard() {
  const toast = useToast()
  return (
    <section className="card stack" aria-label="Copia de seguridad">
      <h2>Copia de seguridad</h2>
      <p className="small muted">Descarga todos tus datos en un archivo, o recupéralos desde uno.</p>
      <div className="row wrap">
        <button
          className="btn"
          onClick={async () => {
            const blob = new Blob([await exportAll()], { type: 'application/json' })
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = `bocado-${new Date().toISOString().slice(0, 10)}.json`
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 1000)
          }}
        >
          Exportar
        </button>
        <label className="btn">
          Importar
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const n = await importAll(await f.text())
                toast(`Importados ${n} registros`)
                void syncNow()
              } catch (err) {
                toast((err as Error).message)
              }
            }}
          />
        </label>
      </div>
    </section>
  )
}

function AppearanceCard() {
  const [theme, setTheme] = useState(localStorage.getItem('bocado.theme') ?? 'system')
  useEffect(() => {
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme')
      localStorage.removeItem('bocado.theme')
    } else {
      document.documentElement.setAttribute('data-theme', theme)
      localStorage.setItem('bocado.theme', theme)
    }
  }, [theme])
  return (
    <section className="card stack" aria-label="Apariencia">
      <h2>Apariencia</h2>
      <div className="segmented" role="toolbar" aria-label="Tema">
        {[
          ['system', 'Sistema'],
          ['light', 'Claro'],
          ['dark', 'Oscuro'],
        ].map(([k, l]) => (
          <button key={k} aria-pressed={theme === k} onClick={() => setTheme(k)}>{l}</button>
        ))}
      </div>
    </section>
  )
}

function AboutCard() {
  return (
    <section className="card stack" aria-label="Acerca de">
      <h2>Acerca de Bocado</h2>
      <p className="small muted">
        Gratis, sin anuncios y sin suscripciones. Los datos de productos envasados vienen de{' '}
        <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, una base de datos abierta
        (licencia ODbL) hecha por voluntarios: revisa la etiqueta si algo no cuadra. Los alimentos básicos usan valores
        aproximados de tablas públicas de composición (USDA, BEDCA).
      </p>
      <p className="xs muted">Las calorías sugeridas son una estimación orientativa, no un consejo médico.</p>
    </section>
  )
}
