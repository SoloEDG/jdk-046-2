import type { PlacedPiece } from '../../../shared/document';
import { CELL, GRID_H, GRID_W, HOLD_CENTRE, piece, pieceCells } from '../model/hold';

/** Maximum permitted payload centre-of-mass offset from the hold centre, in metres. */
export const BALANCE_LIMIT = 0.85;

const dorsalCentre = (layout: readonly PlacedPiece[]) => {
  let mass = 0, x = 0, y = 0;
  for (const item of layout) {
    const spec = piece(item.id);
    let cx = 0, cy = 0;
    const cells = pieceCells(item.pose, spec);
    for (const cell of cells) {
      cx += cell.x + 0.5;
      cy += cell.y + 0.5;
    }
    cx /= cells.length;
    cy /= cells.length;
    mass += spec.mass;
    x += spec.mass * cx;
    y += spec.mass * cy;
  }
  if (mass === 0) return { x: HOLD_CENTRE.x, y: HOLD_CENTRE.y, mass: 0 };
  // convert cell coordinates to metres
  return { x: (x / mass) * CELL, y: (y / mass) * CELL, mass };
};

export interface BalanceReading {
  /** Offset of the payload centre from the hold centre, metres. */
  offset: number;
  limit: number;
  ok: boolean;
  x: number;
  y: number;
  mass: number;
}

/** Centre of mass of the freight actually aboard. Each firing point is checked against this. */
export function cargoBalance(layout: readonly PlacedPiece[]): BalanceReading {
  const centre = dorsalCentre(layout);
  const offset = Math.hypot(centre.x - HOLD_CENTRE.x, centre.y - HOLD_CENTRE.y);
  return { offset, limit: BALANCE_LIMIT, ok: offset <= BALANCE_LIMIT + 1e-9, x: centre.x, y: centre.y, mass: centre.mass };
}

export const holdCentre = HOLD_CENTRE;
export { GRID_W, GRID_H };
