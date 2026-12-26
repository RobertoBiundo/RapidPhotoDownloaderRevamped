import { ArrowDownToLine, Check, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { formatSize, formatTimeLeft } from '../format'
import { targetSize, type ImportPlan, type Target } from '../templates'
import type { MediaItem } from '../types'
import type { ImportRun } from '../useImport'
import { OverwriteDialog } from './OverwriteDialog'

type Props = {
  files: MediaItem[]
  plan: ImportPlan
  run: ImportRun | null
  overwrites: (targets: Target[]) => Promise<Target[]>
  onImport: (targets: Target[], overwrite: boolean) => void
  onCancel: () => void
  onProblem: (message: string) => void
}

export function ImportBar({ files, plan, run, overwrites, onImport, onCancel, onProblem }: Props) {
  const [clashes, setClashes] = useState<{ taken: Target[]; targets: Target[] } | null>(null)
  const [checking, setChecking] = useState(false)

  if (run) return <ImportProgress run={run} onCancel={onCancel} />

  // A clash between destinations is worth showing even before anything is selected.
  const problem = files.length || plan.conflicting.size ? plan.problem : null
  const warning = !problem && files.length ? plan.warning : null
  const bytes = problem
    ? files.reduce((sum, file) => sum + file.sizeBytes, 0)
    : plan.targets.reduce((sum, target) => sum + targetSize(target), 0)
  const taken = new Set(clashes?.taken)
  const kept = clashes?.targets.filter((target) => !taken.has(target)) ?? []

  async function check() {
    const targets = plan.targets
    setChecking(true)
    try {
      const found = await overwrites(targets)
      if (found.length) setClashes({ taken: found, targets })
      else onImport(targets, false)
    } catch (error) {
      onProblem((error as Error).message)
    } finally {
      setChecking(false)
    }
  }

  function proceed(targets: Target[], overwrite: boolean) {
    setClashes(null)
    onImport(targets, overwrite)
  }

  return (
    <div className="import">
      <div className="import-summary">
        <strong>
          {files.length ? `${files.length.toLocaleString()} selected` : 'Nothing selected'}
        </strong>
        <span className={problem ? 'danger' : undefined} role="status">
          {problem ?? (files.length ? formatSize(bytes) : 'Select files to import')}
        </span>
        {warning && (
          <span className="warning" role="status">
            <TriangleAlert size={13} /> {warning}
          </span>
        )}
      </div>
      <button className="primary" disabled={!files.length || !!problem || checking} onClick={check}>
        <ArrowDownToLine size={18} />
        Import
      </button>
      {clashes && (
        <OverwriteDialog
          overwrites={clashes.taken}
          onSkip={kept.length ? () => proceed(kept, false) : null}
          onOverwrite={() => proceed(clashes.targets, true)}
          onClose={() => setClashes(null)}
        />
      )}
    </div>
  )
}

function ImportProgress({ run, onCancel }: { run: ImportRun; onCancel: () => void }) {
  const percent = Math.floor(run.done * 100)
  const elapsed = (run.now - run.startedAt) / 1000
  const count = `${run.count.toLocaleString()} ${run.count === 1 ? 'file' : 'files'}`
  const label = `Importing… ${percent}%`

  return (
    <div className="import">
      <div className="import-summary">
        <strong>
          {run.complete ? 'Imported' : 'Importing'} {count}
        </strong>
        {!run.complete && (
          <em>
            {elapsed > 1 && run.done > 0
              ? formatTimeLeft((elapsed * (1 - run.done)) / run.done)
              : 'Estimating…'}
          </em>
        )}
        <span>
          {run.complete
            ? `${formatSize(run.bytes)}, verified`
            : `${formatSize(run.bytes * run.done)} of ${formatSize(run.bytes)}`}
        </span>
      </div>
      {run.complete ? (
        <button className="primary done" disabled>
          <Check size={18} />
          Import complete
        </button>
      ) : (
        <div className="progress-row">
          <div
            className="progress"
            role="progressbar"
            aria-label="Import progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            style={{ '--done': `${percent}%` } as React.CSSProperties}
          >
            <b>{label}</b>
            {/* Same text in the dark-on-accent colours, clipped to the filled part. */}
            <b aria-hidden>{label}</b>
          </div>
          <button className="icon" aria-label="Cancel import" title="Cancel import" onClick={onCancel}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  )
}
