import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { startAutoSync } from './sync'
import { db } from './db'
import './styles.css'

const theme = localStorage.getItem('bocado.theme')
if (theme) document.documentElement.setAttribute('data-theme', theme)

// Ask the browser to keep our data even when storage is tight.
void navigator.storage?.persist?.()
void db.open()

registerSW({ immediate: true })
startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
