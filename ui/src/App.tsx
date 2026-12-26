import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { runBenchmark } from './benchmark'
import { request } from './bridge'
import { DeleteDialog } from './components/DeleteDialog'
import { GalleryBar } from './components/GalleryBar'
import { MediaGrid } from './components/MediaGrid'
import { Resizer } from './components/Resizer'
import { SettingsDialog } from './components/SettingsDialog'
import { SidePanel } from './components/SidePanel'
import { SourcesPanel } from './components/SourcesPanel'
import { Timeline } from './components/Timeline'
import { Toolbar, type Filter } from './components/Toolbar'
import { Viewer } from './components/Viewer'
import { folderName, groupByDay, numberSessions } from './format'
import { planImport, selectable, type Destination, type Target } from './templates'
import type { AppInfo, FileFailure, MediaItem } from './types'
import { useImport } from './useImport'
import { useSettings, type Settings } from './useSettings'
import { useSources } from './useSources'

const DEFAULT_DESTINATIONS: Destination[] = [
  { id: 1, path: '~/Pictures', types: ['RAW', 'JPEG'], subfolders: '{YYYY}/{YYYY}-{MM}-{DD} {job}', fileName: '' },
  { id: 2, path: '~/Videos', types: ['Video'], subfolders: '{YYYY}/{YYYY}-{MM}-{DD} {job}', fileName: '' },
]

