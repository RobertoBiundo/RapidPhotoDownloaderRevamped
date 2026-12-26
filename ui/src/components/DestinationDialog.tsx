import { useEffect, useRef, useState } from 'react'
import { request } from '../bridge'
import {
  folderFor,
  MEDIA_TYPES,
  targetName,
  TOKEN_GROUPS,
  tokenValues,
  unknownTokens,
  type Destination,
  type MediaType,
} from '../templates'
import type { MediaItem } from '../types'

const EXAMPLE_JOB = 'Wedding'
const EXTENSIONS: Record<MediaType, string> = { RAW: 'CR3', JPEG: 'JPG', Video: 'MP4' }

type Props = {
  destination: Destination
  isNew: boolean
  onSave: (destination: Destination) => void
  onClose: () => void
}

export function DestinationDialog({ destination, isNew, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const template = useRef<HTMLInputElement>(null)
  const nameTemplate = useRef<HTMLInputElement>(null)
  // The template the items in the side panel are added to.
  const focused = useRef<'folder' | 'name'>('folder')
  const [path, setPath] = useState(destination.path)
  const [types, setTypes] = useState(destination.types)
  const [subfolders, setSubfolders] = useState(destination.subfolders)
  const [fileName, setFileName] = useState(destination.fileName)

  useEffect(() => dialog.current!.showModal(), [])

  const unknown = [...unknownTokens(subfolders), ...unknownTokens(fileName, 'name')]
  const separator = /[/\\]/.test(fileName)
  const valid = path.trim() && types.length && !unknown.length && !separator

  const example = (type: MediaType): MediaItem => ({
    id: 0,
    name: `IMG_0001.${EXTENSIONS[type]}`,
    kind: type === 'Video' ? 'Video' : 'Photo',
    capturedAt: '2026-12-24T18:00:00',
    sizeBytes: 0,
  })
  const sample = types[0] ?? 'RAW'
  const values: Record<string, string> = {
    ...tokenValues(example(sample), sample, EXAMPLE_JOB),
    seq: '0001',
  }
  const previews = [
    ...new Set(
      (types.length ? types : MEDIA_TYPES).flatMap((type) =>
        [EXAMPLE_JOB, undefined].map((job) => {
          const folder = folderFor({ path: path.trim(), subfolders }, example(type), type, job)
          if (!fileName.trim()) return folder
          const name = targetName(fileName, example(type), type, job)
          return `${folder}/${name.replaceAll('{seq}', '0001')}`
        }),
      ),
    ),
  ]

  function toggle(type: MediaType) {
    setTypes(MEDIA_TYPES.filter((t) => (t === type) !== types.includes(t)))
  }

  function insert(token: string, nameOnly?: boolean) {
    const toName = nameOnly || focused.current === 'name'
    const input = (toName ? nameTemplate : template).current!
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? start
    const text = `{${token}}`
    input.setRangeText(text, start, end, 'end')
    if (toName) setFileName(input.value)
    else setSubfolders(input.value)
    input.focus()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (valid) onSave({ id: destination.id, path: path.trim(), types, subfolders, fileName })
  }

  return (
    <dialog ref={dialog} className="editor" onClose={onClose} aria-labelledby="editor-title">
      <form onSubmit={submit}>
        <h2 id="editor-title">{isNew ? 'New destination' : 'Edit destination'}</h2>

        <div className="editor-columns">
          <div className="editor-fields">
            <div className="field">
              Folder
              <span className="inline">
                <input
                  type="text"
                  value={path}
                  placeholder="~/Pictures"
                  aria-label="Folder"
                  onChange={(e) => setPath(e.target.value)}
                />
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    request<string | null>('folder.choose', { start: path.trim() }).then(
                      (chosen) => chosen && setPath(chosen),
                    )
                  }
                >
                  Browse…
                </button>
              </span>
            </div>

            <div className="field" role="group" aria-label="Media types">
              Applies to
              <span className="inline">
                {MEDIA_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="chip"
                    aria-pressed={types.includes(type)}
                    onClick={() => toggle(type)}
                  >
                    {type}
                  </button>
                ))}
              </span>
            </div>

            <label className="field">
              Subfolders
              <input
                ref={template}
                type="text"
                value={subfolders}
                spellCheck={false}
                placeholder="{YYYY}/{MM} {job}"
                onFocus={() => (focused.current = 'folder')}
                onChange={(e) => setSubfolders(e.target.value)}
              />
            </label>

            <label className="field">
              File name
              <input
                ref={nameTemplate}
                type="text"
                value={fileName}
                spellCheck={false}
                placeholder="Keep the original name"
                onFocus={() => (focused.current = 'name')}
                onChange={(e) => setFileName(e.target.value)}
              />
            </label>

            <div className="field">
              Example
              <div className="preview">
                {unknown.length ? (
                  <span className="danger">Unknown: {unknown.join(' ')}</span>
                ) : separator ? (
                  <span className="danger">A file name cannot contain / or \</span>
                ) : (
                  previews.map((folder) => <span key={folder}>{folder}</span>)
                )}
              </div>
            </div>
          </div>

          <aside className="token-panel" aria-label="Template items">
            {TOKEN_GROUPS.map((group) => (
              <section key={group.title}>
                <h3>{group.title}</h3>
                {group.tokens.map((token) => (
                  <button key={token.name} type="button" onClick={() => insert(token.name, group.nameOnly)}>
                    <code>{`{${token.name}}`}</code>
                    <span>{token.label}</span>
                    <em>{values[token.name]}</em>
                  </button>
                ))}
              </section>
            ))}
          </aside>
        </div>

        <div className="actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={!valid}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
