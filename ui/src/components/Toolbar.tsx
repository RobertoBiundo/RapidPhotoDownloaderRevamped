import { Aperture, Moon, Settings, Sun, ZoomIn, ZoomOut } from 'lucide-react'
import { largestTile, MIN_TILE, zoomStep } from '../zoom'

export type Filter = 'All' | 'Photo' | 'Video'

const FILTERS: [Filter, string][] = [
  ['All', 'All'],
  ['Photo', 'Photos'],
  ['Video', 'Videos'],
]

type Props = {
  filter: Filter
  tileWidth: number
  gridWidth: number
  dark: boolean
  onFilter: (filter: Filter) => void
  onTileWidth: (width: number) => void
  onToggleTheme: () => void
  onSettings: () => void
}

export function Toolbar(props: Props) {
  const largest = largestTile(props.gridWidth)
  const tile = Math.min(props.tileWidth, largest)

  return (
    <header className="toolbar">
      <div className="brand">
        <Aperture size={20} />
        Rapid Photo Downloader Revamped
      </div>
      <div className="segmented" role="group" aria-label="Filter">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={props.filter === value}
            onClick={() => props.onFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tools">
        <div className="zoom">
          <button
            className="icon"
            aria-label="Smaller thumbnails"
            disabled={tile <= MIN_TILE}
            onClick={() => props.onTileWidth(zoomStep(props.gridWidth, tile, -1))}
          >
            <ZoomOut size={17} />
          </button>
          <input
            type="range"
            min={MIN_TILE}
            max={largest}
            value={tile}
            aria-label="Thumbnail size"
            onChange={(e) => {
              const value = Number(e.target.value)
              props.onTileWidth(value >= largest ? Infinity : value)
            }}
          />
          <button
            className="icon"
            aria-label="Larger thumbnails"
            disabled={tile >= largest}
            onClick={() => props.onTileWidth(zoomStep(props.gridWidth, tile, 1))}
          >
            <ZoomIn size={17} />
          </button>
        </div>
        <button className="icon" aria-label="Toggle theme" onClick={props.onToggleTheme}>
          {props.dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={props.onSettings}>
          <Settings size={17} />
        </button>
      </div>
    </header>
  )
}
