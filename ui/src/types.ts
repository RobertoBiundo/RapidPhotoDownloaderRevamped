export type MediaItem = {
  id: number
  name: string
  kind: 'Photo' | 'Video'
  capturedAt: string
  sizeBytes: number
  // The JPEG half of a RAW+JPEG pair.
  pairName?: string | null
  pairSizeBytes?: number
  importedAt?: string | null
  // The half of a pair that was imported, when only one was.
  importedOnly?: 'RAW' | 'JPEG' | null
  // The metadata has no capture date, so capturedAt is the file's own.
  dateFromFile?: boolean
}

export type AppInfo = {
  platform: 'linux' | 'macos' | 'windows'
  benchmark: boolean
  sample: boolean
  source?: string | null
}

export type Volume = {
  path: string
  name: string
  isCard: boolean
  totalBytes: number
  freeBytes: number
}

export type SourceFolder = {
  path: string
  available: boolean
}

export type SourceList = {
  volumes: Volume[]
  folders: SourceFolder[]
  open: SourceFolder | null
}

export type FileFailure = {
  path: string
  error: string
}

export type Day = {
  key: string
  items: MediaItem[]
  // The same files, split into photo sessions.
  sessions: MediaItem[][]
}
