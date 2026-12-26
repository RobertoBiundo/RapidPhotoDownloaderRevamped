import { ChevronDown, ChevronUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { formatCount, formatDay, formatTimes } from '../format'
import { selectable } from '../templates'
import type { Day } from '../types'

type Drag = { from: number; to: number; add: boolean }

const GAPS: [number, string][] = [
  [30, '30m'],
  [60, '1h'],
  [120, '2h'],
  [240, '4h'],
]

type Props = {
  days: Day[]
  selected: ReadonlySet<number>
  modifier: string
  // Indexes count sessions across all days. With add, the range is toggled on top of the current
  // selection instead of replacing it.
  onRange: (from: number, to: number, add: boolean) => void
  gap: number
  onGap: (minutes: number) => void
  collapsed: boolean
  onToggle: () => void
}

export function Timeline(props: Props) {
  const { days, selected, modifier, onRange, gap, onGap, collapsed, onToggle } = props
  const track = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const sessions = days.flatMap((day) => day.sessions)
  const largest = sessions.reduce((max, session) => Math.max(max, session.length), 1)

  function sessionAt(clientX: number) {
    const bars = [...track.current!.querySelectorAll('.session')]
    const index = bars.findIndex((bar) => clientX < bar.getBoundingClientRect().right)
    return index < 0 ? bars.length - 1 : index
  }

  function onPointerDown(event: React.PointerEvent) {
    // A day's date selects the whole day through its own click.
    if (event.button !== 0 || !days.length || (event.target as Element).closest('.day-label')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const index = sessionAt(event.clientX)
    setDrag({ from: index, to: index, add: event.ctrlKey || event.metaKey })
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!drag) return
    const to = sessionAt(event.clientX)
    if (to !== drag.to) setDrag({ ...drag, to })
  }

  function onPointerUp() {
    if (!drag) return
    onRange(Math.min(drag.from, drag.to), Math.max(drag.from, drag.to), drag.add)
    setDrag(null)
  }

  if (collapsed) {
    return (
      <footer className="timeline collapsed">
        <button aria-expanded={false} onClick={onToggle}>
          <ChevronUp size={15} /> Timeline
        </button>
      </footer>
    )
  }

  // Where each day's sessions start in the overall list.
  const starts: number[] = []
  let total = 0
  for (const day of days) {
    starts.push(total)
    total += day.sessions.length
  }

  return (
    <footer className="timeline">
      <div className="timeline-hint">
        <div className="timeline-title">
          <strong>Timeline</strong>
          <button
            className="icon subtle"
            aria-expanded
            aria-label="Hide timeline"
            title="Hide timeline"
            onClick={onToggle}
          >
            <ChevronDown size={16} />
          </button>
        </div>
        <span>Click or drag across sessions</span>
        <span>{modifier}click adds more</span>
        <div className="session-gap">
          <span>New session after</span>
          <div className="segmented" role="group" aria-label="Break that starts a new session">
            {GAPS.map(([minutes, label]) => (
              <button key={minutes} aria-pressed={gap === minutes} onClick={() => onGap(minutes)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div
        className="track"
        ref={track}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
      >
        {days.map((day, i) => {
          const first = starts[i]
          const last = first + day.sessions.length - 1
          const date = new Date(`${day.key}T12:00:00`)
          const newMonth = i === 0 || days[i - 1].key.slice(0, 7) !== day.key.slice(0, 7)

          return (
            <div
              key={day.key}
              className="day"
              style={{ flex: `${day.sessions.length} 0 ${day.sessions.length * 22}px` }}
            >
              <div className="day-sessions">
                {day.sessions.map((session, j) => {
                  const index = first + j
                  const count = session.reduce((n, item) => n + (selected.has(item.id) ? 1 : 0), 0)
                  const pick = selectable(session)
                  const complete = pick.every((item) => selected.has(item.id))
                  const dragged =
                    drag &&
                    index >= Math.min(drag.from, drag.to) &&
                    index <= Math.max(drag.from, drag.to)
                  const state = dragged || complete ? ' on' : count ? ' partial' : ''
                  const imported = session.filter((item) => item.importedAt).length
                  const filled = (dragged ? pick.length : count) / session.length
                  // Imported files that are not selected stay grey below the selected share.
                  const grey = dragged
                    ? (session.length - pick.length) / session.length
                    : session.filter((item) => item.importedAt && !selected.has(item.id)).length /
                      session.length
                  const label =
                    `${formatTimes(session)}, ${formatCount(session)}` +
                    (imported ? `, ${imported} already imported` : '')

                  return (
                    <button
                      key={session[0].id}
                      className={`session${state}`}
                      aria-pressed={complete}
                      aria-label={`${formatDay(day.key)}, ${label}`}
                      title={`${formatDay(day.key)}\n${label}`}
                      // Pointer clicks are handled by the track; this covers Enter and Space.
                      onClick={(e) =>
                        e.detail === 0 && onRange(index, index, e.ctrlKey || e.metaKey)
                      }
                    >
                      <span className="bar">
                        <i style={{ height: `${(session.length / largest) * 100}%` }}>
                          <s style={{ height: `${grey * 100}%` }} />
                          <u style={{ bottom: `${grey * 100}%`, height: `${filled * 100}%` }} />
                        </i>
                      </span>
                    </button>
                  )
                })}
              </div>
              <button
                className="day-label"
                aria-label={`Select ${formatDay(day.key)}`}
                title={`Select ${formatDay(day.key)}: ${formatCount(day.items)}`}
                onClick={(e) => onRange(first, last, e.ctrlKey || e.metaKey)}
              >
                <b>{date.getDate()}</b>
                <small>{newMonth && date.toLocaleDateString(undefined, { month: 'short' })}</small>
              </button>
            </div>
          )
        })}
      </div>
    </footer>
  )
}
