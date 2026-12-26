import { useState } from 'react'
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { Modal } from './Dialogs'
import { initialData, uid } from './calendar'
import type { Data } from './calendar'
import { duration, timeTotals } from './totals'
import './plans.css'

type Plan = { id: string; name: string; data: Data }
export type Library = { active: string; plans: Plan[]; version: 2 }
export const storageKey = 'tempo-plans-v1'

export function loadPlans(): Library {
  let data = initialData()
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const library: Library = JSON.parse(saved)
      const first = library.plans[0]
      if (
        !library.version &&
        first.name === 'Weekly planner' &&
        !library.plans.some((p) => p.name.toLowerCase() === 'weekly rhythm')
      ) {
        first.name = 'Weekly rhythm'
      }
      return { ...library, version: 2 }
    }
    const current = localStorage.getItem('tempo-planner-v1')
    if (current) data = JSON.parse(current)
    else {
      const old = localStorage.getItem('tempo-calendar-v1')
      if (old) {
        const { calendars, military } = JSON.parse(old)
        data = { calendars, military, events: [] }
      }
    }
  } catch {}
  const id = uid()
  return { version: 2, active: id, plans: [{ id, name: 'Weekly rhythm', data }] }
}

type Props = {
  library: Library
  current: Plan
  close: () => void
  apply: (next: Library, message?: string) => void
}
type Action = { type: 'copy' | 'new' } | { type: 'rename' | 'delete'; plan: Plan }

export function Plans({ library, current, close, apply }: Props) {
  const [action, setAction] = useState<Action | null>(null)
  const [name, setName] = useState('')
  const { plans, active } = library
  const titles = {
    copy: 'Save as new rhythm',
    new: 'New blank rhythm',
    rename: 'Rename rhythm',
    delete: 'Delete rhythm',
  }
  const trimmed = name.trim()
  const exists = plans.some(
    (p) =>
      p.name.toLowerCase() === trimmed.toLowerCase() &&
      !(action?.type === 'rename' && action.plan.id === p.id),
  )

  function submit() {
    if (!action || !trimmed || exists) return
    if (action.type === 'rename') {
      apply(
        { ...library, plans: plans.map((p) => (p.id === action.plan.id ? { ...p, name: trimmed } : p)) },
        'Rhythm renamed',
      )
      return
    }
    const id = uid()
    const data = structuredClone(current.data)
    if (action.type === 'new') {
      data.events = []
      data.calendars.forEach((c) => (c.hidden = false))
    }
    apply({ ...library, active: id, plans: [...plans, { id, name: trimmed, data }] }, 'Rhythm saved')
  }

  if (action) {
    const back = (
      <button className="outline push" type="button" onClick={() => setAction(null)}>
        Cancel
      </button>
    )
    return (
      <Modal key={action.type} title={titles[action.type]} close={close}>
        {action.type === 'delete' ? (
          <>
            <div className="plan-question">Delete “{action.plan.name}” and all its events?</div>
            <div className="row">
              {back}
              <button
                className="outline red"
                onClick={() => {
                  const remaining = plans.filter((p) => p.id !== action.plan.id)
                  apply(
                    {
                      ...library,
                      active: active === action.plan.id ? remaining[0].id : active,
                      plans: remaining,
                    },
                    'Rhythm deleted',
                  )
                }}
              >
                Delete rhythm
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <label>
              Rhythm name
              <input
                data-focus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Summer rhythm"
                required
                maxLength={60}
              />
            </label>
            {exists && <span role="alert">You already have a rhythm with that name.</span>}
            {action.type === 'copy' && (
              <small>
                Copies all events and categories. You’ll switch to the copy and keep the original.
              </small>
            )}
            {action.type === 'new' && <small>Start with your current categories and no events.</small>}
            <div className="row">
              {back}
              <button className="primary" disabled={!trimmed || exists}>
                {action.type === 'rename' ? 'Rename' : 'Save rhythm'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    )
  }

  return (
    <Modal key="list" title="Your rhythms" close={close}>
      <div className="plans">
        {plans.map((p) => (
          <div key={p.id} className={'plan-item ' + (p.id === active ? 'selected' : '')}>
            <button
              className="choose-plan"
              aria-pressed={p.id === active}
              onClick={() => (p.id === active ? close() : apply({ ...library, active: p.id }))}
            >
              <span className="plan-check">{p.id === active && <Check size={17} />}</span>
              <span>
                <strong>{p.name}</strong>
                <small>{duration(timeTotals(p.data)[0].planned)} planned</small>
              </span>
            </button>
            <button
              className="tool"
              aria-label={'Rename ' + p.name}
              title="Rename rhythm"
              onClick={() => {
                setName(p.name)
                setAction({ type: 'rename', plan: p })
              }}
            >
              <Pencil />
            </button>
            {plans.length > 1 && (
              <button
                className="tool"
                aria-label={'Delete ' + p.name}
                title="Delete rhythm"
                onClick={() => setAction({ type: 'delete', plan: p })}
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="plan-actions">
        <button
          className="primary"
          onClick={() => {
            setName('')
            setAction({ type: 'copy' })
          }}
        >
          <Copy size={16} />
          Save as new rhythm
        </button>
        <button
          className="outline"
          onClick={() => {
            setName('')
            setAction({ type: 'new' })
          }}
        >
          <Plus size={17} />
          New blank rhythm
        </button>
      </div>
      <small>Changes save automatically to the selected rhythm in this browser.</small>
    </Modal>
  )
}
