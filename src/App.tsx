import { useEffect, useState } from 'react'
import { dayKey } from './dates'
import { ToastProvider } from './ui/common'
import { IconBook, IconChart, IconSettings, IconToday } from './ui/icons'
import { Today } from './ui/Today'
import { Progress } from './ui/Progress'
import { Recipes } from './ui/Recipes'
import { Settings } from './ui/Settings'

type Route = 'hoy' | 'progreso' | 'recetas' | 'ajustes'
const ROUTES: { id: Route; label: string; Icon: typeof IconToday }[] = [
  { id: 'hoy', label: 'Diario', Icon: IconToday },
  { id: 'progreso', label: 'Progreso', Icon: IconChart },
  { id: 'recetas', label: 'Recetas', Icon: IconBook },
  { id: 'ajustes', label: 'Ajustes', Icon: IconSettings },
]

function readRoute(): Route {
  const r = location.hash.replace(/^#\/?/, '') as Route
  return ROUTES.some((x) => x.id === r) ? r : 'hoy'
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute())
  const [date, setDate] = useState(dayKey())

  useEffect(() => {
    const h = () => setRoute(readRoute())
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])

  // If the app stays open past midnight, follow "today".
  useEffect(() => {
    let last = dayKey()
    const t = setInterval(() => {
      const now = dayKey()
      if (now !== last) {
        setDate((d) => (d === last ? now : d))
        last = now
      }
    }, 60_000)
    return () => clearInterval(t)
  }, [])

  return (
    <ToastProvider>
      <div className="app">
        <nav className="nav" aria-label="Principal">
          <div className="brand">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" /> Bocado
          </div>
          {ROUTES.map(({ id, label, Icon }) => (
            <a key={id} href={`#/${id}`} aria-current={route === id ? 'page' : undefined}>
              <Icon />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <main className="main">
          {route === 'hoy' && <Today date={date} setDate={setDate} />}
          {route === 'progreso' && <Progress />}
          {route === 'recetas' && <Recipes />}
          {route === 'ajustes' && <Settings />}
        </main>
      </div>
    </ToastProvider>
  )
}
