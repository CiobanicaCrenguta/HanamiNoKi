/** The server's clock; tests replace `clock.now`. */
export const clock = {now: (): number => Date.now()}

const DAY = 86_400_000

/** UTC calendar day, YYYY-MM-DD. */
export const dayKey = (ms: number = clock.now()): string =>
  new Date(ms).toISOString().slice(0, 10)

/** Days since 1970-01-01 UTC. */
export const dayNum = (day: string): number =>
  Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY)

export const dayFromNum = (n: number): string => dayKey(n * DAY)

/** The daily seed, as the client computes it: YYYYMMDD. */
export const daySeed = (day: string): number => Number(day.replaceAll('-', ''))

/** UTC weekday, Sunday = 0. */
export const weekday = (day: string): number =>
  new Date(`${day}T00:00:00Z`).getUTCDay()

/** ISO week, e.g. 2026-W49 (weeks start Monday, UTC). */
export function isoWeek(ms: number = clock.now()): string {
  const d = new Date(ms)
  const t = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  )
  const dow = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - dow)
  const y = t.getUTCFullYear()
  const week = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / DAY + 1) / 7)
  return `${y}-W${String(week).padStart(2, '0')}`
}
