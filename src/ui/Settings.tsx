import { useEffect, useState } from 'react'
import { exportAll, importAll } from '../store'
import { getConfig, onSyncState, setConfig, signIn, signOut, syncNow, syncState, type SyncState } from '../sync'
import { useToast } from './common'
import { IconSync } from './icons'
import { CalculatorCard, GoalsForm } from './Goals'

export function Settings() {
  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>
      <div className="grid-2">
        <div className="stack">
          <GoalsCard />
          <CalculatorCard />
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

function GoalsCard() {
  return (
    <section className="card stack" aria-label="Mi objetivo diario">
      <h2>Mi objetivo diario</h2>
      <GoalsForm />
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
  // Connection baked into the build: nothing to configure, just log in.
  const builtIn = !!import.meta.env.VITE_SUPABASE_URL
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
        Inicia sesión con tu cuenta para tener los mismos datos en el móvil y en el PC. Sin sesión, todo se guarda solo en este dispositivo.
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
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              await signIn(email, password)
              setPassword('')
              toast('Sesión iniciada')
            })
          }}
        >
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </label>
          <button className="btn primary block" type="submit" disabled={busy || !email || password.length < 6}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      )}
      {msg && <p className="small" role="alert">{msg}</p>}
      {!editCfg && !builtIn && (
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
