import { useState } from 'react'
import type { MediaItem } from '../types'
import { ConfirmDialog } from './ConfirmDialog'

type Props = {
  files: MediaItem[]
  onConfirm: (neverAsk: boolean) => void
  onClose: () => void
}

export function DeleteDialog({ files, onConfirm, onClose }: Props) {
  const [neverAsk, setNeverAsk] = useState(false)
  const pairs = files.filter((file) => file.pairName).length
  const what = files.length === 1 ? files[0].name : `${files.length.toLocaleString()} files`

  return (
    <ConfirmDialog title={`Delete ${what}?`} onConfirm={() => onConfirm(neverAsk)} onClose={onClose}>
      <p>
        {files.length === 1 ? 'It' : 'They'} will be permanently deleted from the source, not just
        removed from this list. This cannot be undone.
      </p>
      {pairs > 0 && (
        <p>
          {files.length === 1
            ? 'Both the RAW and the JPEG are deleted.'
            : `Includes ${pairs.toLocaleString()} RAW+JPEG ${pairs === 1 ? 'pair' : 'pairs'}: both halves are deleted.`}
        </p>
      )}
      <label>
        <input type="checkbox" checked={neverAsk} onChange={(e) => setNeverAsk(e.target.checked)} />
        Never ask again
      </label>
    </ConfirmDialog>
  )
}
