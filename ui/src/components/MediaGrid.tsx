import { useVirtualizer } from '@tanstack/react-virtual'
import { Check, Layers, Play } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatCount, formatDay, formatImported, formatTimes } from '../format'
import { mediaTypes, selectable } from '../templates'
import type { Day, MediaItem } from '../types'
import { columnsFor, GRID_GAP as GAP, largestTile } from '../zoom'

const HEADER_HEIGHT = 52
const SESSION_HEIGHT = 38
const PADDING = 20

type Row =
  | { day: Day; session?: undefined; items?: undefined }
  | { day?: undefined; session: MediaItem[]; items?: undefined }
  | { day?: undefined; session?: undefined; items: MediaItem[] }

type Props = {
  days: Day[]
  tileWidth: number
  selected: ReadonlySet<number>
  jobs: ReadonlyMap<number, string>
  scrollTo: { id: number } | null
  reveal: { id: number } | null
  onSelect: (ids: number[], on: boolean) => void
  onRestore: (selection: ReadonlySet<number>) => void
  onOpen: (id: number) => void
  onWidth: (width: number) => void
}

type TileProps = {
  item: MediaItem
  selected: boolean
  focused: boolean
  job: string | undefined
  onClick: (item: MediaItem, range: boolean) => void
  onDoubleClick: (item: MediaItem) => void
}

const Tile = memo(function Tile(props: TileProps) {
  const { item, selected, focused, job, onClick, onDoubleClick } = props

  // Dropping src on unmount lets WebKit free the decoded bitmap without waiting for garbage collection.
  const image = useCallback(
    (img: HTMLImageElement) => {
      img.src = `thumb/${item.id}`
      return () => img.removeAttribute('src')
    },
    [item.id],
  )

  return (
    <button
      className={`tile${selected ? ' selected' : ''}${focused ? ' focused' : ''}${job ? ' has-job' : ''}${item.importedAt ? ' imported' : ''}`}
      tabIndex={-1}
      aria-pressed={selected}
      title={item.name}
      onClick={(e) => e.detail < 2 && onClick(item, e.shiftKey)}
      onDoubleClick={(e) => !e.shiftKey && onDoubleClick(item)}
    >
      <img ref={image} alt="" draggable={false} decoding="async" />
      <span className="check">
        <Check size={14} strokeWidth={3} />
      </span>
      <span className="badge">
        {item.kind === 'Video' ? <Play size={11} fill="currentColor" /> : item.pairName && <Layers size={11} />}
        {mediaTypes(item).join('+')}
      </span>
      <span className="name">{item.name}</span>
      {item.importedAt && (
        <span className="imported-badge">
          <Check size={11} strokeWidth={3} /> {formatImported(item)}
        </span>
      )}
      {job && <span className="tile-job">{job}</span>}
    </button>
  )
})

