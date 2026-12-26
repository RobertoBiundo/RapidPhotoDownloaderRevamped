import { Folder, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { mediaTypes, type Destination, type ImportPlan } from '../templates'
import type { MediaItem } from '../types'
import { ConfirmDialog } from './ConfirmDialog'
import { DestinationDialog } from './DestinationDialog'

type Props = {
  files: MediaItem[]
  destinations: Destination[]
  active: ReadonlySet<number>
  plan: ImportPlan
  onToggleDestination: (id: number) => void
  onSaveDestination: (destination: Destination) => void
  onDeleteDestination: (id: number) => void
}

export function DestinationPanel(props: Props) {
  const { files, destinations, active, plan } = props
  const [editing, setEditing] = useState<Destination | null>(null)
  const [deleting, setDeleting] = useState<Destination | null>(null)
  const { folders } = plan
  const example = files[0]

  function add() {
    setEditing({
      id: Math.max(0, ...destinations.map((d) => d.id)) + 1,
      path: '~/Pictures',
      types: example ? mediaTypes(example) : ['RAW'],
      subfolders: '{YYYY}/{YYYY}-{MM}-{DD} {job}',
      fileName: '',
    })
  }

  return (
    <>
      <h3>Save to</h3>
      {destinations.map((destination) => (
        <div
          key={destination.id}
          className={`destination-card${plan.conflicting.has(destination.id) ? ' conflict' : ''}`}
        >
          <label>
            <input
              type="checkbox"
              checked={active.has(destination.id)}
              onChange={() => props.onToggleDestination(destination.id)}
            />
            <div>
              <strong>{destination.path}</strong>
              <span className="types">
                {destination.types.map((type) => (
                  <i key={type}>{type}</i>
                ))}
              </span>
              <code>{destination.subfolders || 'No subfolders'}</code>
              {destination.fileName && <code>File: {destination.fileName}</code>}
            </div>
          </label>
          <div className="card-actions">
            <button
              className="icon subtle"
              aria-label={`Edit destination ${destination.path}`}
              title="Edit"
              onClick={() => setEditing(destination)}
            >
              <Pencil size={14} />
            </button>
            <button
              className="icon subtle"
              aria-label={`Delete destination ${destination.path}`}
              title="Delete"
              onClick={() => setDeleting(destination)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
      <button className="secondary add" onClick={add}>
        <Plus size={15} /> New destination
      </button>

      <h3 id="folders-title">Folders to create</h3>
      {folders.length ? (
        // Focusable so the keyboard can scroll it.
        <ul className="folders" tabIndex={0} aria-labelledby="folders-title">
          {folders.map(([path, count]) => (
            <li key={path} title={path}>
              <Folder size={15} />
              <span>{path}</span>
              <em>{count}</em>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">
          {files.length
            ? 'No folders yet: tick a destination for the selected files.'
            : 'Select files to see which folders will be created.'}
        </p>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete destination?"
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            props.onDeleteDestination(deleting.id)
            setDeleting(null)
          }}
        >
          <p>
            <strong>{deleting.path}</strong> ({deleting.types.join(', ')}) and its subfolder
            template will be removed from this list.
          </p>
          <p>The folder and the files in it are not touched.</p>
        </ConfirmDialog>
      )}

      {editing && (
        <DestinationDialog
          destination={editing}
          isNew={!destinations.some((d) => d.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(destination) => {
            props.onSaveDestination(destination)
            setEditing(null)
          }}
        />
      )}
    </>
  )
}
