import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  confirmLabel?: string
  // A further choice, shown between Cancel and the confirm button.
  extra?: ReactNode
  onConfirm: () => void
  onClose: () => void
  children: ReactNode
}

export function ConfirmDialog(props: Props) {
  const { title, confirmLabel = 'Delete', extra, onConfirm, onClose, children } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    dialog.current!.showModal()
    // Enter straight after opening must not destroy anything.
    cancel.current!.focus()
  }, [])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    onConfirm()
  }

  return (
    <dialog ref={dialog} className="editor confirm" onClose={onClose} aria-labelledby="confirm-title">
      <form onSubmit={submit}>
        <h2 id="confirm-title">{title}</h2>
        {children}
        <div className="actions">
          <button ref={cancel} type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          {extra}
          <button className="destroy">{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  )
}
