import { Trash2 } from 'lucide-react'

type Props = {
  total: number
  selectedCount: number
  selectedImported: number
  // Files of the current type imported before, whether or not they are hidden.
  imported: number
  hideImported: boolean
  // Everything "Select new" or "Select all" would pick is picked already.
  allSelected: boolean
  onSelectAll: () => void
  onDeselectAll: () => void
  onHideImported: (hide: boolean) => void
  onDelete: () => void
  importing: boolean
}

export function GalleryBar(props: Props) {
  const { total, selectedCount, imported, importing } = props
  const count = selectedCount.toLocaleString()

  let summary = `${total.toLocaleString()} files`
  if (selectedCount) {
    summary = !imported
      ? `${count} of ${total.toLocaleString()} selected`
      : `${count} ${props.selectedImported ? 'selected' : 'new selected'}`
  }
  if (imported) summary += ` · ${imported.toLocaleString()} already imported`

  return (
    <div className="gallery-bar" role="toolbar" aria-label="Selection">
      <button className="secondary" disabled={props.allSelected} onClick={props.onSelectAll}>
        {imported && (props.hideImported || imported < total) ? 'Select new' : 'Select all'}
      </button>
      <button className="secondary" disabled={!selectedCount} onClick={props.onDeselectAll}>
        Deselect all
      </button>
      <span>{summary}</span>
      <div className="end">
        {(imported > 0 || props.hideImported) && (
          <label>
            <input
              type="checkbox"
              checked={props.hideImported}
              onChange={(e) => props.onHideImported(e.target.checked)}
            />
            Hide imported
          </label>
        )}
        <button
          className="secondary delete"
          disabled={!selectedCount || importing}
          title={importing ? 'Not while importing' : undefined}
          onClick={props.onDelete}
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
    </div>
  )
}
