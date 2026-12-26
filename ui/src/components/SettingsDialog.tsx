import { useEffect, useRef } from 'react'

type Props = {
  askBeforeDelete: boolean
  onAskBeforeDelete: (ask: boolean) => void
  onClose: () => void
}

export function SettingsDialog({ askBeforeDelete, onAskBeforeDelete, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => dialog.current!.showModal(), [])

  return (
    <dialog
      ref={dialog}
      className="editor confirm"
      onClose={onClose}
      aria-labelledby="settings-title"
    >
      <form method="dialog">
        <h2 id="settings-title">Settings</h2>
        <label>
          <input
            type="checkbox"
            checked={askBeforeDelete}
            onChange={(e) => onAskBeforeDelete(e.target.checked)}
          />
          Ask before deleting files from the source
        </label>
        <div className="actions">
          <button className="primary">Done</button>
        </div>
      </form>
    </dialog>
  )
}
