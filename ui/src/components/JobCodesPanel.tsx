import { Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { MediaItem } from '../types'

type Props = {
  jobCodes: string[]
  jobs: ReadonlyMap<number, string>
  chosen: MediaItem[]
  onCreate: (code: string) => void
  onApply: (code: string | null) => void
  onDelete: (code: string) => void
}

export function JobCodesPanel({ jobCodes, jobs, chosen, onCreate, onApply, onDelete }: Props) {
  const [draft, setDraft] = useState('')

  const counts = new Map<string, number>()
  for (const code of jobs.values()) counts.set(code, (counts.get(code) ?? 0) + 1)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    // Job codes become part of folder names.
    const code = draft.replace(/[/\\]/g, '-').trim()
    if (!code) return
    onCreate(code)
    setDraft('')
  }

  return (
    <>
      <form className="new-job" onSubmit={submit}>
        <input
          type="text"
          value={draft}
          placeholder="New job code…"
          aria-label="New job code"
          maxLength={60}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="icon" aria-label="Add job code" disabled={!draft.trim()}>
          <Plus size={16} />
        </button>
      </form>

      {jobCodes.map((code) => (
        <div className="job-row" key={code}>
          <button className="job" disabled={!chosen.length} onClick={() => onApply(code)}>
            <span>{code}</span>
            <em>{counts.get(code) ?? ''}</em>
          </button>
          <button
            className="icon subtle"
            aria-label={`Delete job code ${code}`}
            title="Delete job code"
            onClick={() => onDelete(code)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}

      {chosen.some((item) => jobs.has(item.id)) && (
        <button className="job remove" onClick={() => onApply(null)}>
          <X size={14} />
          <span>Clear from selected</span>
        </button>
      )}

      <p className="note">
        {chosen.length
          ? `Click a job code to apply it to ${chosen.length.toLocaleString()} selected.`
          : 'Select files, then click a job code.'}
      </p>
    </>
  )
}
