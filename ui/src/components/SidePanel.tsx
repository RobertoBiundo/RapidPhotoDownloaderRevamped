import { useState, type ComponentProps } from 'react'
import { DestinationPanel } from './DestinationPanel'
import { ImportBar } from './ImportBar'
import { JobCodesPanel } from './JobCodesPanel'

const TABS = [
  ['jobs', 'Job Codes'],
  ['destination', 'Destination'],
] as const

type Props = ComponentProps<typeof JobCodesPanel> &
  ComponentProps<typeof DestinationPanel> &
  // A new source starts the import bar afresh, dropping any open question about the old one.
  ComponentProps<typeof ImportBar> & { sourceKey: string }

export function SidePanel(props: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('jobs')

  return (
    <aside className="side">
      <div className="tabs" role="tablist">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            id={`tab-${value}`}
            role="tab"
            aria-selected={tab === value}
            aria-controls={`panel-${value}`}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Both stay mounted so a half-typed job code survives switching tabs. */}
      <div className="panel" id="panel-jobs" role="tabpanel" aria-labelledby="tab-jobs" hidden={tab !== 'jobs'}>
        <JobCodesPanel {...props} />
      </div>
      <div
        className="panel"
        id="panel-destination"
        role="tabpanel"
        aria-labelledby="tab-destination"
        hidden={tab !== 'destination'}
      >
        <DestinationPanel {...props} />
      </div>
      <ImportBar key={props.sourceKey} {...props} />
    </aside>
  )
}
