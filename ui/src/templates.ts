import type { MediaItem } from './types'

export const MEDIA_TYPES = ['RAW', 'JPEG', 'Video'] as const

export type MediaType = (typeof MEDIA_TYPES)[number]

export type Destination = {
  id: number
  path: string
  types: MediaType[]
  subfolders: string
  // Empty keeps the original names.
  fileName: string
}

// The host replaces {seq} in the path with a number, carrying on from the names matching series.
export type Target = {
  file: MediaItem
  type: MediaType
  root: string
  path: string
  series?: string
}

export type ImportPlan = {
  folders: [string, number][]
  targets: Target[]
  // Why the import cannot start, or null when it can.
  problem: string | null
  // What to know before an import that can start all the same.
  warning: string | null
  conflicting: ReadonlySet<number>
}

// The case of a media type or extension token sets the case of its value.
export const TOKEN_GROUPS = [
  {
    title: 'Date taken',
    tokens: [
      { name: 'YYYY', label: 'Year' },
      { name: 'YY', label: 'Year, short' },
      { name: 'MM', label: 'Month' },
      { name: 'Month', label: 'Month name' },
      { name: 'DD', label: 'Day' },
    ],
  },
  {
    title: 'Today',
    tokens: [
      { name: 'cYYYY', label: 'Year' },
      { name: 'cYY', label: 'Year, short' },
      { name: 'cMM', label: 'Month' },
      { name: 'cMonth', label: 'Month name' },
      { name: 'cDD', label: 'Day' },
    ],
  },
  { title: 'Job', tokens: [{ name: 'job', label: 'Job code' }] },
  {
    title: 'Applies to',
    tokens: [
      { name: 'AT', label: 'Upper case' },
      { name: 'At', label: 'Capitalised' },
      { name: 'at', label: 'Lower case' },
    ],
  },
  {
    title: 'Extension',
    tokens: [
      { name: 'EXT', label: 'Upper case' },
      { name: 'ext', label: 'Lower case' },
    ],
  },
  {
    title: 'File name only',
    nameOnly: true,
    tokens: [
      { name: 'org', label: 'Original name' },
      { name: 'seq', label: 'Sequence number' },
    ],
  },
]

const namesOf = (groups: typeof TOKEN_GROUPS) =>
  groups.flatMap((group) => group.tokens.map((token) => token.name))

const FILE_NAME_TOKENS = namesOf(TOKEN_GROUPS)
const FOLDER_TOKENS = namesOf(TOKEN_GROUPS.filter((group) => !group.nameOnly))

const TAKEN_DATE = /\{(YYYY|YY|MM|Month|DD)\}/

export function mediaTypes(item: MediaItem): MediaType[] {
  if (item.kind === 'Video') return ['Video']
  if (/\.(jpe?g|heic|heif)$/i.test(item.name)) return ['JPEG']
  return item.pairName ? ['RAW', 'JPEG'] : ['RAW']
}

export function unknownTokens(template: string, part: 'folder' | 'name' = 'folder'): string[] {
  const known = part === 'name' ? FILE_NAME_TOKENS : FOLDER_TOKENS
  return [...template.matchAll(/\{([^{}]*)\}/g)]
    .filter(([, name]) => !known.includes(name))
    .map(([token]) => token)
}

const monthName = (date: Date) => date.toLocaleString('en', { month: 'long' })
const twoDigits = (value: number) => String(value).padStart(2, '0')

export function tokenValues(
  item: MediaItem,
  type: MediaType,
  job: string | undefined,
  today = new Date(),
): Record<string, string> {
  const date = item.capturedAt
  const name = fileName(item, type)
  const dot = name.lastIndexOf('.')
  const ext = name.slice(dot + 1)
  const year = String(today.getFullYear())
  return {
    YYYY: date.slice(0, 4),
    YY: date.slice(2, 4),
    MM: date.slice(5, 7),
    Month: monthName(new Date(`${date.slice(0, 10)}T12:00:00`)),
    DD: date.slice(8, 10),
    cYYYY: year,
    cYY: year.slice(2),
    cMM: twoDigits(today.getMonth() + 1),
    cMonth: monthName(today),
    cDD: twoDigits(today.getDate()),
    job: job ?? '',
    AT: type.toUpperCase(),
    At: type[0] + type.slice(1).toLowerCase(),
    at: type.toLowerCase(),
    EXT: ext.toUpperCase(),
    ext: ext.toLowerCase(),
    org: name.slice(0, dot),
  }
}

export function folderFor(
  destination: Pick<Destination, 'path' | 'subfolders'>,
  item: MediaItem,
  type: MediaType,
  job: string | undefined,
  today?: Date,
): string {
  const values = tokenValues(item, type, job, today)
  const parts = destination.subfolders
    .split('/')
    .map((part) =>
      part
        .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token)
        // An empty token, such as a missing job code, must not leave a dangling separator.
        .replace(/^[\s_-]+|[\s_-]+$/g, ''),
    )
    .filter((part) => part && part !== '.' && part !== '..')
  return [destination.path.replace(/\/+$/, ''), ...parts].join('/')
}

const withoutJob = (template: string) => template.replace(/[\s_-]*\{job\}/g, '')
const trimName = (template: string) => template.replace(/^[\s_.-]+|[\s_.-]+$/g, '')

