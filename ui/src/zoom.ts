export const GRID_GAP = 10
export const MIN_TILE = 110
const MIN_COLUMNS = 3

export const columnsFor = (width: number, tile: number) =>
  Math.max(1, Math.floor((width + GRID_GAP) / (tile + GRID_GAP)))

// The narrowest tile that still gives this many columns.
const tileFor = (width: number, columns: number) =>
  Math.floor((width + GRID_GAP) / (columns + 1)) - GRID_GAP + 1

export const largestTile = (width: number) => Math.max(MIN_TILE, tileFor(width, MIN_COLUMNS))

// One column fewer (+1) or more (-1). Infinity stays at the largest size when the gallery is resized.
export function zoomStep(width: number, tile: number, step: 1 | -1) {
  const columns = columnsFor(width, Math.min(tile, largestTile(width))) - step
  return columns <= MIN_COLUMNS ? Infinity : Math.max(MIN_TILE, tileFor(width, columns))
}
