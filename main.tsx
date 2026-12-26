import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { ChartColumn, ChevronDown, Plus, X } from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import './dark.css'
import { TimeSummary } from './TimeSummary'
import { duration, timeTotals } from './totals'
import { Grid } from './Grid'
import { Navbar } from './Navigation'
import { CalendarEditor, Editor, Finder, Settings } from './Dialogs'
import { Plans, loadPlans, storageKey } from './Plans'
import type { Library } from './Plans'
import {
  defaultHours,
  withinHours,
  runs,
  clamp,
  palette,
  uid,
  categoryIds,
  removeCategory,
  DEFAULT_WEEK_START,
  alignWeek,
} from './calendar'
import type { Calendar, Color, Data, Entry } from './calendar'

type Dialog =
  | { type: 'totals'; period: number }
  | { type: 'entry'; event: Entry }
  | { type: 'calendar'; cal: Calendar }
  | { type: 'settings' | 'search' | 'plans' }
type Toast = { label: string; undoable?: boolean }
function App() {
  const [library, setLibrary] = useState(loadPlans)
  const past = useRef<Library[]>([])
  const future = useRef<Library[]>([])
  function commit(next: Library) {
    past.current = [...past.current.slice(-99), library]
    future.current = []
    setLibrary(next)
    notify(null)
  }
  function undo(redo = false) {
    const next = (redo ? future : past).current.pop()
    if (!next) return
    const destination = redo ? past : future
    destination.current.push(library)
    setLibrary(next)
    notify({ label: redo ? 'Change redone' : 'Change undone' })
  }
  function exportRhythms() {
    const file = new Blob([JSON.stringify(library, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'Rhythm.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
  const current = library.plans.find((p) => p.id === library.active)!
  const weekStart = current.data.weekStart ?? DEFAULT_WEEK_START
  const data = { ...current.data, events: current.data.events.map((e) => alignWeek(e, weekStart)) }
  const dayHours = data.dayHours ?? defaultHours
  function set(next: Data) {
    commit({
      ...library,
      plans: library.plans.map((p) => (p.id === current.id ? { ...p, data: next } : p)),
    })
  }
  const [collapsed, collapse] = useState(false)
  const [dialog, open] = useState<Dialog | null>(null)
  const [toast, notify] = useState<Toast | null>(null)
  const [reveal, scroll] = useState<{ minute: number; id?: string; day?: number }>({ minute: dayHours.start })
  const totals = timeTotals(data)
  const showTotals = (period: number) => open({ type: 'totals', period })
  const weekly = duration(totals[0].planned) + ' planned · ' + duration(totals[0].free) + ' free'
  const visible = data.calendars.filter((c) => !c.hidden).map((c) => c.id)
  const isVisible = (e: Entry) => categoryIds(e).some((id) => visible.includes(id))
  const events = data.events.filter(isVisible)

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(library))
      localStorage.removeItem('tempo-planner-v1')
      localStorage.removeItem('tempo-calendar-v1')
    } catch {
      notify({ label: 'Browser storage unavailable. Changes are temporary.' })
    }
  }, [library])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector('.dragging') || e.isComposing) return
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key.toLowerCase() === 'z' &&
        (!dialog || dialog.type === 'settings')
      ) {
        e.preventDefault()
        undo(e.shiftKey)
        return
      }
      if (dialog) return

      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
        e.preventDefault()
        open({ type: 'search' })
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'n') create()
    }

    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('keydown', keys)
    }
  })
  function change(next: Data, label?: string) {
    set(next)
    notify(label ? { label, undoable: true } : null)
    open(null)
  }
  function make(day: number, start: number): Entry {
    return {
      id: uid(),
      day,
      days: 0,
      start,
      end: Math.min(start + 60, dayHours.end),
      title: '',
      calendar: visible[0] || data.calendars[0].id,
      icon: '',
    }
  }
  function create() {
    open({ type: 'entry', event: make(weekStart, clamp(540, dayHours.start, dayHours.end - 60)) })
  }
  function revealEvent(e: Entry, fromSearch = false) {
    const first = runs(e).find(({ time }) => withinHours(time, dayHours))
    if (!first) {
      if (fromSearch) open({ type: 'entry', event: e })
      return
    }
    scroll({ minute: Math.max(dayHours.start, first.time.start - 105), id: e.id, day: first.from })
    open(null)
  }
  function showEvent(e: Entry) {
    if (isVisible(e)) return data.calendars
    const id = e.calendar
    return data.calendars.map((c) => (c.id === id ? { ...c, hidden: false } : c))
  }
  function save(entry: Entry, drag = false) {
    const e = alignWeek(entry, weekStart)
    const exists = data.events.some((a) => a.id === e.id)
    const events = exists ? data.events.map((a) => (a.id === e.id ? e : a)) : [...data.events, e]
    change(
      { ...data, events, calendars: showEvent(e) },
      drag ? 'Event updated' : exists ? 'Changes saved' : 'Event created',
    )
    if (!drag) revealEvent(e)
  }
  function edit(c?: Calendar) {
    const colors = Object.keys(palette) as Color[]
    const color = colors.find((k) => !data.calendars.some((a) => a.color === k)) || colors[0]
    open({ type: 'calendar', cal: c || { id: uid(), name: '', color } })
  }
  function saveCalendar(cal: Calendar) {
    const calendars = data.calendars.some((c) => c.id === cal.id)
      ? data.calendars.map((c) => (c.id === cal.id ? cal : c))
      : [...data.calendars, cal]
    change({ ...data, calendars })
  }
  function removeCalendar(cal: Calendar) {
    const calendars = data.calendars.filter((c) => c.id !== cal.id)
    const events = data.events.map((e) => removeCategory(e, cal.id, calendars[0].id))
    change({ ...data, calendars, events }, 'Category removed')
  }
  const common = { data, close: () => open(null) }
  return (
    <main className={collapsed ? 'collapsed' : ''}>
      <div className="scenery amber-dusk" aria-hidden="true" />
      {!collapsed && (
        <Navbar
          data={data}
          edit={edit}
          toggle={(c) => saveCalendar({ ...c, hidden: !c.hidden })}
          collapse={() => collapse(true)}
          search={() => open({ type: 'search' })}
          settings={() => open({ type: 'settings' })}
        />
      )}
      <article>
        <header>
          {collapsed && (
            <button
              className="tool expand"
              title="Expand navigation"
              aria-label="Expand navigation"
              onClick={() => collapse(false)}
            >
              <ChevronDown />
            </button>
          )}
          <h1>
            <button
              className="plan-title"
              title={'Manage rhythms · ' + current.name}
              aria-haspopup="dialog"
              onClick={() => open({ type: 'plans' })}
            >
              <span>{current.name}</span>
              <ChevronDown size={17} />
            </button>
          </h1>
          <button
            className="totals-button push"
            aria-label="Time totals"
            title={'Time totals · ' + weekly}
            onClick={() => showTotals(0)}
          >
            <ChartColumn size={17} />
            <span>Time totals</span>
            <span className="week-balance">{weekly}</span>
          </button>
          <button className="primary" aria-label="New event" onClick={create}>
            <Plus size={18} />
            <span>New event</span>
          </button>
        </header>
        <Grid
          dayHours={dayHours}
          weekStart={weekStart}
          totals={totals}
          showTotals={showTotals}
          events={events}
          calendars={data.calendars}
          military={data.military}
          onOpen={(event) => open({ type: 'entry', event })}
          onChange={(event) => save(event, true)}
          make={make}
          reveal={reveal}
        />
      </article>
      {dialog?.type === 'plans' && (
        <Plans
          library={library}
          current={current}
          close={common.close}
          apply={(next, message) => {
            commit(next)
            notify(message ? { label: message, undoable: true } : null)
            scroll({ minute: dayHours.start })
            open(null)
          }}
        />
      )}
      {dialog?.type === 'totals' && <TimeSummary {...common} totals={totals} initial={dialog.period} />}
      {dialog?.type === 'entry' && (
        <Editor
          {...common}
          initial={dialog.event}
          save={save}
          remove={(event) =>
            change({ ...data, events: data.events.filter((e) => e.id !== event.id) }, 'Event deleted')
          }
        />
      )}
      {dialog?.type === 'calendar' && (
        <CalendarEditor {...common} initial={dialog.cal} save={saveCalendar} remove={removeCalendar} />
      )}
      {dialog?.type === 'settings' && (
        <Settings
          {...common}
          change={set}
          exportRhythms={exportRhythms}
          clear={() => change({ ...data, events: [] }, 'All events deleted')}
        />
      )}
      {dialog?.type === 'search' && (
        <Finder
          {...common}
          pick={(e) => {
            if (!isVisible(e)) set({ ...data, calendars: showEvent(e) })
            revealEvent(e, true)
          }}
        />
      )}
      {toast && (
        <div className="row toast" role="status">
          {toast.label}
          {toast.undoable && <button onClick={() => undo()}>Undo</button>}
          <button aria-label="Dismiss" onClick={() => notify(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
