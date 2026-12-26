import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import {
  withinHours,
  days,
  arrange,
  clamp,
  clock,
  describe,
  icons,
  palette,
  range,
  slot,
  withSlot,
  moveTimes,
  resizeDays,
  runs,
  weekday,
  includesDay,
  weekOrder,
  alignWeek,
} from './calendar'
import type { Calendar, Entry, Slot } from './calendar'
import { outline } from './outline'
import { useTimeZoom, timeInset } from './useTimeZoom'

import { dayIndex, duration } from './totals'
import type { Totals } from './totals'
type Props = {
  dayHours: Slot
  weekStart: number
  totals: Totals
  showTotals: (period: number) => void
  events: Entry[]
  calendars: Calendar[]
  military: boolean
  onOpen: (event: Entry) => void
  onChange: (event: Entry) => void
  make: (day: number, start: number) => Entry
  reveal: { minute: number; id?: string; day?: number }
}
type Mode = 'move' | 'resize' | 'begin' | 'extend' | 'create' | 'left'
type Piece = { event: Entry; from: number; to: number; lane: number; width: number }
type Stretch = { left: boolean; trim: number }
type Drag = { entry: Entry; preview?: Piece[]; stretch?: Stretch }
const snap = (min: number) => Math.round(min / 15) * 15