// The extension stays as it is unless the template ends with one of its own. {seq} is left for
// the host to number.
export function targetName(
  template: string,
  item: MediaItem,
  type: MediaType,
  job: string | undefined,
  today?: Date,
): string {
  const original = fileName(item, type)
  if (!template.trim()) return original
  const values = tokenValues(item, type, job, today)
  const own = /\.\{(ext|EXT)\}$/.exec(template)
  const body = own ? template.slice(0, own.index) : template
  const stem = trimName(job ? body : withoutJob(body)).replace(
    /\{(\w+)\}/g,
    (token, name) => values[name]?.replace(/[/\\]/g, '-') ?? token,
  )
  const extension = own ? values[own[1]] : original.slice(original.lastIndexOf('.') + 1)
  return `${stem || values.org}.${extension}`
}

const SERIES: Record<string, string> = {
  YYYY: '\\d{4}',
  YY: '\\d{2}',
  MM: '\\d{2}',
  Month: '[a-z]+',
  DD: '\\d{2}',
  cYYYY: '\\d{4}',
  cYY: '\\d{2}',
  cMM: '\\d{2}',
  cMonth: '[a-z]+',
  cDD: '\\d{2}',
  job: '.*',
  AT: '[a-z]+',
  At: '[a-z]+',
  at: '[a-z]+',
  EXT: '[a-z0-9]+',
  ext: '[a-z0-9]+',
  // Camera names hold digits, which keeps "DSC_1234" from reading as "DSC" and number 1234.
  org: '.*\\d.*',
  seq: '(\\d{4,})',
}

// What names made from this template look like, so that numbering can carry on from them.
export function seriesFor(template: string): string | undefined {
  if (!template.includes('{seq}')) return undefined
  const body = template.replace(/\.\{(ext|EXT)\}$/, '')
  const pattern = (text: string) =>
    trimName(text)
      .split(/(\{\w+\})/)
      .map((part) => {
        const token = /^\{(\w+)\}$/.exec(part)
        return token ? SERIES[token[1]] : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      })
      .join('')
  const variants = body.includes('{job}') ? [body, withoutJob(body)] : [body]
  return `^(?:${variants.map(pattern).join('|')})$`
}

export function fileName(item: MediaItem, type: MediaType): string {
  return type === 'JPEG' && item.pairName ? item.pairName : item.name
}

export function targetSize({ file, type }: Target): number {
  if (!file.pairName) return file.sizeBytes
  const jpeg = file.pairSizeBytes ?? 0
  return type === 'JPEG' ? jpeg : file.sizeBytes - jpeg
}

// Files not imported before, or all of them if there is none, so they can be imported again.
export function selectable(files: MediaItem[]): MediaItem[] {
  const fresh = files.filter((file) => !file.importedAt)
  return fresh.length ? fresh : files
}

export function planImport(
  files: MediaItem[],
  destinations: Destination[],
  active: ReadonlySet<number>,
  jobs: ReadonlyMap<number, string>,
): ImportPlan {
  const selected = destinations.filter((d) => active.has(d.id))
  const owners = new Map(
    MEDIA_TYPES.map((type) => [type, selected.filter((d) => d.types.includes(type))]),
  )
  const overlapping = MEDIA_TYPES.filter((type) => owners.get(type)!.length > 1)
  const conflicting = new Set(overlapping.flatMap((type) => owners.get(type)!.map((d) => d.id)))

  const counts = new Map<string, number>()
  const targets: Target[] = []
  const missing = new Set<MediaType>()
  // Halves of RAW+JPEG pairs that stay behind because only the other half has a destination.
  const left = new Map<MediaType, number>()
  const today = new Date()
  const undated = new Set<number>()
  const renamed = new Map<string, number>()
  for (const file of files) {
    const types = mediaTypes(file)
    const uncovered = types.filter((type) => !owners.get(type)!.length)
    for (const type of uncovered) {
      if (uncovered.length === types.length) missing.add(type)
      else left.set(type, (left.get(type) ?? 0) + 1)
    }
    for (const type of types) {
      const [owner, other] = owners.get(type)!
      if (!owner || other) continue
      const job = jobs.get(file.id)
      const folder = folderFor(owner, file, type, job, today)
      const name = targetName(owner.fileName, file, type, job, today)
      const path = `${folder}/${name}`
      counts.set(folder, (counts.get(folder) ?? 0) + 1)
      targets.push({ file, type, root: owner.path, path, series: seriesFor(owner.fileName) })
      if (file.dateFromFile && TAKEN_DATE.test(owner.subfolders + owner.fileName)) {
        undated.add(file.id)
      }
      if (owner.fileName.trim() && !name.includes('{seq}')) {
        renamed.set(path.toLowerCase(), (renamed.get(path.toLowerCase()) ?? 0) + 1)
      }
    }
  }
  const same = [...renamed.values()].reduce((sum, count) => sum + (count > 1 ? count : 0), 0)

  let problem: string | null = null
  if (overlapping.length) problem = `Conflict: ${overlapping.join(', ')} in more than one destination`
  else if (!selected.length) problem = 'Select a destination'
  else if (missing.size) {
    problem = `No destination for ${MEDIA_TYPES.filter((type) => missing.has(type)).join(', ')}`
  } else if (same) {
    problem = `${same.toLocaleString()} files would get the same name: add {seq} or {org}`
  }

  const warnings = [...left].map(([type, count]) => {
    const kept = type === 'RAW' ? 'JPEG' : 'RAW'
    const pairs = count === 1 ? '1 pair imports' : `${count.toLocaleString()} pairs import`
    return `No ${type} destination: ${pairs} ${kept} only`
  })
  if (undated.size) {
    const files = undated.size === 1 ? '1 file has' : `${undated.size.toLocaleString()} files have`
    warnings.push(`${files} no capture date: the file's date is used`)
  }

  return {
    folders: [...counts],
    targets,
    problem,
    warning: warnings.join('. ') || null,
    conflicting,
  }
}
