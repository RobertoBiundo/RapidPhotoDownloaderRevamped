import { useEffect, useRef, useState } from 'react'
import { request } from './bridge'
import type { Destination } from './templates'

export type Settings = {
  destinations: (Destination & { active: boolean })[]
  jobCodes: string[]
  preferences: {
    dark?: boolean
    // Null stands for the largest size.
    tileWidth?: number | null
    sessionGap?: number
    leftWidth?: number
    rightWidth?: number
    timelineHidden?: boolean
    askBeforeDelete?: boolean
    hideImported?: boolean
  }
}

// Applies the saved settings once, then saves every change.
export function useSettings(
  enabled: boolean,
  current: Settings,
  apply: (saved: Settings) => void,
  onProblem: (message: string) => void,
) {
  const [loaded, setLoaded] = useState(false)
  const saved = useRef('')
  const text = JSON.stringify(current)

  useEffect(() => {
    if (!enabled) return
    request<Settings | null>('settings.get').then(
      (settings) => {
        if (settings) apply(settings)
        setLoaded(true)
      },
      // Without what was saved, saving would overwrite it with the defaults.
      (error: Error) => onProblem(`Settings could not be loaded. ${error.message}`),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])

  useEffect(() => {
    if (!loaded || text === saved.current) return
    const timer = setTimeout(() => {
      saved.current = text
      request('settings.save', { settings: JSON.parse(text) }).catch((error: Error) =>
        onProblem(`Settings could not be saved. ${error.message}`),
      )
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, text])
}
