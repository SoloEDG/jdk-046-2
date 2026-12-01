import type { PlacedPiece, RouteMove } from '../../../shared/document';
import { isOutside } from './motion';

export interface Walk {
  /** Board after applying `count` moves. */
  layout: readonly PlacedPiece[];
  /** Where the last-moved piece sits mid-route (null once it has left). */
  ghost: PlacedPiece | null;
  /** Pieces already drawn through the hatch, in order. */
  removed: readonly string[];
  /** The move that produced this state. */
  last: RouteMove | null;
}

/**
 * Apply `count` route moves to the board. Freight is placed where the moves put
 * it; a piece disappears once all its cells are past the hatch wall.
 */
export function walkRoute(
  start: readonly PlacedPiece[],
  moves: readonly RouteMove[],
  count: number,
): Walk {
  let layout: PlacedPiece[] = start.map(p => ({ id: p.id, pose: { ...p.pose } }));
  const removed: string[] = [];
  let last: RouteMove | null = null;
  const limit = Math.max(0, Math.min(count, moves.length));
  for (let index = 0; index < limit; index++) {
    const move = moves[index];
    layout = layout.map(item => (item.id === move.piece ? { id: item.id, pose: { ...move.to } } : item));
    if (isOutside(move.to, move.piece)) {
      layout = layout.filter(item => item.id !== move.piece);
      if (!removed.includes(move.piece)) removed.push(move.piece);
    }
    last = move;
  }
  const ghost = last && !removed.includes(last.piece)
    ? layout.find(item => item.id === last.piece) ?? null
    : null;
  return { layout, ghost, removed, last };
}

/** Group consecutive moves into segments that end with a piece leaving. */
export function routeSegments(moves: readonly RouteMove[]): { piece: string; moves: RouteMove[]; from: number; to: number }[] {
  const segments: { piece: string; moves: RouteMove[]; from: number; to: number }[] = [];
  let cursor = 0;
  for (const move of moves) {
    const open = segments[segments.length - 1];
    if (open && open.piece === move.piece && !open.moves.some(item => isOutside(item.to, item.piece))) {
      open.moves.push(move);
      open.to = cursor;
    } else {
      segments.push({ piece: move.piece, moves: [move], from: cursor, to: cursor });
    }
    cursor++;
  }
  return segments;
}
