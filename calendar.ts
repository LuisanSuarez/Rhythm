import {
  Activity,
  Bike,
  BookOpen,
  BriefcaseBusiness,
  Cake,
  Camera,
  CodeXml,
  Coffee,
  Dumbbell,
  Film,
  Flower2,
  Footprints,
  Gamepad2,
  Headphones,
  Heart,
  Laptop,
  Layers,
  Music,
  Palette,
  PenTool,
  Phone,
  Plane,
  ShoppingBag,
  Sun,
  Trees,
  Users,
  Utensils,
  Video,
  Wine,
} from 'lucide-react'

export const icons = {
  Video,
  PenTool,
  Coffee,
  Dumbbell,
  BookOpen,
  Headphones,
  Utensils,
  Users,
  Flower2,
  ShoppingBag,
  Laptop,
  Trees,
  Film,
  Bike,
  Wine,
  Palette,
  BriefcaseBusiness,
  Layers,
  Footprints,
  CodeXml,
  Heart,
  Cake,
  Sun,
  Plane,
  Phone,
  Gamepad2,
  Camera,
  Music,
  Activity,
}
export type IconName = keyof typeof icons | ''
export const palette = {
  Iris: '#7567ed',
  Rose: '#f07195',
  Mint: '#29b68b',
  Apricot: '#f59a3b',
  Sky: '#4c9bec',
  Coral: '#ed7058',
  Violet: '#b569e3',
  Lime: '#85b143',
  Slate: '#7e8caa',
}
export type Color = keyof typeof palette
export type Calendar = { id: string; name: string; color: Color; hidden?: boolean }
export type Slot = { start: number; end: number }
export type Entry = {
  id: string
  title: string
  day: number
  days: number
  start: number
  end: number
  calendar: string
  extraCategories?: string[]
  icon: IconName
  notes?: string
  // Offsets move with the event when it is dragged to another day.
  overrides?: Record<number, Slot>
}
export function categoryIds(event: Entry) {
  return [event.calendar, ...(event.extraCategories ?? [])]
}

export function removeCategory(event: Entry, removed: string, fallback: string): Entry {
  const [calendar = fallback, ...extraCategories] = categoryIds(event).filter((id) => id !== removed)
  return { ...event, calendar, extraCategories }
}

export type Data = {
  calendars: Calendar[]
  events: Entry[]
  military: boolean
  weekStart?: number
  dayHours?: Slot
}
export const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const days = dayNames.map((name) => name.slice(0, 3))
export const DEFAULT_WEEK_START = 1
export const weekOrder = (first = DEFAULT_WEEK_START) => days.map((_, i) => weekday(first + i))
export const defaultHours: Slot = { start: 7 * 60, end: 22 * 60 }
export function withinHours(time: Slot, hours: Slot) {
  const start = Math.max(time.start, hours.start)
  const end = Math.min(time.end, hours.end)
  return start < end ? { start, end } : null
}
export const uid = () => crypto.randomUUID()
export const pad = (v: number) => String(v).padStart(2, '0')
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export function clock(m: number, military: boolean, short = false, omitPeriod = false) {
  const h = Math.floor(m / 60)
  const mins = short && m % 60 === 0 ? '' : ':' + pad(m % 60)
  if (military) return pad(h % 24) + ':' + pad(m % 60)
  return (h % 12 || 12) + mins + (omitPeriod ? '' : h >= 12 && h < 24 ? ' PM' : ' AM')
}
export function range(e: Slot, military: boolean) {
  const same = Math.floor(e.start / 720) === Math.floor(e.end / 720)
  return clock(e.start, military, false, same) + ' – ' + clock(e.end, military)
}
export function initialData(): Data {
  const calendars: Calendar[] = [
    { id: 'work', name: 'Work', color: 'Iris' },
    { id: 'personal', name: 'Personal', color: 'Rose' },
    { id: 'health', name: 'Health', color: 'Mint' },
    { id: 'social', name: 'Social', color: 'Apricot' },
    { id: 'focus', name: 'Focus', color: 'Sky' },
  ]
  return { calendars, military: false, events: [] }
}

// Overlapping events share a row of columns until the whole group ends.
export function arrange(events: Entry[]) {
  const result: { event: Entry; lane: number; group: { width: number } }[] = []
  let ends: number[] = [],
    group = { width: 0 }
  for (const event of [...events].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (ends.every((end) => end <= event.start)) {
      ends = []
      group = { width: 0 }
    }
    let lane = ends.findIndex((end) => end <= event.start)
    if (lane === -1) lane = ends.length
    ends[lane] = event.end
    group.width = ends.length
    result.push({ event, lane, group })
  }
  return result
}

export const weekday = (n: number) => ((n % 7) + 7) % 7
export const includesDay = (e: Entry, day: number) => weekday(day - e.day) <= e.days
export function slot(e: Entry, day: number): Slot {
  return e.overrides?.[weekday(day - e.day)] ?? { start: e.start, end: e.end }
}
export function withSlot(e: Entry, day: number, t: Slot): Entry {
  if (!e.days) return { ...e, ...t, overrides: undefined }
  const overrides = { ...e.overrides }
  if (t.start === e.start && t.end === e.end) delete overrides[weekday(day - e.day)]
  else overrides[weekday(day - e.day)] = t
  return { ...e, overrides: Object.keys(overrides).length ? overrides : undefined }
}
export function resizeDays(e: Entry, first: number, last: number): Entry {
  first = weekday(first)
  last = first + weekday(last - first)
  let result: Entry = { ...e, day: first, days: last - first, overrides: undefined }
  for (let d = first; d <= last; d++) result = withSlot(result, d, slot(e, d))
  return result
}
// Rebase a full week without moving custom hours to a different weekday.
export function alignWeek(e: Entry, first: number) {
  return e.days === 6 && e.day !== first ? resizeDays(e, first, first + 6) : e
}
export function moveTimes(e: Entry, step: number, hours: Slot): Entry {
  if (!step) return e
  const all = [e, ...Object.values(e.overrides || {})]
  const dt = clamp(
    step,
    Math.min(0, hours.start - Math.min(...all.map((t) => t.start))),
    Math.max(0, hours.end - Math.max(...all.map((t) => t.end))),
  )
  const shift = (t: Slot) => ({ start: t.start + dt, end: t.end + dt })
  const overrides =
    e.overrides && Object.fromEntries(Object.entries(e.overrides).map(([i, t]) => [i, shift(t)]))
  return { ...e, ...shift(e), overrides }
}
export function runs(e: Entry, from = e.day, to = e.day + e.days) {
  const groups: { from: number; to: number; time: Slot }[] = []
  for (let day = from; day <= to; day++) {
    const time = slot(e, day)
    const prev = groups.at(-1)
    if (prev && prev.time.start === time.start && prev.time.end === time.end) prev.to = day
    else groups.push({ from: day, to: day, time })
  }
  return groups
}
export function describe(e: Entry, military: boolean) {
  return runs(e)
    .map(
      ({ from, to, time }) =>
        days[weekday(from)] + (from === to ? '' : ' – ' + days[weekday(to)]) + ' · ' + range(time, military),
    )
    .join(', ')
}
