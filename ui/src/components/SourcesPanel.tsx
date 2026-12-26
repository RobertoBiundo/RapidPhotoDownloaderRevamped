import { Camera, FolderOpen, HardDrive, X } from 'lucide-react'
import { folderName, formatSize } from '../format'
import type { SourceList } from '../types'
import type { SourceStatus } from '../useSources'

type Props = {
  sample: boolean
  sources: SourceList | null
  open: string | null
  status: SourceStatus
  count: number
  busy: boolean
  onOpen: (path: string) => void
  onChoose: () => void
  onForget: (path: string) => void
}

export function SourcesPanel(props: Props) {
  const { open, status, busy } = props
  const volumes = props.sources?.volumes ?? []
  const folders = (props.sources?.folders ?? []).filter((folder) =>
    volumes.every((volume) => volume.path !== folder.path),
  )
  // A card that was pulled out, or a folder that was not chosen here, is in neither list.
  const unlisted =
    open && [...volumes, ...folders].every((source) => source.path !== open) ? open : null

  function detail(path: string, fallback: string) {
    if (path !== open) return fallback
    if (status === 'scanning') return 'Reading…'
    if (status === 'unavailable') return 'Not available'
    if (status === 'error') return 'Could not be read'
    return `${props.count.toLocaleString()} files`
  }

  if (props.sample) {
    return (
      <aside className="panel sources">
        <h3>Sources</h3>
        <div className="source active">
          <Camera size={18} />
          <div>
            <strong>Sample camera card</strong>
            <span>{props.count.toLocaleString()} files</span>
          </div>
        </div>
      </aside>
    )
  }

  const active = (path: string) => `source${path === open ? ' active' : ''}`

  return (
    <aside className="panel sources">
      <h3>Sources</h3>
      {volumes.map((volume) => (
        <button
          key={volume.path}
          className={active(volume.path)}
          title={volume.path}
          disabled={busy}
          onClick={() => props.onOpen(volume.path)}
        >
          {volume.isCard ? <Camera size={18} /> : <HardDrive size={18} />}
          <div>
            <strong>{volume.name}</strong>
            <span>{detail(volume.path, `${formatSize(volume.freeBytes)} free`)}</span>
            <div className="meter">
              <i style={{ width: `${(1 - volume.freeBytes / volume.totalBytes) * 100}%` }} />
            </div>
          </div>
        </button>
      ))}

      {folders.map((folder) => (
        <div className="source-row" key={folder.path}>
          <button
            className={active(folder.path)}
            title={folder.path}
            disabled={busy || !folder.available}
            onClick={() => props.onOpen(folder.path)}
          >
            <FolderOpen size={18} />
            <div>
              <strong>{folderName(folder.path)}</strong>
              <span>{detail(folder.path, folder.available ? folder.path : 'Not available')}</span>
            </div>
          </button>
          <button
            className="icon subtle forget"
            aria-label={`Remove ${folder.path} from sources`}
            title="Remove from sources"
            disabled={busy}
            onClick={() => props.onForget(folder.path)}
          >
            <X size={14} />
          </button>
        </div>
      ))}

      {unlisted && (
        <div className="source active" title={unlisted}>
          <FolderOpen size={18} />
          <div>
            <strong>{folderName(unlisted)}</strong>
            <span>{detail(unlisted, '')}</span>
          </div>
        </div>
      )}

      <button className="source" disabled={busy} onClick={props.onChoose}>
        <FolderOpen size={18} />
        <div>
          <strong>Choose folder…</strong>
        </div>
      </button>
    </aside>
  )
}