export function Grid({
  weekStart,
  dayHours,
  totals,
  showTotals,
  events,
  calendars,
  military,
  onOpen,
  onChange,
  make,
  reveal,
}: Props) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const floating = useRef<HTMLDivElement>(null)
  const cancel = useRef<() => void>(() => {})
  const { start: dayStart, end: dayEnd } = dayHours
  const hours = (dayEnd - dayStart) / 60
  const hour = useTimeZoom(scroll, cancel, hours)
  useLayoutEffect(() => {
    scroll.current!.scrollTop = 0
  }, [dayStart, dayEnd])
  const labels = [dayStart]
  for (let m = (Math.floor(dayStart / 60) + 1) * 60; m < dayEnd; m += 60) {
    if ((Math.min(m - labels[labels.length - 1], dayEnd - m) * hour) / 60 >= 18) labels.push(m)
  }
  labels.push(dayEnd)
  const [dayWidth, setDayWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([size]) => setDayWidth(size.contentRect.width / days.length))
    observer.observe(board.current!)
    return () => observer.disconnect()
  }, [])
  // All grid geometry uses column numbers. Convert to weekdays at the boundary.
  const order = weekOrder(weekStart)
  const toColumn = (day: number) => weekday(day - weekStart)
  const toWeekday = (e: Entry) => ({ ...e, day: order[e.day] })
  const focused = drag?.entry
  const active = events.filter((e) => e.id !== focused?.id).map((e) => ({ ...e, day: toColumn(e.day) }))
  if (focused) active.push(focused)
  useLayoutEffect(() => {
    scroll.current!.scrollLeft = 0
  }, [weekStart])
  useLayoutEffect(() => {
    const el = scroll.current!
    const item = board.current!.querySelector<HTMLElement>('.found')
    if (!item) return
    const viewport = el.getBoundingClientRect()
    const bounds = item.getBoundingClientRect()
    const header = el.querySelector('.week-head')!.getBoundingClientRect()
    const gutter = el.querySelector('.times')!.getBoundingClientRect()
    if (bounds.top < header.bottom || bounds.bottom > viewport.bottom) {
      el.scrollTop = hour * ((reveal.minute - dayStart) / 60)
    }
    if (bounds.left < gutter.right || bounds.right > viewport.right) {
      const width = board.current!.offsetWidth / days.length
      el.scrollLeft = width * Math.max(0, toColumn(reveal.day ?? weekStart) - 1)
    }
  }, [reveal])
  function timeSlot(time: Slot) {
    const e = withinHours(time, dayHours)!
    const size = ((e.end - e.start) / 60) * hour
    const gap = size < 20 ? 1 : 4
    return { top: timeInset + gap / 2 + ((e.start - dayStart) / 60) * hour, height: Math.max(3, size - gap) }
  }
  function start(ev: ReactPointerEvent, mode: Mode, original?: Entry) {
    if (ev.button !== 0 || !ev.isPrimary) return
    ev.stopPropagation()
    const el = scroll.current!,
      body = board.current!
    const { clientX: x, clientY: y, pointerId } = ev
    const origin = ev.currentTarget.getBoundingClientRect()
    const boardStart = body.getBoundingClientRect()
    const stretching = mode === 'left' || mode === 'extend'
    const preview = mode === 'move' ? pieces.filter((p) => p.event.id === original?.id) : undefined
    let lastTarget = ''
    const grab = mode === 'left' ? x - origin.left : origin.right - x
    let maxTravel = 0
    const dayAt = (px: number) => {
      const box = body.getBoundingClientRect()
      return clamp(Math.floor(((px - box.left) * days.length) / box.width), 0, days.length - 1)
    }
    const timeAt = (py: number) =>
      dayStart + ((py - body.getBoundingClientRect().top - timeInset) * 60) / hour
    const t0 = timeAt(y)
    const day0 = dayAt(x)
    const entry = original || make(day0, clamp(Math.floor(t0 / 15) * 15, dayStart, dayEnd - 15))
    const vertical = mode === 'begin' || mode === 'resize'
    const initialSlot = slot(entry, day0)
    let draft = entry
    let moving = false,
      aborted = false
    let px = x,
      py = y,
      frame = 0
    const touch = ev.pointerType === 'touch'
    let ready = !touch || mode !== 'create'
    const hold = window.setTimeout(() => {
      ready = true
      if (!aborted && touch && !moving && mode === 'create') {
        update()
        autoScroll()
      }
    }, 280)
    function update() {
      moving = true
      const delta = dayAt(px) - day0
      const step = snap(timeAt(py) - t0)
      if (mode === 'move') {
        const box = body.getBoundingClientRect()
        const dx = px - x + boardStart.left - box.left
        const dy = py - y + boardStart.top - box.top
        // Keep the grabbed point under the cursor with a small pull into the target day.
        const pull = delta ? clamp((delta * box.width) / days.length - dx, -4, 4) : 0
        const tx = entry.days
          ? dx + pull
          : clamp(dx + pull, boardStart.left - origin.left + 4, boardStart.right - origin.right - 4)
        const ty = clamp(
          dy,
          boardStart.top + timeInset - origin.top,
          boardStart.bottom - timeInset - origin.bottom,
        )
        floating.current!.style.transform = `translate3d(${tx}px,${ty}px,0)`

        // Only recompute the layout when the snapped destination changes.
        const horizontal = delta !== 0 || Math.abs(dx) > Math.abs(dy)
        const target = delta + '/' + (horizontal ? 0 : step)
        if (target === lastTarget) return
        lastTarget = target
        draft = {
          ...moveTimes(entry, horizontal ? 0 : step, dayHours),
          day: weekday(entry.day + delta),
        }
      } else if (vertical) {
        const time = { ...initialSlot }
        const visible = withinHours(time, dayHours)!
        if (mode === 'begin') time.start = clamp(visible.start + step, dayStart, visible.end - 15)
        else time.end = clamp(visible.end + step, visible.start + 15, dayEnd)
        draft = withSlot(entry, day0, time)
      } else if (stretching) {
        const bounds = body.getBoundingClientRect()
        const target = px > bounds.right + 3 ? 0 : px < bounds.left - 3 ? 6 : dayAt(px)
        if (mode === 'left') draft = resizeDays(entry, target, entry.day + entry.days)
        else if (!entry.days && target < entry.day && px <= bounds.right)
          draft = resizeDays(entry, target, entry.day)
        else draft = resizeDays(entry, entry.day, target)

        // The preview follows the grabbed edge. Only the drop outline fills whole days.
        const left = mode === 'left' || (!entry.days && target < entry.day && px <= bounds.right)
        const column = bounds.width / days.length
        const pointer =
          px > bounds.right + 3
            ? px - bounds.right
            : px < bounds.left - 3
              ? bounds.width + px - bounds.left
              : px - bounds.left
        const edge = pointer + (left ? -grab : grab)
        const distance = left ? edge - target * column - 4 : (target + 1) * column - 4 - edge
        const trim = Math.min(distance, column - 8)
        const pull = Math.max(0, 1 - Math.abs(trim) / 12)
        const stretch = { left, trim: trim * (1 - 0.55 * pull) }
        setDrag({ entry: draft, stretch })
        return
      } else {
        draft = { ...entry, day: Math.min(day0, dayAt(px)), days: Math.abs(delta) }
        const t = clamp(snap(timeAt(py)), dayStart, dayEnd)
        if (delta) draft.end = entry.end
        else if (t <= entry.start - 15) {
          draft.start = t
          draft.end = entry.start
        } else draft.end = Math.max(t, entry.start + 15)
      }
      draft = alignWeek(draft, 0)
      setDrag({ entry: draft, preview })
    }
    function autoScroll() {
      if (aborted || !moving) return
      const bounds = el.getBoundingClientRect()
      const header = el.querySelector('.week-head')!.getBoundingClientRect()
      const edge = (n: number, min: number, max: number) =>
        clamp(n < min ? (n - min) / 4 : n > max ? (n - max) / 4 : 0, -14, 14)
      const dx = vertical ? 0 : edge(px, bounds.left + 70, bounds.right - 28)
      const dy =
        mode === 'left' || mode === 'extend' || (!vertical && dayAt(px) !== day0)
          ? 0
          : edge(py, header.bottom + 32, bounds.bottom - 32)
      if (dx || dy) {
        const sx = el.scrollLeft,
          sy = el.scrollTop
        el.scrollBy(dx, dy)
        if (sx !== el.scrollLeft || sy !== el.scrollTop) update()
      }
      frame = requestAnimationFrame(autoScroll)
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      px = e.clientX
      py = e.clientY
      maxTravel = Math.max(maxTravel, Math.hypot(px - x, py - y))
      if (!moving && maxTravel < ((preview || stretching) && !touch ? 1 : 4)) return
      if (!ready) {
        stop()
        return
      }
      if (e.cancelable) e.preventDefault()
      const begin = !moving
      update()
      if (begin) autoScroll()
    }
    function stop() {
      aborted = true
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      setDrag(null)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', esc)
      window.removeEventListener('blur', stop)
      cancel.current = () => {}
    }
    function finish(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      if (moving) {
        px = e.clientX
        py = e.clientY
        update()
      }
      stop()
      draft = alignWeek(draft, 0)
      if (
        !moving ||
        !original ||
        ((preview || stretching) && maxTravel < 3 && draft.day === entry.day && draft.days === entry.days)
      )
        onOpen(toWeekday(draft))
      else if (
        draft.start !== entry.start ||
        draft.end !== entry.end ||
        draft.day !== entry.day ||
        draft.days !== entry.days ||
        JSON.stringify(draft.overrides) !== JSON.stringify(entry.overrides)
      )
        onChange(toWeekday(draft))
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') stop()
    }
    cancel.current = stop
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', esc)
    window.addEventListener('blur', stop)
  }
  function card({ event: e, width, from, to, lane }: Piece, preview = false) {
    const wraps = e.day + e.days >= days.length
    const incoming = wraps && from === 0
    const outgoing = wraps && to === 6
    const isFirst = from === e.day
    const continues = to !== weekday(e.day + e.days)
    const stretch = preview && drag?.stretch
    const trim = stretch ? Math.min(stretch.trim, dayWidth - 8 - (from === to ? 5 : 0)) : 0
    const leftGap = incoming && lane === 0 ? 0 : 4 + (stretch && stretch.left && isFirst ? trim : 0)
    const rightGap =
      outgoing && lane === width - 1 ? 0 : 4 + (stretch && !stretch.left && !continues ? trim : 0)
    const groups = runs(e, from, to)
    const time = groups[0].time
    const slots = groups.map((group) => timeSlot(group.time))
    const top = Math.min(...slots.map((t) => t.top))
    const height = Math.max(...slots.map((t) => t.top + t.height)) - top
    const bands = groups.map((g, i) => ({
      left: g.from === from ? 0 : (g.from - from) * dayWidth - leftGap,
      right: (g.to - from + 1) * dayWidth - leftGap - (g.to === to ? rightGap : 0),
      top: slots[i].top - top,
      height: slots[i].height,
      time: g.time,
    }))
    const path =
      bands.length > 1 && dayWidth
        ? outline(
            bands.map((band, i) => ({
              ...band,
              left: incoming && i === 0 ? -12 : band.left,
              right: outgoing && i === bands.length - 1 ? band.right + 12 : band.right,
            })),
          )
        : null
    const position = {
      top,
      height,
      left: 'calc(' + ((from + lane / width) * 100) / days.length + '% + ' + leftGap + 'px)',
      width: 'calc(' + ((to - from + 1 / width) * 100) / days.length + '% - ' + (leftGap + rightGap) + 'px)',
      clipPath: path ? 'path("' + path + '")' : undefined,
    }
    const cal = calendars.find((c) => c.id === e.calendar)!
    const extras = calendars.filter((c) => e.extraCategories?.includes(c.id))
    const accent = palette[cal.color]
    const Icon = e.icon ? icons[e.icon] : null
    const size = ((Math.min(time.end, dayEnd) - Math.max(time.start, dayStart)) * hour) / 60
    const moving = e.id === focused?.id
    if (moving && (drag?.preview || drag?.stretch) && !preview)
      return <div key={e.id + '-' + from} style={position} className="drop-slot" />
    const name = e.title || 'New event'
    const title =
      name + ' · ' + describe(toWeekday(e), military) + ' · ' + [cal, ...extras].map((c) => c.name).join(', ')
    return (
      <div
        key={e.id + '-' + from}
        role="button"
        tabIndex={preview ? -1 : 0}
        title={title}
        aria-label={title}
        className={[
          'event',
          incoming ? 'wrap-in' : '',
          outgoing ? 'wrap-out' : '',
          incoming && time.start === slot(e, 6).start && time.end === slot(e, 6).end ? 'same-hours' : '',
          path ? 'stepped' : size < 16 ? 'tiny sliver' : size < 44 ? 'tiny' : size < 60 ? 'short' : '',
          width > 1 ? 'narrow' : '',
          moving ? 'moving' : '',
          !moving && e.id === reveal.id ? 'found' : '',
        ].join(' ')}
        style={{ ...position, '--accent': accent } as CSSProperties}
        onPointerDown={(ev) => start(ev, 'move', e)}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault()
            onOpen(toWeekday(e))
          }
        }}
      >
        {path && (
          <svg className="perimeter" aria-hidden="true">
            <path d={path} />
          </svg>
        )}
        {bands.map((band, i) => {
          const shift = preview && focused ? focused.start - e.start : 0
          const displayTime = { start: band.time.start + shift, end: band.time.end + shift }
          const content = (
            <>
              {i === 0 && Icon && size >= 82 && <Icon className="event-icon" size={18} strokeWidth={2} />}
              {i === 0 && (
                <strong>
                  {name}
                  {extras.length > 0 && (
                    <span className="extra-dots" aria-hidden="true">
                      {extras.map((c) => (
                        <i key={c.id} style={{ background: palette[c.color] }} />
                      ))}
                    </span>
                  )}
                </strong>
              )}
              <span className="event-time">{range(displayTime, military)}</span>
              {band.height >= 12 && band.time.start >= dayStart && (
                <div
                  className="start-edge"
                  title="Drag to change start on this day"
                  onPointerDown={(ev) => start(ev, 'begin', e)}
                />
              )}
              {band.time.end <= dayEnd && (
                <div
                  className="resize"
                  title="Drag to change end on this day"
                  onPointerDown={(ev) => start(ev, 'resize', e)}
                />
              )}
            </>
          )
          return path ? (
            <div
              key={i}
              className={'band ' + (i === 0 && !incoming ? 'leading' : '')}
              style={{ left: band.left, width: band.right - band.left, top: band.top, height: band.height }}
            >
              {content}
            </div>
          ) : (
            <div className="regular" key={i}>
              {content}
            </div>
          )
        })}
        {isFirst && e.days > 0 && (
          <div
            className="extend left"
            title="Drag to change first day"
            onPointerDown={(ev) => start(ev, 'left', e)}
          />
        )}
        {!continues && (
          <div className="extend" title="Drag across days" onPointerDown={(ev) => start(ev, 'extend', e)} />
        )}
      </div>
    )
  }

  // Lay out each day independently, then trace a single shape across touching days.
  function layout(entriesToPlace: Entry[]) {
    const pieces: Piece[] = []
    days.forEach((_, i) => {
      const entries = entriesToPlace.filter((e) => includesDay(e, i) && withinHours(slot(e, i), dayHours))
      for (const { event: daily, lane, group } of arrange(entries.map((e) => ({ ...e, ...slot(e, i) })))) {
        const event = entries.find((e) => e.id === daily.id)!
        const prior = slot(event, i - 1)
        const touches = prior.end > daily.start && prior.start < daily.end
        const previous = pieces.find((p) => p.event.id === event.id && p.to === i - 1)
        if (i !== event.day && previous && touches && previous.width === 1 && group.width === 1)
          previous.to = i
        else pieces.push({ event, from: i, to: i, lane, width: group.width })
      }
    })
    return pieces
  }
  const pieces = layout(active)
  return (
    <section
      className={'grid ' + (drag ? 'dragging' : '')}
      style={
        {
          '--time-inset': timeInset + 'px',
          '--hour': hour + 'px',
          '--day-height': hours * hour + 'px',
          '--hour-offset': ((dayStart % 60) * hour) / 60 + 'px',
          '--days': days.length,
          '--tick': hour >= 110 ? hour / (hour >= 180 ? 4 : 2) + 'px' : undefined,
        } as CSSProperties
      }
    >
      <div ref={scroll} className="scroll">
        <div className="week-head">
          <div className="zone" />
          {order.map((day, i) => {
            const name = days[day]
            const t = totals[dayIndex + i]
            const label = duration(t.planned) + ' planned · ' + duration(t.free) + ' free'
            return (
              <button
                key={name}
                className={'weekday ' + (focused && includesDay(focused, i) ? 'target' : '')}
                title={label}
                aria-label={name + ' · ' + label}
                onClick={() => showTotals(dayIndex + i)}
              >
                <span>{name}</span>
                <small>
                  {duration(t.planned)} · {duration(t.free)} free
                </small>
              </button>
            )
          })}
        </div>
        <div className="times">
          {labels.map((minute) => (
            <div key={minute} style={{ top: ((minute - dayStart) / 60) * hour + timeInset }}>
              {clock(minute, military, true)}
            </div>
          ))}
        </div>
        <div className="board" ref={board} onPointerDown={(ev) => start(ev, 'create')}>
          {days.map((name, i) => (
            <div key={name} className={'column ' + (focused && includesDay(focused, i) ? 'current' : '')} />
          ))}
          {pieces.map((piece) => card(piece))}
          {drag?.stretch && layout([drag.entry]).map((piece) => card(piece, true))}
          <div className="drag-preview" ref={floating} aria-hidden="true">
            {drag?.preview &&
              (drag.entry.days ? [-1, 0, 1] : [0]).map((copy) => (
                <div className="preview-week" key={copy} style={{ left: copy * 100 + '%' }}>
                  {drag.preview!.map((piece) => card(piece, true))}
                </div>
              ))}
          </div>
        </div>
      </div>
      {drag && <div className="drag-status">{describe(toWeekday(drag.entry), military)}</div>}
    </section>
  )
}
