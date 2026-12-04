/** Local calendar day as YYYY-MM-DD (never UTC, so a late dinner stays on its day). */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function shiftDay(key: string, days: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + days)
  return dayKey(d)
}

export function dayLabel(key: string, today = dayKey()): string {
  if (key === today) return 'Hoy'
  if (key === shiftDay(today, -1)) return 'Ayer'
  if (key === shiftDay(today, 1)) return 'Mañana'
  return parseDay(key).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function lastDays(n: number, end = dayKey()): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) out.push(shiftDay(end, -i))
  return out
}
