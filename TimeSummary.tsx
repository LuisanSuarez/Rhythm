import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Modal } from './Dialogs'
import { days, dayNames, palette, range, defaultHours, clock } from './calendar'
import type { Data } from './calendar'
import { duration, dayIndex } from './totals'
import type { Totals } from './totals'
import './summary.css'

type Props = { data: Data; totals: Totals; initial: number; close: () => void }

export function TimeSummary({ data, totals, initial, close }: Props) {
  const hours = data.dayHours ?? defaultHours
  const [selected, select] = useState(initial)
  const current = totals[selected]
  const split = current.secondary > 0
  function amounts({ main, secondary }: { main: number; secondary: number }) {
    if (!split) return <b>{duration(main)}</b>
    return (
      <>
        <b className="main-time" aria-label={duration(main) + ' main'}>
          {main ? duration(main) : '–'}
        </b>
        <b className="secondary-time" aria-label={duration(secondary) + ' secondary'}>
          {secondary ? duration(secondary) : '–'}
        </b>
      </>
    )
  }
  const heading = selected < dayIndex ? current.label : dayNames[current.days[0]]
  return (
    <Modal title="Time totals" close={close}>
      <div className="time-summary">
        <section className="periods">
          <div className="period labels">
            <span>Period</span>
            <span>Planned</span>
            <span>Free</span>
          </div>
          {totals.map((p, i) => (
            <button
              key={p.label}
              className={'period ' + (i === dayIndex ? 'first-day' : '')}
              aria-pressed={selected === i}
              onClick={() => select(i)}
            >
              <span>{p.label}</span>
              <span className="track" aria-hidden="true">
                <span style={{ width: (p.planned / p.capacity) * 100 + '%' }} />
              </span>
              <span>{duration(p.planned)}</span>
              <span>{duration(p.free)}</span>
            </button>
          ))}
        </section>
        <section className="breakdown" key={selected}>
          <h3>{heading}</h3>
          <div className="balance">
            <span>
              <b>{duration(current.planned)}</b> planned
            </span>
            <span>
              <b>{duration(current.free)}</b> free
            </span>
          </div>
          {split && (
            <>
              <p className="secondary-note">
                Your planned time includes <b>{duration(current.secondary)}</b> with a secondary focus.
              </p>
              <div className="focus-columns focus-labels">
                <span>Category</span>
                <span>Main</span>
                <span>Secondary</span>
              </div>
            </>
          )}
          {current.breakdown.map((categoryTime) => {
            const { id, items } = categoryTime
            const category = data.calendars.find((c) => c.id === id)!
            return (
              <details key={id}>
                <summary className={split ? 'focus-columns' : undefined}>
                  <span className="category-name">
                    <ChevronRight size={14} />
                    <i style={{ background: palette[category.color] }} />
                    <span>{category.name}</span>
                  </span>
                  {amounts(categoryTime)}
                </summary>
                {items.map((item) => (
                  <div className={split ? 'activity focus-columns' : 'activity'} key={item.title}>
                    <span>{item.title}</span>
                    {amounts(item)}
                  </div>
                ))}
              </details>
            )
          })}
          {current.free > 0 && (
            <details className="free-times">
              <summary>
                <ChevronRight size={14} />
                Free time<b>{duration(current.free)}</b>
              </summary>
              {current.freeSlots.map((t) => (
                <div key={t.day + '-' + t.start} className="activity">
                  <span>
                    {days[t.day]} · {range(t, data.military)}
                  </span>
                  <b>{duration(t.end - t.start)}</b>
                </div>
              ))}
            </details>
          )}
          {current.overlap > 0 && (
            <small>
              Events overlap. Each activity shows its full duration. Planned time counts each minute once.
            </small>
          )}
        </section>
      </div>
      <small className="totals-note">
        {clock(hours.start, data.military, true)} to {clock(hours.end, data.military, true)} each day.
        Business days are Monday through Friday.{' '}
        {data.calendars.some((c) => c.hidden) && 'Includes hidden categories.'}
      </small>
    </Modal>
  )
}