export function MediaGrid(props: Props) {
  const { days, tileWidth, selected, jobs, scrollTo, reveal, onSelect, onRestore } = props
  const { onOpen, onWidth } = props
  const scroller = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [focus, setFocus] = useState(0)
  const anchor = useRef(0)
  const beforeClick = useRef(selected)

  useLayoutEffect(() => {
    const element = scroller.current!
    const observer = new ResizeObserver(() => setWidth(element.clientWidth - PADDING * 2))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (width > 0) onWidth(width)
  }, [width, onWidth])

  const columns = columnsFor(width, Math.min(tileWidth, largestTile(width)))
  const tileHeight = Math.round(((width - GAP * (columns - 1)) / columns) * (2 / 3))

  const items = useMemo(() => days.flatMap((day) => day.items), [days])
  const rows = useMemo(() => {
    const result: Row[] = []
    for (const day of days) {
      result.push({ day })
      for (const session of day.sessions) {
        if (day.sessions.length > 1) result.push({ session })
        for (let i = 0; i < session.length; i += columns) {
          result.push({ items: session.slice(i, i + columns) })
        }
      }
    }
    return result
  }, [days, columns])

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) =>
      rows[i].items ? tileHeight + GAP : rows[i].session ? SESSION_HEIGHT : HEADER_HEIGHT,
    overscan: 4,
  })

  useEffect(() => virtualizer.measure(), [virtualizer, rows, tileHeight])

  useEffect(() => {
    if (!scrollTo) return
    let index = rows.findIndex((row) => row.items?.some((i) => i.id === scrollTo.id))
    // Include the headers above the session's first file.
    while (index > 0 && !rows[index - 1].items) index--
    if (index >= 0) virtualizer.scrollToIndex(index, { align: 'start' })
    // Only a new timeline click should move the grid, not a resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTo])

  // Returning from the large view lands on the file last shown there.
  useEffect(() => {
    if (!reveal) return
    const index = items.findIndex((i) => i.id === reveal.id)
    if (index < 0) return
    setFocus(index)
    const row = rows.findIndex((r) => r.items?.includes(items[index]))
    virtualizer.scrollToIndex(row, { align: 'auto' })
    scroller.current!.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal])

  // Deleting files can leave the focus past the end.
  const at = Math.min(focus, Math.max(0, items.length - 1))

  const clickRef = useRef<TileProps['onClick']>(null!)
  clickRef.current = (item, range) => {
    const index = items.indexOf(item)
    beforeClick.current = selected
    if (range) {
      const [from, to] = [anchor.current, index].sort((a, b) => a - b)
      onSelect(items.slice(from, to + 1).map((i) => i.id), true)
    } else {
      anchor.current = index
      onSelect([item.id], !selected.has(item.id))
    }
    setFocus(index)
    scroller.current?.focus({ preventScroll: true })
  }
  const handleClick = useCallback(
    (item: MediaItem, range: boolean) => clickRef.current(item, range),
    [],
  )

  const openRef = useRef<TileProps['onDoubleClick']>(null!)
  openRef.current = (item) => {
    // The first click of the pair toggled the selection; put it back.
    onRestore(beforeClick.current)
    onOpen(item.id)
  }
  const handleDoubleClick = useCallback((item: MediaItem) => openRef.current(item), [])

  // Up and down follow the visual rows, which restart at every session.
  function moveVertically(step: 1 | -1) {
    const id = items[at]?.id
    let row = rows.findIndex((r) => r.items?.some((i) => i.id === id))
    if (row < 0) return at
    const column = rows[row].items!.findIndex((i) => i.id === id)
    do row += step
    while (rows[row] && !rows[row].items)
    const target = rows[row]?.items
    return target ? items.indexOf(target[Math.min(column, target.length - 1)]) : at
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const current = items[at]
    if (!current) return

    if (event.key === ' ') {
      event.preventDefault()
      anchor.current = at
      onSelect([current.id], !selected.has(current.id))
      return
    }

    let next: number
    if (event.key === 'ArrowLeft') next = Math.max(0, at - 1)
    else if (event.key === 'ArrowRight') next = Math.min(items.length - 1, at + 1)
    else if (event.key === 'ArrowUp') next = moveVertically(-1)
    else if (event.key === 'ArrowDown') next = moveVertically(1)
    else return

    event.preventDefault()
    setFocus(next)
    const row = rows.findIndex((r) => r.items?.includes(items[next]))
    virtualizer.scrollToIndex(row, { align: 'auto' })
  }

  const focusedId = items[at]?.id

  return (
    <div
      className="grid"
      ref={scroller}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Files to import"
      data-grid-scroll
    >
      <div className="grid-content" style={{ height: virtualizer.getTotalSize() }}>
        {width > 0 &&
          virtualizer.getVirtualItems().map((virtual) => {
            const row = rows[virtual.index]
            const group = row.items ? undefined : (row.session ?? row.day.items)
            const pick = group && selectable(group)
            const allSelected = pick?.every((i) => selected.has(i.id))
            const toggle = () =>
              onSelect((allSelected ? group! : pick!).map((i) => i.id), !allSelected)
            return (
              <div
                key={virtual.key}
                className={row.items ? 'row' : row.session ? 'session-header' : 'day-header'}
                style={{
                  transform: `translateY(${virtual.start}px)`,
                  height: virtual.size,
                  gridTemplateColumns: row.items ? `repeat(${columns}, 1fr)` : undefined,
                }}
              >
                {row.items ? (
                  row.items.map((item) => (
                    <Tile
                      key={item.id}
                      item={item}
                      selected={selected.has(item.id)}
                      focused={item.id === focusedId}
                      job={jobs.get(item.id)}
                      onClick={handleClick}
                      onDoubleClick={handleDoubleClick}
                    />
                  ))
                ) : row.session ? (
                  <>
                    <h3>{formatTimes(row.session)}</h3>
                    <span>{formatCount(row.session)}</span>
                    <button className="link" onClick={toggle}>
                      {allSelected ? 'Deselect session' : 'Select session'}
                    </button>
                  </>
                ) : (
                  <>
                    <h2>{formatDay(row.day.key)}</h2>
                    <span>
                      {row.day.sessions.length > 1
                        ? `${row.day.sessions.length} sessions`
                        : formatTimes(row.day.items)}
                      {' · '}
                      {formatCount(row.day.items)}
                    </span>
                    <button className="link" onClick={toggle}>
                      {allSelected ? 'Deselect day' : 'Select day'}
                    </button>
                  </>
                )}
              </div>
            )
          })}
      </div>
    </div>
  )
}
