import { useEffect, useState } from 'react'
import { on, request } from './bridge'
import { targetSize, type Target } from './templates'
import type { FileFailure, MediaItem } from './types'

export type ImportRun = {
  count: number
  bytes: number
  done: number
  startedAt: number
  now: number
  complete: boolean
  selection: ReadonlySet<number>
}

type Result = {
  copied: number
  whole: number
  items: MediaItem[]
  failed: FileFailure[]
  cancelled: boolean
}

const toHost = (targets: Target[]) =>
  targets.map(({ file, type, root, path, series }) => ({
    itemId: file.id,
    type,
    root,
    path,
    series,
  }))

export function useImport(
  selection: ReadonlySet<number>,
  onProblem: (message: string) => void,
) {
  const [run, setRun] = useState<ImportRun | null>(null)
  const running = !!run && !run.complete

  useEffect(
    () =>
      on<{ done: number; total: number }>('import.progress', ({ done, total }) =>
        setRun((previous) =>
          previous && !previous.complete
            ? {
                ...previous,
                // The host counts every byte twice: once copying, once verifying.
                bytes: total / 2,
                done: total ? done / total : 0,
                now: performance.now(),
              }
            : previous,
        ),
      ),
    [],
  )

  // Returns the items that had files copied, with what is now known of their import.
  async function start(targets: Target[], overwrite: boolean): Promise<MediaItem[]> {
    const count = new Set(targets.map((target) => target.file.id)).size
    // An estimate until the host reports.
    const bytes = targets.reduce((sum, target) => sum + targetSize(target), 0)
    const startedAt = performance.now()
    setRun({ count, bytes, done: 0, startedAt, now: startedAt, complete: false, selection })

    try {
      const result = await request<Result>('import.start', { targets: toHost(targets), overwrite })
      if (result.copied === targets.length) {
        setRun((previous) => previous && { ...previous, done: 1, complete: true })
      } else {
        setRun(null)
        const why = result.cancelled ? 'Import cancelled.' : (result.failed[0]?.error ?? '')
        onProblem(`${result.whole} of ${count} files copied and verified. ${why}`)
      }
      return result.items
    } catch (error) {
      setRun(null)
      onProblem(`Import failed. ${(error as Error).message}`)
      return []
    }
  }

  return {
    // A finished import is forgotten once the selection is no longer the one it started with.
    run: running || run?.selection === selection ? run : null,
    running,
    start,
    cancel: () => void request('import.cancel'),
    // Targets whose name is taken on disk or by another file in the same import.
    overwrites: async (targets: Target[]) => {
      const taken = await request<number[]>('import.check', { targets: toHost(targets) })
      return taken.map((index) => targets[index])
    },
  }
}
