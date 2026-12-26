import { useEffect, useRef, useState } from 'react'
import { on, request } from './bridge'
import type { AppInfo, MediaItem, SourceList } from './types'

export type SourceStatus = 'empty' | 'scanning' | 'ready' | 'unavailable' | 'error'

// Which source is open, its files, and what happens as cards and folders come and go.
export function useSources(info: AppInfo | null, busy: boolean, onReset: () => void) {
  const [sources, setSources] = useState<SourceList | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [status, setStatus] = useState<SourceStatus>('empty')
  const [items, setItems] = useState<MediaItem[]>([])
  const [scan, setScan] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)
  const cards = useRef<ReadonlySet<string> | null>(null)

  function clear(next: SourceStatus) {
    setItems([])
    setScan(null)
    setError(null)
    setStatus(next)
    onReset()
  }

  function openSource(path: string) {
    const ticket = ++latest.current
    setOpen(path)
    clear('scanning')
    request<MediaItem[]>('source.open', { path }).then(
      (found) => {
        if (ticket !== latest.current) return
        setItems(found)
        setStatus('ready')
      },
      (failure: Error) => {
        if (ticket !== latest.current) return
        setError(failure.message)
        setStatus('error')
      },
    )
  }

  useEffect(() => {
    if (!info) return
    if (info.sample) {
      request<MediaItem[]>('library.get').then((found) => {
        setItems(found)
        setStatus('ready')
      })
      return
    }
    const stop = [
      on<SourceList>('sources.changed', setSources),
      on<{ done: number; total: number }>('scan.progress', setScan),
    ]
    request<SourceList>('sources.list').then((found) => {
      setSources(found)
      // Asked for on the command line.
      if (info.source) openSource(info.source)
    })
    return () => stop.forEach((unsubscribe) => unsubscribe())
    // Runs once, when the host has said what it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info])

  useEffect(() => {
    // An import from a source that vanished is left to report its own failure first.
    if (!sources || busy) return
    const present = sources.volumes.filter((v) => v.isCard).map((v) => v.path)
    const inserted = present.filter((path) => !cards.current?.has(path))
    cards.current = new Set(present)

    const current = sources.open?.path === open ? sources.open : null
    if (current && !current.available && status !== 'unavailable') {
      // A different card may have replaced the one that was open.
      if (inserted.length) openSource(inserted[0])
      else {
        latest.current++
        clear('unavailable')
      }
    } else if (current?.available && status === 'unavailable') {
      openSource(current.path)
    } else if (inserted.length && (!open || status === 'unavailable')) {
      openSource(inserted[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, status, busy])

  // Copies may have been removed while the app was in the background.
  useEffect(() => {
    if (busy || status !== 'ready') return
    function refresh() {
      const ticket = latest.current
      request<MediaItem[]>('source.history').then((found) => {
        if (ticket !== latest.current) return
        const now = new Map(found.map((item) => [item.id, item]))
        setItems((previous) => {
          const changed = previous.some((item) => {
            const update = now.get(item.id)
            return (
              update &&
              (update.importedAt !== item.importedAt || update.importedOnly !== item.importedOnly)
            )
          })
          return changed ? previous.map((item) => now.get(item.id) ?? item) : previous
        })
      })
    }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [busy, status])

  return {
    sources,
    open,
    status,
    items,
    setItems,
    scan,
    error,
    openSource,
    chooseFolder: () =>
      request<string | null>('sources.choose').then((path) => {
        if (path) openSource(path)
      }),
    forgetFolder: (path: string) => void request('sources.forget', { path }),
  }
}
