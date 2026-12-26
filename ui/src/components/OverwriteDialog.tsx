import type { Target } from '../templates'
import { ConfirmDialog } from './ConfirmDialog'

const SHOWN = 5

type Props = {
  overwrites: Target[]
  // Null when skipping would leave nothing to import.
  onSkip: (() => void) | null
  onOverwrite: () => void
  onClose: () => void
}

export function OverwriteDialog({ overwrites, onSkip, onOverwrite, onClose }: Props) {
  const one = overwrites.length === 1

  return (
    <ConfirmDialog
      title={`${overwrites.length.toLocaleString()} ${one ? 'file' : 'files'} would be overwritten`}
      confirmLabel="Overwrite"
      extra={
        onSkip && (
          <button type="button" className="secondary" onClick={onSkip}>
            Skip {one ? 'it' : 'these'}
          </button>
        )
      }
      onConfirm={onOverwrite}
      onClose={onClose}
    >
      <p>
        {one ? 'This name is' : 'These names are'} already taken at the destination, or shared by two
        selected files:
      </p>
      <ul className="overwrites">
        {overwrites.slice(0, SHOWN).map((target, i) => (
          <li key={i}>{target.path}</li>
        ))}
      </ul>
      {overwrites.length > SHOWN && <p>and {(overwrites.length - SHOWN).toLocaleString()} more</p>}
    </ConfirmDialog>
  )
}
