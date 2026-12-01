import type { PlacedPiece } from '../../../shared/document';
import { piece, pieceCells } from '../model/hold';

/** The rectangle the loaded freight actually occupies, in cells. */
export interface Footprint {
  width: number;
  height: number;
  cells: number;
  /** Normalised occupied-cell signature; two options with the same set share a footprint. */
  signature: string;
}

export function footprintOf(layout: readonly PlacedPiece[]): Footprint {
  const occupied = layout.flatMap(item =>
    pieceCells(item.pose, piece(item.id)).map(cell => `${cell.x},${cell.y}`),
  );
  const points = occupied.map(tag => tag.split(',').map(Number));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const width = Math.max(...xs) - Math.min(...xs) + 1;
  const height = Math.max(...ys) - Math.min(...ys) + 1;
  return {
    width,
    height,
    cells: occupied.length,
    signature: [...occupied].sort().join(';'),
  };
}

/** Same floor space means the same rectangle: width, height and cell count. */
export function footprintsEqual(a: Footprint, b: Footprint): boolean {
  return a.width === b.width && a.height === b.height && a.cells === b.cells;
}
