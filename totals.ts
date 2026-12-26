import { defaultHours, withinHours, days, includesDay, slot, categoryIds, weekOrder } from './calendar'
import type { Data, Slot } from './calendar'

export function duration(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h && m ? h + 'h ' + m + 'm' : h || !m ? h + 'h' : m + 'm'
}

export const dayIndex = 3

// Walk the occupied intervals in order so nested or simultaneous events leave
// the same free time as a single booking covering their combined span.
function gaps(slots: Slot[], hours: Slot) {
  let cursor = hours.start
  const free: Slot[] = []
  for (const { start, end } of slots.sort((a, b) => a.start - b.start)) {
    if (start > cursor) free.push({ start: cursor, end: start })
    cursor = Math.max(cursor, end)
  }
  if (cursor < hours.end) free.push({ start: cursor, end: hours.end })
  return free
}

type FocusTime = { main: number; secondary: number }

function byFocus(a: FocusTime, b: FocusTime) {
  return b.main - a.main || b.secondary - a.secondary
}

export function timeTotals({ events, weekStart, dayHours: hours = defaultHours }: Data) {
  const order = weekOrder(weekStart)
  const periods = [
    { label: 'Full week', days: order },
    { label: 'Business days', days: order.filter((d) => d >= 1 && d <= 5) },
    { label: 'Weekend', days: order.filter((d) => d === 0 || d === 6) },
    ...order.map((day) => ({ label: days[day], days: [day] })),
  ]
  const daily = days.map((_, day) => {
    const slots = events.flatMap((event) => {
      const time = includesDay(event, day) && withinHours(slot(event, day), hours)
      return time ? [{ ...time, event }] : []
    })
    const secondarySlots = slots.filter(({ event }) => event.extraCategories?.length)
    const secondary =
      hours.end - hours.start - gaps(secondarySlots, hours).reduce((sum, t) => sum + t.end - t.start, 0)
    return { slots, free: gaps(slots, hours), secondary }
  })
  return periods.map((period) => {
    const capacity = period.days.length * (hours.end - hours.start)
    const freeSlots = period.days.flatMap((day) => daily[day].free.map((t) => ({ ...t, day })))
    const free = freeSlots.reduce((sum, t) => sum + t.end - t.start, 0)
    const planned = capacity - free
    const secondary = period.days.reduce((sum, day) => sum + daily[day].secondary, 0)
    const categories = new Map<string, Map<string, FocusTime>>()
    let booked = 0
    for (const day of period.days) {
      for (const { start, end, event } of daily[day].slots) {
        const minutes = end - start
        for (const id of categoryIds(event)) {
          const items = categories.get(id) ?? new Map<string, FocusTime>()
          const time = items.get(event.title) ?? { main: 0, secondary: 0 }
          time[id === event.calendar ? 'main' : 'secondary'] += minutes
          items.set(event.title, time)
          categories.set(id, items)
        }
        booked += minutes
      }
    }
    const breakdown = Array.from(categories, ([id, titles]) => {
      const items = Array.from(titles, ([title, time]) => ({ title, ...time })).sort(byFocus)
      return {
        id,
        main: items.reduce((sum, t) => sum + t.main, 0),
        secondary: items.reduce((sum, t) => sum + t.secondary, 0),
        items,
      }
    }).sort(byFocus)
    return { ...period, capacity, planned, free, freeSlots, breakdown, secondary, overlap: booked - planned }
  })
}
export type Totals = ReturnType<typeof timeTotals>
