import { send } from './bridge'

let started = false
let previousFrame = 0
let longestGap = 0

const nextFrame = () =>
  new Promise<number>((resolve) =>
    requestAnimationFrame((now) => {
      if (previousFrame) longestGap = Math.max(longestGap, now - previousFrame)
      previousFrame = now
      resolve(now)
    }),
  )
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function pendingImages(grid: Element) {
  const bounds = grid.getBoundingClientRect()
  const visible = [...grid.querySelectorAll('img')].filter((img) => {
    const rect = img.getBoundingClientRect()
    return rect.bottom > bounds.top && rect.top < bounds.bottom
  })
  return { total: visible.length, pending: visible.filter((img) => !img.complete).length }
}

const percentile = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]

const round = (value: number) => Math.round(value * 10) / 10

async function scroll(grid: HTMLElement, pixelsPerFrame: number, durationMs: number) {
  const frames: number[] = []
  let shown = 0
  let blank = 0
  let previous = await nextFrame()
  const end = previous + durationMs

  while (previous < end) {
    grid.scrollTop += pixelsPerFrame
    const now = await nextFrame()
    frames.push(now - previous)
    previous = now
    const images = pendingImages(grid)
    shown += images.total
    blank += images.pending
  }

  frames.sort((a, b) => a - b)
  return {
    frames: frames.length,
    medianMs: round(percentile(frames, 0.5)),
    p95Ms: round(percentile(frames, 0.95)),
    p99Ms: round(percentile(frames, 0.99)),
    over33MsPercent: round((frames.filter((f) => f > 33.4).length / frames.length) * 100),
    blankTilePercent: round((blank / Math.max(1, shown)) * 100),
  }
}

async function jump(grid: HTMLElement, times: number) {
  const settle: number[] = []
  for (let i = 0; i < times; i++) {
    const start = performance.now()
    grid.scrollTop = ((i * 0.37) % 1) * (grid.scrollHeight - grid.clientHeight)
    let images
    do {
      await nextFrame()
      images = pendingImages(grid)
    } while ((images.total === 0 || images.pending > 0) && performance.now() - start < 5000)
    settle.push(performance.now() - start)
  }
  settle.sort((a, b) => a - b)
  return { medianMs: round(percentile(settle, 0.5)), maxMs: round(settle[settle.length - 1]) }
}

export async function runBenchmark() {
  if (started) return
  started = true
  await pause(2000)

  const grid = document.querySelector<HTMLElement>('[data-grid-scroll]')!
  send('benchmark.progress', 'smooth')
  const smooth = await scroll(grid, 40, 10_000)
  send('benchmark.progress', 'fling')
  const fling = await scroll(grid, 600, 6_000)
  send('benchmark.progress', 'jumps')
  const jumps = await jump(grid, 30)
  // Hidden windows stop receiving frames, which makes every timing meaningless.
  const interrupted = longestGap > 1000
  send('benchmark.progress', 'idle')
  await pause(15_000)

  send('benchmark.report', {
    interrupted,
    viewport: `${grid.clientWidth}x${grid.clientHeight}@${devicePixelRatio}`,
    scrollHeight: grid.scrollHeight,
    smooth,
    fling,
    jumps,
  })
}