export default function App() {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [filter, setFilter] = useState<Filter>('All')
  const [tileWidth, setTileWidth] = useState(170)
  const [dark, setDark] = useState(() => !matchMedia('(prefers-color-scheme: light)').matches)
  const [scrollTo, setScrollTo] = useState<{ id: number } | null>(null)
  const [sessionGap, setSessionGap] = useState(60)
  const [jobCodes, setJobCodes] = useState<string[]>([])
  const [jobs, setJobs] = useState<ReadonlyMap<number, string>>(new Map())
  const [destinations, setDestinations] = useState(DEFAULT_DESTINATIONS)
  const [active, setActive] = useState<ReadonlySet<number>>(new Set([1, 2]))
  const [viewing, setViewing] = useState<number | null>(null)
  const [reveal, setReveal] = useState<{ id: number } | null>(null)
  const [doomed, setDoomed] = useState<MediaItem[] | null>(null)
  const [askBeforeDelete, setAskBeforeDelete] = useState(true)
  const [leftWidth, setLeftWidth] = useState(208)
  const [rightWidth, setRightWidth] = useState(340)
  const [timelineHidden, setTimelineHidden] = useState(false)
  const [gridWidth, setGridWidth] = useState(0)
  const [hideImported, setHideImported] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const platform = info?.platform ?? 'linux'

  const importer = useImport(selected, setNotice)

  const reset = useCallback(() => {
    setSelected(new Set())
    setJobs(new Map())
    setViewing(null)
    setDoomed(null)
    setScrollTo(null)
    setReveal(null)
  }, [])
  const source = useSources(info, importer.running, reset)
  const { items, setItems } = source

  useSettings(
    !!info && !info.sample,
    {
      destinations: destinations.map((d) => ({ ...d, active: active.has(d.id) })),
      jobCodes,
      preferences: {
        dark,
        tileWidth: Number.isFinite(tileWidth) ? tileWidth : null,
        sessionGap,
        leftWidth,
        rightWidth,
        timelineHidden,
        askBeforeDelete,
        hideImported,
      },
    },
    applySettings,
    setNotice,
  )

  function applySettings({ destinations: saved, jobCodes: codes, preferences }: Settings) {
    setDestinations(
      saved.map(({ id, path, types, subfolders, fileName }) => ({
        id,
        path,
        types,
        subfolders,
        fileName,
      })),
    )
    setActive(new Set(saved.filter((d) => d.active).map((d) => d.id)))
    setJobCodes(codes)
    if (preferences.dark !== undefined) setDark(preferences.dark)
    if (preferences.tileWidth !== undefined) setTileWidth(preferences.tileWidth ?? Infinity)
    setSessionGap((current) => preferences.sessionGap ?? current)
    setLeftWidth((current) => preferences.leftWidth ?? current)
    setRightWidth((current) => preferences.rightWidth ?? current)
    setTimelineHidden(preferences.timelineHidden ?? false)
    setAskBeforeDelete(preferences.askBeforeDelete ?? true)
    setHideImported(preferences.hideImported ?? false)
  }

  useEffect(() => {
    request<AppInfo>('app.info').then(setInfo)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  useEffect(() => {
    document.documentElement.dataset.platform = platform
  }, [platform])

  useEffect(() => {
    if (info?.benchmark && items.length) runBenchmark()
  }, [info?.benchmark, items.length])

  const typed = useMemo(
    () => (filter === 'All' ? items : items.filter((i) => i.kind === filter)),
    [items, filter],
  )
  const imported = useMemo(() => typed.filter((i) => i.importedAt).length, [typed])
  const visible = useMemo(
    () => (hideImported ? typed.filter((i) => !i.importedAt) : typed),
    [typed, hideImported],
  )
  const bulk = useMemo(() => selectable(visible), [visible])
  // Numbered over all files, so filtering by type doesn't move the session breaks.
  const sessionOf = useMemo(() => numberSessions(items, sessionGap), [items, sessionGap])
  const days = useMemo(() => groupByDay(visible, sessionOf), [visible, sessionOf])
  const sessions = useMemo(() => days.flatMap((day) => day.sessions), [days])
  const ordered = useMemo(() => days.flatMap((day) => day.items), [days])
  const viewedIndex = ordered.findIndex((i) => i.id === viewing)
  const viewed = ordered[viewedIndex]
  const chosen = useMemo(() => visible.filter((i) => selected.has(i.id)), [visible, selected])
  const plan = useMemo(
    () => planImport(chosen, destinations, active, jobs),
    [chosen, destinations, active, jobs],
  )

  const select = useCallback((ids: number[], on: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }, [])

  async function importFiles(targets: Target[], overwrite: boolean) {
    const done = await importer.start(targets, overwrite)
    const updated = new Map(done.map((item) => [item.id, item]))
    setItems((previous) => previous.map((item) => updated.get(item.id) ?? item))
  }

  function applyJobCode(code: string | null) {
    setJobs((previous) => {
      const next = new Map(previous)
      for (const { id } of chosen) {
        if (code) next.set(id, code)
        else next.delete(id)
      }
      return next
    })
  }

  function createJobCode(code: string) {
    if (!jobCodes.includes(code)) setJobCodes([...jobCodes, code])
    applyJobCode(code)
  }

  function deleteJobCode(code: string) {
    setJobCodes(jobCodes.filter((c) => c !== code))
    setJobs((previous) => new Map([...previous].filter(([, value]) => value !== code)))
  }

  function toggleDestination(id: number) {
    setActive((previous) => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function saveDestination(destination: Destination) {
    setDestinations(
      destinations.some((d) => d.id === destination.id)
        ? destinations.map((d) => (d.id === destination.id ? destination : d))
        : [...destinations, destination],
    )
  }

  function deleteDestination(id: number) {
    setDestinations(destinations.filter((d) => d.id !== id))
    setActive((previous) => new Set([...previous].filter((a) => a !== id)))
  }

  function selectSessions(from: number, to: number, add: boolean) {
    const range = sessions.slice(from, to + 1)
    const ids = range.flatMap((session) => selectable(session).map((i) => i.id))
    const covered = ids.every((id) => selected.has(id))
    // Clearing a range also clears the imported files picked in it one by one.
    if (add) select(covered ? range.flat().map((i) => i.id) : ids, !covered)
    // Repeating the same range clears it.
    else setSelected(new Set(covered && selected.size === ids.length ? [] : ids))
    setViewing(null)
    setScrollTo({ id: sessions[from][0].id })
  }

  function stepViewer(delta: 1 | -1) {
    const next = ordered[viewedIndex + delta]
    if (next) setViewing(next.id)
  }

  function closeViewer() {
    setReveal({ id: viewed.id })
    setViewing(null)
  }

  function removeFiles(ids: ReadonlySet<number>) {
    const kept = (item: MediaItem) => !ids.has(item.id)
    if (viewed && !kept(viewed)) {
      const next =
        ordered.slice(viewedIndex).find(kept) ?? ordered.slice(0, viewedIndex).reverse().find(kept)
      setViewing(next?.id ?? null)
    }
    setItems((previous) => previous.filter(kept))
    // Keeping the same set when nothing selected was deleted leaves a finished import greyed out.
    setSelected((previous) =>
      [...ids].some((id) => previous.has(id))
        ? new Set([...previous].filter((id) => !ids.has(id)))
        : previous,
    )
    setJobs((previous) => new Map([...previous].filter(([id]) => !ids.has(id))))
  }

  async function deleteFiles(files: MediaItem[]) {
    try {
      const { deleted, failed } = await request<{ deleted: number[]; failed: FileFailure[] }>(
        'files.delete',
        { ids: files.map((file) => file.id) },
      )
      removeFiles(new Set(deleted))
      if (failed.length) {
        setNotice(
          `${failed.length === 1 ? '1 file' : `${failed.length} files`} could not be deleted. ${failed[0].error}`,
        )
      }
    } catch (error) {
      setNotice(`Nothing was deleted. ${(error as Error).message}`)
    }
  }

  function requestDelete(files: MediaItem[]) {
    if (askBeforeDelete) setDoomed(files)
    else deleteFiles(files)
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('dialog, input[type=text], input:not([type])')) return
      if (viewed) {
        if (event.key === 'Escape') closeViewer()
        else if (event.key === 'ArrowLeft') stepViewer(-1)
        else if (event.key === 'ArrowRight') stepViewer(1)
        // On a button or checkbox, space already does that control's job.
        else if (event.key === ' ' && !target?.closest('button, input'))
          select([viewed.id], !selected.has(viewed.id))
        else return
        event.preventDefault()
        return
      }
      const command = platform === 'macos' ? event.metaKey : event.ctrlKey
      if (command && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        select(bulk.map((i) => i.id), true)
      } else if (event.key === 'Escape') {
        setSelected(new Set())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function emptyMessage() {
    const name = source.open ? folderName(source.open) : ''
    switch (source.status) {
      case 'empty':
        return info?.sample ? null : 'Insert a memory card, or choose a folder.'
      case 'scanning':
        return source.scan
          ? `Reading files… ${source.scan.done.toLocaleString()} of ${source.scan.total.toLocaleString()}`
          : 'Reading files…'
      case 'unavailable':
        return `${name} is not available. It will reappear when connected.`
      case 'error':
        return `${name} could not be read. ${source.error}`
      default:
        if (visible.length) return null
        if (hideImported && imported) return 'Everything here has been imported already.'
        return 'No photos or videos here.'
    }
  }
  const empty = emptyMessage()

  return (
    <div
      className="app"
      style={{ '--left': `${leftWidth}px`, '--right': `${rightWidth}px` } as React.CSSProperties}
    >
      <Toolbar
        filter={filter}
        tileWidth={tileWidth}
        gridWidth={gridWidth}
        dark={dark}
        onFilter={(value) => {
          setViewing(null)
          setFilter(value)
        }}
        onTileWidth={setTileWidth}
        onToggleTheme={() => setDark(!dark)}
        onSettings={() => setShowSettings(true)}
      />
      <SourcesPanel
        sample={!!info?.sample}
        sources={source.sources}
        open={source.open}
        status={source.status}
        count={items.length}
        busy={importer.running}
        onOpen={source.openSource}
        onChoose={source.chooseFolder}
        onForget={source.forgetFolder}
      />
      <main className={`gallery${viewed ? ' viewing' : ''}`}>
        <GalleryBar
          total={visible.length}
          selectedCount={chosen.length}
          selectedImported={chosen.filter((i) => i.importedAt).length}
          imported={imported}
          hideImported={hideImported}
          allSelected={bulk.every((i) => selected.has(i.id))}
          onSelectAll={() => select(bulk.map((i) => i.id), true)}
          onDeselectAll={() => setSelected(new Set())}
          onHideImported={setHideImported}
          onDelete={() => requestDelete(chosen)}
          importing={importer.running}
        />
        {empty && (
          <p className="empty" role="status">
            {empty}
          </p>
        )}
        <MediaGrid
          days={days}
          tileWidth={tileWidth}
          selected={selected}
          jobs={jobs}
          scrollTo={scrollTo}
          reveal={reveal}
          onSelect={select}
          onRestore={setSelected}
          onOpen={setViewing}
          onWidth={setGridWidth}
        />
        {viewed && (
          <Viewer
            item={viewed}
            selected={selected.has(viewed.id)}
            hasPrevious={viewedIndex > 0}
            hasNext={viewedIndex < ordered.length - 1}
            onStep={stepViewer}
            onToggle={() => select([viewed.id], !selected.has(viewed.id))}
            onDelete={() => requestDelete([viewed])}
            onClose={closeViewer}
            importing={importer.running}
          />
        )}
        {notice && (
          <div className="notice" role="alert">
            <span>{notice}</span>
            <button className="icon" aria-label="Dismiss" onClick={() => setNotice(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </main>
      <SidePanel
        sourceKey={`${source.open}:${items[0]?.id}`}
        jobCodes={jobCodes}
        jobs={jobs}
        chosen={chosen}
        files={chosen}
        run={importer.run}
        overwrites={importer.overwrites}
        onImport={importFiles}
        onCancel={importer.cancel}
        onProblem={setNotice}
        destinations={destinations}
        active={active}
        plan={plan}
        onCreate={createJobCode}
        onApply={applyJobCode}
        onDelete={deleteJobCode}
        onToggleDestination={toggleDestination}
        onSaveDestination={saveDestination}
        onDeleteDestination={deleteDestination}
      />
      <Timeline
        days={days}
        selected={selected}
        modifier={platform === 'macos' ? '⌘' : 'Ctrl+'}
        onRange={selectSessions}
        gap={sessionGap}
        onGap={setSessionGap}
        collapsed={timelineHidden}
        onToggle={() => setTimelineHidden(!timelineHidden)}
      />
      <Resizer
        side="left"
        width={leftWidth}
        min={170}
        max={360}
        share={0.25}
        onResize={setLeftWidth}
      />
      <Resizer
        side="right"
        width={rightWidth}
        min={280}
        max={560}
        share={0.4}
        onResize={setRightWidth}
      />
      {showSettings && (
        <SettingsDialog
          askBeforeDelete={askBeforeDelete}
          onAskBeforeDelete={setAskBeforeDelete}
          onClose={() => setShowSettings(false)}
        />
      )}
      {doomed && (
        <DeleteDialog
          files={doomed}
          onClose={() => setDoomed(null)}
          onConfirm={(neverAsk) => {
            if (neverAsk) setAskBeforeDelete(false)
            deleteFiles(doomed)
            setDoomed(null)
          }}
        />
      )}
    </div>
  )
}
