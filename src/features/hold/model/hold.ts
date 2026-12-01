import type { PlacedPiece, StowPose } from '../../../shared/document';

export type { PlacedPiece, StowPose } from '../../../shared/document';

/**
 * Hold floor: a top-down cell grid with fixed pillars and one side hatch.
 *
 * The pillar rows along the top and bottom are structural, not decoration: no
 * 4 x 4 stretch of deck is pillar-free, so the 4-cell valve rack can never turn.
 * It must be stowed pointing at the hatch, and a horizontal stow on a
 * non-hatch row is therefore provably undrawable.
 */

export const GRID_W = 10;
export const GRID_H = 5;

/** Hatch opening on the right-hand wall (rows, inclusive). */
export const DOOR_ROWS: readonly number[] = [1, 2];

/** Fixed structural pillars (cell coordinates). */
export const PILLARS: readonly { x: number; y: number }[] = [
  { x: 1, y: 0 }, { x: 4, y: 0 }, { x: 7, y: 0 },
  { x: 1, y: 4 }, { x: 4, y: 4 }, { x: 7, y: 4 },
];

export interface PieceSpec {
  id: string;
  name: string;
  /** Cells along the long side; every piece is one cell wide. */
  length: number;
  mass: number;
  color: string;
  short: string;
}

export const PIECES: readonly PieceSpec[] = [
  { id: 'valves', name: '耐压阀组', length: 4, mass: 5.2, color: 'rose', short: 'MEC' },
  { id: 'cells', name: '聚变电芯', length: 3, mass: 4.6, color: 'amber', short: 'PWR' },
  { id: 'medicine', name: '冷链医药', length: 2, mass: 3.4, color: 'mint', short: 'MED' },
  { id: 'samples', name: '矿物样本', length: 2, mass: 3.1, color: 'blue', short: 'GEO' },
];

export const piece = (id: string): PieceSpec => PIECES.find(item => item.id === id)!;

export const pieceCells = (
  pose: { x: number; y: number; o: 0 | 1 },
  spec: PieceSpec,
): { x: number; y: number }[] => {
  const cells = [];
  for (let i = 0; i < spec.length; i++) {
    cells.push(pose.o === 0 ? { x: pose.x + i, y: pose.y } : { x: pose.x, y: pose.y + i });
  }
  return cells;
};

export const isPillar = (x: number, y: number) => PILLARS.some(p => p.x === x && p.y === y);
export const isDoorRow = (y: number) => DOOR_ROWS.includes(y);

/** Metres per cell, for balance calculations and display. */
export const CELL = 0.5;
export const cellCentre = (x: number, y: number) => ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
export const HOLD_CENTRE = { x: (GRID_W * CELL) / 2, y: (GRID_H * CELL) / 2 };
