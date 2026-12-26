import { ArrowLeft, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef } from 'react'
import { formatDay, formatImported, formatSize } from '../format'
import { mediaTypes } from '../templates'
import type { MediaItem } from '../types'

type Props = {
  item: MediaItem
  selected: boolean
  hasPrevious: boolean
  hasNext: boolean
  onStep: (delta: 1 | -1) => void
  onToggle: () => void
  onDelete: () => void
  onClose: () => void
  importing: boolean
}

export function Viewer(props: Props) {
  const { item } = props
  const root = useRef<HTMLDivElement>(null)

  // Keys must not keep reaching the hidden grid.
  useEffect(() => root.current!.focus(), [])

  const image = useCallback(
    (img: HTMLImageElement) => {
      img.src = `preview/${item.id}`
      return () => img.removeAttribute('src')
    },
    [item.id],
  )

  return (
    <div className="viewer" ref={root} tabIndex={-1} aria-label={item.name}>
      <div className="gallery-bar">
        <button className="secondary" onClick={props.onClose}>
          <ArrowLeft size={14} /> Back
        </button>
        <strong>{item.name}</strong>
        <span>
          {mediaTypes(item).join('+')} · {formatDay(item.capturedAt.slice(0, 10))}{' '}
          {item.capturedAt.slice(11, 16)} · {formatSize(item.sizeBytes)}
          {item.importedAt && ` · ${formatImported(item)}`}
        </span>
        <label className="push">
          <input type="checkbox" checked={props.selected} onChange={props.onToggle} />
          Selected
        </label>
        <button
          className="secondary delete"
          disabled={props.importing}
          title={props.importing ? 'Not while importing' : undefined}
          onClick={props.onDelete}
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
      <div className="stage">
        <img ref={image} alt={item.name} draggable={false} onDoubleClick={props.onClose} />
        <button
          className="nav previous"
          aria-label="Previous file"
          disabled={!props.hasPrevious}
          onClick={() => props.onStep(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="nav next"
          aria-label="Next file"
          disabled={!props.hasNext}
          onClick={() => props.onStep(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
