type Props = {
  side: 'left' | 'right'
  width: number
  min: number
  max: number
  // Share of the window the panel may take; matches the limit in the stylesheet.
  share: number
  onResize: (width: number) => void
}

const STEP = 16

export function Resizer({ side, width, min, max, share, onResize }: Props) {
  const resize = (next: number) =>
    onResize(Math.round(Math.max(min, Math.min(next, max, window.innerWidth * share))))

  function onPointerDown(event: React.PointerEvent) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    resize(side === 'left' ? event.clientX : window.innerWidth - event.clientX)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    const grows = (event.key === 'ArrowRight') === (side === 'left')
    resize(width + (grows ? STEP : -STEP))
  }

  return (
    <div
      className={`resizer ${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${side} panel`}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  )
}
