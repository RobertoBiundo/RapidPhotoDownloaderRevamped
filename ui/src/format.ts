import type { Day, MediaItem } from './types'

export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${Math.round(bytes / 1e6)} MB`
}

export const folderName = (path: string) => path.split(/[/\\]/).filter(Boolean).at(-1) ?? path

export function formatTimeLeft(seconds: number): string {
  const whole = Math.ceil(seconds)
  return whole < 60 ? `About ${whole} s left` : `About ${Math.ceil(whole / 60)} min left`
}

export function formatDay(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatImported({ importedAt, importedOnly }: MediaItem): string {
  const date = new Date(importedAt!)
  const when =
    date.toDateString() === new Date().toDateString()
      ? 'today'
      : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return importedOnly ? `${importedOnly} imported ${when}` : `Imported ${when}`
}

export function formatCount(items: MediaItem[]): string {
  return items.length === 1 ? '1 file' : `${items.length} files`
}

const timeRange = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function formatTimes(items: MediaItem[]): string {
  return timeRange.formatRange(new Date(items.at(-1)!.capturedAt), new Date(items[0].capturedAt))
}

// Numbers the photo session of every file: a break longer than the gap starts a new one.
// Items are newest first.
export function numberSessions(items: MediaItem[], gapMinutes: number): Map<number, number> {
  const sessions = new Map<number, number>()
  let session = 0
  let previous = 0
  for (const item of items) {
    const time = Date.parse(item.capturedAt)
    if (previous - time > gapMinutes * 60_000) session++
    sessions.set(item.id, session)
    previous = time
  }
  return sessions
}

// A session running past midnight is split between its two days.
export function groupByDay(items: MediaItem[], sessionOf: ReadonlyMap<number, number>): Day[] {
  const days: Day[] = []
  for (const item of items) {
    const key = item.capturedAt.slice(0, 10)
    if (days.at(-1)?.key !== key) days.push({ key, items: [], sessions: [] })
    const day = days[days.length - 1]
    if (sessionOf.get(day.items.at(-1)?.id ?? -1) !== sessionOf.get(item.id)) day.sessions.push([])
    day.items.push(item)
    day.sessions[day.sessions.length - 1].push(item)
  }
  return days
}
