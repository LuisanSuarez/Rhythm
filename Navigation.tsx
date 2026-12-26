import { Check, ChevronUp, MoreHorizontal, Plus, Search, Settings2 } from 'lucide-react'
import { palette } from './calendar'
import type { Calendar, Data } from './calendar'

export function Navbar({
  data,
  edit,
  toggle,
  collapse,
  search,
  settings,
}: {
  data: Data
  edit: (c?: Calendar) => void
  toggle: (c: Calendar) => void
  collapse: () => void
  search: () => void
  settings: () => void
}) {
  return (
    <nav className="topbar" aria-label="Rhythm controls">
      <div className="brand">
        <img src="./rhythm.svg" alt="" />
        Rhythm
      </div>
      <div className="calendars">
        {data.calendars.map((c) => (
          <div className="cal" key={c.id}>
            <button role="checkbox" aria-checked={!c.hidden} onClick={() => toggle(c)}>
              <span
                style={{
                  background: c.hidden ? 'transparent' : palette[c.color],
                  borderColor: palette[c.color],
                }}
              >
                {!c.hidden && <Check size={13} strokeWidth={3} />}
              </span>
              <div>{c.name}</div>
            </button>
            <button className="tool small more" aria-label={'Edit ' + c.name} onClick={() => edit(c)}>
              <MoreHorizontal />
            </button>
          </div>
        ))}
        <button className="tool small" title="New category" aria-label="New category" onClick={() => edit()}>
          <Plus />
        </button>
      </div>
      <div className="tools row">
        <button className="tool" title="Search events" aria-label="Search events" onClick={search}>
          <Search />
        </button>
        <button className="tool" title="Settings" aria-label="Settings" onClick={settings}>
          <Settings2 />
        </button>
        <div className="divider" />
        <button
          className="tool"
          title="Collapse navigation"
          aria-label="Collapse navigation"
          onClick={collapse}
        >
          <ChevronUp />
        </button>
      </div>
    </nav>
  )
}
