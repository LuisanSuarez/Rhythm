import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, ChevronDown, Copy, Download, Search, Trash2, X } from 'lucide-react'
import {
  defaultHours,
  clock,
  days,
  dayNames,
  weekOrder,
  DEFAULT_WEEK_START,
  describe,
  icons,
  palette,
  uid,
  withSlot,
  resizeDays,
  weekday,
  categoryIds,
} from './calendar'
import type { Calendar, Color, Data, Entry, IconName } from './calendar'

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = el.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={close}
      onMouseDown={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="sheet">
        <div className="row">
          <h2>{title}</h2>
          <button className="tool push" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

type Common = { data: Data; close: () => void }
function minutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
function endMinutes(t: string) {
  return t === '00:00' ? 1440 : minutes(t)
}
export function Editor({
  data,
  initial,
  save,
  remove,
  close,
}: Common & { initial: Entry; save: (e: Entry) => void; remove: (e: Entry) => void }) {
  const [event, setEvent] = useState(initial)
  const hours = data.dayHours ?? defaultHours
  // An event can predate a change to the visible hours.
  const original = [initial, ...Object.values(initial.overrides ?? {})]
  const earliest = Math.min(hours.start, ...original.map((t) => t.start))
  const latest = Math.max(hours.end, ...original.map((t) => t.end))

  const [start, setStart] = useState(clock(initial.start, true))
  const [end, setEnd] = useState(clock(initial.end, true))
  const [offset, selectOffset] = useState(-1)
  const [custom, setCustom] = useState<Record<number, { start: string; end: string }>>(() =>
    Object.fromEntries(
      Object.entries(initial.overrides || {}).map(([n, t]) => [
        n,
        { start: clock(t.start, true), end: clock(t.end, true) },
      ]),
    ),
  )
  const current = custom[offset] || { start, end }
  function editTime(change: Partial<typeof current>) {
    const next = { ...current, ...change }
    if (offset >= 0) setCustom({ ...custom, [offset]: next })
    else {
      setCustom(
        Object.fromEntries(
          Object.entries(custom).map(([n, t]) => [
            n,
            {
              start: t.start === start ? next.start : t.start,
              end: t.end === end ? next.end : t.end,
            },
          ]),
        ),
      )
      setStart(next.start)
      setEnd(next.end)
    }
  }
  const [showIcons, expand] = useState(false)
  const [error, setError] = useState('')
  const editing = data.events.some((e) => e.id === event.id)
  const cal = data.calendars.find((c) => c.id === event.calendar)!
  const extra = event.extraCategories ?? []
  const Icon = event.icon ? icons[event.icon] : null
  function patch(change: Partial<Entry>) {
    if (change.days !== undefined && offset > change.days) selectOffset(-1)
    setEvent({ ...event, ...change })
    setError('')
  }
  function submit() {
    if (!event.title.trim()) return setError('Give your event a title.')

    const a = minutes(start),
      b = endMinutes(end)
    if (!Number.isFinite(a + b) || a < earliest || b > latest)
      return setError(
        'Choose a time between ' +
          clock(earliest, data.military, true) +
          ' and ' +
          clock(latest, data.military, true) +
          '.',
      )
    if (a >= b) return setError('Choose an end after the start.')
    let next: Entry = { ...event, title: event.title.trim(), start: a, end: b, overrides: undefined }
    for (let i = 0; i <= event.days; i++) {
      const t = custom[i]
      if (!t) continue
      const start = minutes(t.start),
        end = endMinutes(t.end)
      if (!Number.isFinite(start + end) || start < earliest || end > latest || start >= end) {
        selectOffset(i)
        return setError('Check the start and end times for ' + days[weekday(event.day + i)] + '.')
      }
      next = withSlot(next, event.day + i, { start, end })
    }
    save(resizeDays(next, next.day, next.day + next.days))
  }
  return (
    <Modal title={editing ? 'Edit event' : 'New event'} close={close}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          submit()
        }}
        onChange={() => setError('')}
      >
        <div className="title-field row">
          <button
            type="button"
            className="icon-picker"
            title="Choose an icon"
            aria-label="Choose an icon"
            onClick={() => expand(!showIcons)}
            style={{ color: palette[cal.color] }}
          >
            {Icon ? <Icon size={20} /> : <i style={{ background: palette[cal.color] }} />}
            <ChevronDown size={13} />
          </button>
          <input
            aria-label="Event title"
            data-focus
            placeholder="Event title"
            value={event.title}
            required
            maxLength={150}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </div>
        {showIcons && (
          <div className="icons">
            {(['', ...Object.keys(icons)] as IconName[]).map((name) => {
              const Item = name ? icons[name] : null
              return (
                <button
                  type="button"
                  className="tool"
                  aria-label={name || 'No icon'}
                  title={name || 'No icon'}
                  key={name}
                  onClick={() => {
                    patch({ icon: name })
                    expand(false)
                  }}
                >
                  {Item ? <Item /> : <X />}
                </button>
              )
            })}
          </div>
        )}
        <div className="date-row">
          <label>
            First day
            <select
              value={event.day}
              onChange={(e) => {
                const day = Number(e.target.value)
                patch({ day })
              }}
            >
              {weekOrder(data.weekStart).map((i) => (
                <option key={i} value={i}>
                  {days[i]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Last day
            <select
              value={weekday(event.day + event.days)}
              onChange={(e) => patch({ days: weekday(Number(e.target.value) - event.day) })}
            >
              {weekOrder(data.weekStart).map((i) => (
                <option key={i} value={i}>
                  {days[i]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {event.days > 0 && (
          <div className="day-options">
            {Array.from({ length: event.days + 2 }, (_, i) => i - 1).map((i) => (
              <button
                type="button"
                key={i}
                aria-pressed={offset === i}
                className={custom[i] ? 'custom' : ''}
                onClick={() => {
                  selectOffset(i)
                  setError('')
                }}
              >
                {i < 0 ? 'Default' : days[weekday(event.day + i)]}
              </button>
            ))}
          </div>
        )}
        <div className="date-row">
          <label>
            Start time
            <input
              type="time"
              min={clock(earliest, true)}
              max={clock(latest - 1, true)}
              required
              value={current.start}
              onChange={(e) => {
                const t = e.target.value
                if (offset < 0 && t && start && end)
                  editTime({
                    start: t,
                    end: clock(
                      Math.min(latest, Math.max(earliest, minutes(t) + endMinutes(end) - minutes(start))),
                      true,
                    ),
                  })
                else editTime({ start: t })
              }}
            />
          </label>
          <label>
            End time
            <input
              type="time"
              min={latest === 1440 ? undefined : clock(earliest + 1, true)}
              max={latest === 1440 ? undefined : clock(latest, true)}
              required
              value={current.end}
              onChange={(e) => editTime({ end: e.target.value })}
            />
          </label>
        </div>
        {event.days > 0 &&
          (offset >= 0 ? (
            <button
              type="button"
              className="reset-day"
              onClick={() => {
                const next = { ...custom }
                delete next[offset]
                setCustom(next)
                setError('')
              }}
            >
              Use default times for {days[weekday(event.day + offset)]}
            </button>
          ) : (
            <small>
              {Object.keys(custom).some((n) => Number(n) <= event.days)
                ? 'Select a day to edit its hours.'
                : 'Same time each day. Select a day to change just its hours.'}
            </small>
          ))}
        <div>
          <div className="field-label">
            Main category <b>{cal.name}</b>
          </div>
          <div className="colors" role="group" aria-label="Main category">
            {data.calendars.map((c) => (
              <button
                type="button"
                key={c.id}
                style={{ background: palette[c.color] }}
                aria-label={c.name}
                aria-pressed={event.calendar === c.id}
                title={c.name}
                onClick={() =>
                  patch({ calendar: c.id, extraCategories: extra.map((id) => (id === c.id ? cal.id : id)) })
                }
              >
                {c.id === cal.id && <Check />}
              </button>
            ))}
          </div>
        </div>
        {data.calendars.length > 1 && (
          <div>
            <div className="field-label">
              Secondary categories <b>Optional</b>
            </div>
            <div className="extra-categories" role="group" aria-label="Secondary categories">
              {data.calendars
                .filter((c) => c.id !== cal.id)
                .map((c) => {
                  const selected = extra.includes(c.id)
                  const color = palette[c.color]
                  return (
                    <button
                      type="button"
                      key={c.id}
                      role="checkbox"
                      aria-checked={selected}
                      style={selected ? { borderColor: color, background: color + '24' } : undefined}
                      onClick={() =>
                        patch({
                          extraCategories: selected ? extra.filter((id) => id !== c.id) : [...extra, c.id],
                        })
                      }
                    >
                      <i style={{ background: color }}>{selected && <Check size={12} strokeWidth={3} />}</i>
                      <span>{c.name}</span>
                    </button>
                  )
                })}
            </div>
          </div>
        )}
        <textarea
          placeholder="Add notes"
          aria-label="Notes"
          value={event.notes || ''}
          onChange={(e) => patch({ notes: e.target.value })}
        />
        {error && <div role="alert">{error}</div>}
        <div className="row">
          {editing && (
            <>
              <button
                type="button"
                title="Delete event"
                aria-label="Delete event"
                className="tool red"
                onClick={() => remove(event)}
              >
                <Trash2 />
              </button>
              <button
                type="button"
                title="Duplicate event"
                aria-label="Duplicate event"
                className="tool"
                onClick={() => patch({ id: uid(), title: event.title + ' (copy)' })}
              >
                <Copy />
              </button>
            </>
          )}
          <button type="button" className="outline push" onClick={close}>
            Cancel
          </button>
          <button className="primary" type="submit">
            {editing ? 'Save changes' : 'Create event'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function CalendarEditor({
  data,
  initial,
  save,
  remove,
  close,
}: Common & { initial: Calendar; save: (c: Calendar) => void; remove: (c: Calendar) => void }) {
  const [cal, set] = useState(initial)
  const [deleting, confirm] = useState(false)
  const editing = data.calendars.some((c) => c.id === cal.id)
  const fallback = data.calendars.find((c) => c.id !== cal.id)
  return (
    <Modal title={editing ? 'Edit category' : 'New category'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save({ ...cal, name: cal.name.trim() })
        }}
      >
        <label>
          Name
          <input
            data-focus
            placeholder="Category name"
            required
            maxLength={40}
            value={cal.name}
            onChange={(e) => set({ ...cal, name: e.target.value })}
          />
        </label>
        <div>
          <div className="field-label">Color</div>
          <div className="colors">
            {(Object.keys(palette) as Color[]).map((color) => (
              <button
                key={color}
                type="button"
                aria-label={color}
                title={color}
                aria-pressed={cal.color === color}
                style={{ background: palette[color] }}
                onClick={() => set({ ...cal, color })}
              >
                {cal.color === color && <Check />}
              </button>
            ))}
          </div>
        </div>
        {deleting ? (
          <>
            <small>
              Remove this category? Events keep their other categories. Events with none left move to{' '}
              {fallback?.name}.
            </small>
            <div className="row">
              <button className="outline push" type="button" onClick={() => confirm(false)}>
                Cancel
              </button>
              <button type="button" className="outline red" onClick={() => remove(cal)}>
                Remove category
              </button>
            </div>
          </>
        ) : (
          <div className="row">
            {editing && fallback && (
              <button
                className="tool red"
                type="button"
                aria-label="Remove category"
                onClick={() => confirm(true)}
              >
                <Trash2 />
              </button>
            )}
            <button type="button" className="outline push" onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={!cal.name.trim()}>
              {editing ? 'Save changes' : 'Create category'}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
export function Settings({
  data,
  close,
  change,
  clear,
  exportRhythms,
}: Common & { change: (d: Data) => void; clear: () => void; exportRhythms: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const hours = data.dayHours ?? defaultHours
  return (
    <Modal title="Settings" close={close}>
      <label className="setting">
        Week starts on
        <select
          value={data.weekStart ?? DEFAULT_WEEK_START}
          onChange={(e) => change({ ...data, weekStart: Number(e.target.value) })}
        >
          {weekOrder().map((day) => (
            <option key={day} value={day}>
              {dayNames[day]}
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        Time format
        <select
          value={data.military ? '24 hours' : '12 hours'}
          onChange={(e) => change({ ...data, military: e.target.value === '24 hours' })}
        >
          <option>12 hours</option>
          <option>24 hours</option>
        </select>
      </label>
      {(['start', 'end'] as const).map((edge) => (
        <label className="setting" key={edge}>
          {edge === 'start' ? 'Day starts at' : 'Day ends at'}
          <select
            value={hours[edge]}
            onChange={(e) => change({ ...data, dayHours: { ...hours, [edge]: Number(e.target.value) } })}
          >
            {Array.from({ length: 96 }, (_, i) => {
              const minute = 15 * (i + (edge === 'end' ? 1 : 0))
              return (
                <option
                  key={minute}
                  value={minute}
                  disabled={edge === 'start' ? minute >= hours.end : minute <= hours.start}
                >
                  {clock(minute, data.military)}
                </option>
              )
            })}
          </select>
        </label>
      ))}
      <small>Time totals cover these hours. Events outside them stay saved and searchable.</small>
      <div className="theme-row row">
        <span className="amber-dusk" aria-hidden="true" />
        Amber Dusk
        <a className="push" download="amber-dusk.css" href="./amber-dusk.css">
          <Download size={15} /> Save theme
        </a>
      </div>
      <div className="row">
        <small>Saved in this browser</small>
        <button className="outline push" onClick={exportRhythms}>
          <Download size={15} />
          Export rhythms
        </button>
      </div>
      {!!data.events.length && (
        <button className="outline red" onClick={() => (confirm ? clear() : setConfirm(true))}>
          {confirm ? 'Confirm deleting all events' : 'Delete all events'}
        </button>
      )}
    </Modal>
  )
}

export function Finder({ data, close, pick }: Common & { pick: (e: Entry) => void }) {
  const [term, set] = useState('')
  const names = (e: Entry) =>
    categoryIds(e)
      .map((id) => data.calendars.find((c) => c.id === id)?.name)
      .join(', ')
  const order = weekOrder(data.weekStart)
  const matches = data.events
    .filter((e) => [e.title, e.notes, names(e)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
    .sort((a, b) => order.indexOf(a.day) - order.indexOf(b.day) || a.start - b.start)
  return (
    <Modal title="Search events" close={close}>
      <label className="search row">
        <Search size={19} />
        <input
          placeholder="Search titles, notes, and categories"
          data-focus
          value={term}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0]) pick(matches[0])
          }}
        />
      </label>
      <div className="results">
        {matches.map((e) => (
          <button key={e.id} onClick={() => pick(e)}>
            <i style={{ background: palette[data.calendars.find((c) => c.id === e.calendar)!.color] }} />
            <div>
              <strong>{e.title}</strong>
              <small>
                {describe(e, data.military)} · {names(e)}
              </small>
            </div>
          </button>
        ))}
        {!matches.length && <small>No events found</small>}
      </div>
    </Modal>
  )
}
