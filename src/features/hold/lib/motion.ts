/**
 * Sliding-block route search for the hold.
 *
 * Legal moves, one piece at a time:
 *  - slide one cell north/south/east/west;
 *  - turn a quarter turn in place, when the L x L square the piece sweeps is
 *    entirely clear of pillars, walls and other freight.
 *
 * A piece leaves through the side hatch once every one of its cells is past the
 * right-hand wall on a hatch row. A piece that is staying aboard may be
 * shuffled anywhere inside, but may never cross the hatch — the hold is the
 * only floor available.
 *
 * Verdicts are honest:
 *  - `clear` comes with a shortest move list;
 *  - `blocked` is only returned once the reachable state space has been
 *    exhausted, unless a structural argument settles it first (a piece too long
 *    for the hatch that can never turn, or a row that is walled off);
 *  - `budget` means the search was cut short and nothing is claimed.
 */

import {
  DOOR_ROWS, GRID_H, GRID_W, isPillar, piece, pieceCells,
} from '../model/hold';
import type { PlacedPiece, StowPose } from '../../../shared/document';
import type { PieceSpec } from '../model/hold';

export interface Move {
  id: string;
  from: StowPose;
  to: StowPose;
  kind: 'slide' | 'turn';
}

export type RouteStatus = 'clear' | 'blocked' | 'missing' | 'budget';

export interface RouteResult {
  ok: boolean;
  status: RouteStatus;
  moves: readonly Move[];
  remaining: readonly PlacedPiece[];
  states: number;
  /** How the verdict was reached: a search result, a structural proof, or the budget. */
  proof: 'direct' | 'search' | 'exhausted' | 'static' | 'none';
}

const cellsOf = (pose: StowPose, length: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < length; i++) {
    out.push(pose.o === 0 ? [pose.x + i, pose.y] : [pose.x, pose.y + i]);
  }
  return out;
};

export const isOutside = (pose: StowPose, id: string): boolean =>
  cellsOf(pose, piece(id).length).every(([x]) => x >= GRID_W);

export function validLayout(layout: readonly PlacedPiece[]): boolean {
  const seen = new Set<number>();
  for (const item of layout) {
    for (const [x, y] of cellsOf(item.pose, piece(item.id).length)) {
      if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return false;
      if (isPillar(x, y)) return false;
      const tag = y * 32 + x;
      if (seen.has(tag)) return false;
      seen.add(tag);
    }
  }
  return true;
}

/** The L x L square a piece turns inside, nearest to its own bounding box. */
export function sweepSquare(pose: StowPose, length: number): { x: number; y: number } {
  const back = Math.floor((length - 1) / 2);
  return pose.o === 0 ? { x: pose.x, y: pose.y - back } : { x: pose.x - back, y: pose.y };
}

/** Where the piece lands after a quarter turn inside its sweep square. */
export function turned(pose: StowPose, length: number): StowPose {
  const back = Math.floor((length - 1) / 2);
  return pose.o === 0
    ? { x: pose.x, y: pose.y - back, o: 1 }
    : { x: pose.x + back, y: pose.y, o: 0 };
}

/** Is there anywhere at all on the deck where a piece of this length could pivot? */
export function turnPossibilityExists(length: number): boolean {
  for (let y = 0; y + length <= GRID_H; y++) {
    for (let x = 0; x + length <= GRID_W; x++) {
      let free = true;
      for (let dy = 0; dy < length && free; dy++) {
        for (let dx = 0; dx < length && free; dx++) {
          if (isPillar(x + dx, y + dy)) free = false;
        }
      }
      if (free) return true;
    }
  }
  return false;
}

function turnClear(
  layout: readonly PlacedPiece[],
  id: string,
  spec: PieceSpec,
): boolean {
  const item = layout.find(p => p.id === id);
  if (!item) return false;
  const square = sweepSquare(item.pose, spec.length);
  const taken = new Set<number>();
  for (const other of layout) {
    if (other.id === id) continue;
    for (const [x, y] of cellsOf(other.pose, piece(other.id).length)) taken.add(y * 32 + x);
  }
  for (let dy = 0; dy < spec.length; dy++) {
    for (let dx = 0; dx < spec.length; dx++) {
      const x = square.x + dx;
      const y = square.y + dy;
      if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return false;
      if (isPillar(x, y)) return false;
      if (taken.has(y * 32 + x)) return false;
    }
  }
  return true;
}

/**
 * A long piece that can never turn can only move along its own row. If that
 * row is not a hatch row, or pillars cut it off from the hatch, it is stuck no
 * matter what the other freight does.
 */
export function structurallyStuck(layout: readonly PlacedPiece[], id: string): boolean {
  const item = layout.find(p => p.id === id);
  if (!item) return false;
  const spec = piece(id);
  if (spec.length <= DOOR_ROWS.length) return false;
  if (turnPossibilityExists(spec.length)) return false;
  // cannot turn: the piece stays horizontal, on its row
  if (item.pose.o !== 0) return true;
  if (!DOOR_ROWS.includes(item.pose.y)) return true;
  for (let x = item.pose.x + spec.length; x < GRID_W; x++) {
    if (isPillar(x, item.pose.y)) return true;
  }
  return false;
}

const SLIDES: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Canonical key: pieces of equal length are interchangeable for reachability. */
function keyOf(ids: readonly string[], poses: readonly StowPose[]): string {
  return ids
    .map((id, i) => `${piece(id).length}@${poses[i].x},${poses[i].y},${poses[i].o}`)
    .sort()
    .join('|');
}

export function routeOut(
  id: string,
  layout: readonly PlacedPiece[],
  budget = 200000,
): RouteResult {
  const empty: RouteResult = {
    ok: false, status: 'missing', moves: [], remaining: layout, states: 0, proof: 'none',
  };
  const target = layout.findIndex(p => p.id === id);
  if (target < 0) return empty;
  if (!validLayout(layout)) return { ...empty, status: 'blocked', proof: 'static' };

  const ids = layout.map(p => p.id);
  const lengths = ids.map(value => piece(value).length);
  const specs = ids.map(value => piece(value));
  const start = layout.map(p => ({ ...p.pose }));
  if (isOutside(start[target], id)) {
    return {
      ok: true, status: 'clear', moves: [],
      remaining: layout.filter(p => p.id !== id), states: 0, proof: 'direct',
    };
  }
  if (structurallyStuck(layout, id)) {
    return { ...empty, status: 'blocked', proof: 'static' };
  }

  const occupied = new Int8Array(GRID_W * GRID_H).fill(-1);
  const place = (poses: readonly StowPose[]) => {
    occupied.fill(-1);
    for (let i = 0; i < poses.length; i++) {
      for (const [x, y] of cellsOf(poses[i], lengths[i])) {
        if (x >= 0 && x < GRID_W && y >= 0 && y < GRID_H) occupied[y * GRID_W + x] = i;
      }
    }
  };
  const fits = (pose: StowPose, i: number) => {
    for (const [x, y] of cellsOf(pose, lengths[i])) {
      if (y < 0 || y >= GRID_H || x < 0) return false;
      if (x >= GRID_W && !DOOR_ROWS.includes(y)) return false;
      if (x < GRID_W && occupied[y * GRID_W + x] !== -1 && occupied[y * GRID_W + x] !== i) return false;
    }
    return true;
  };

  const parents = new Map<string, { back: string; move: Move | null }>();
  const startKey = keyOf(ids, start);
  parents.set(startKey, { back: '', move: null });
  let frontier: { poses: StowPose[]; key: string }[] = [{ poses: start, key: startKey }];
  let states = 0;

  while (frontier.length) {
    if (states >= budget) {
      return { ...empty, status: 'budget', states, proof: 'none' };
    }
    const next: { poses: StowPose[]; key: string }[] = [];
    for (const node of frontier) {
      states++;
      place(node.poses);
      const layoutAt = ids.map((value, index) => ({ id: value, pose: node.poses[index] }));
      for (let i = 0; i < ids.length; i++) {
        const current = node.poses[i];
        const options: { to: StowPose; kind: 'slide' | 'turn' }[] = [];
        for (const [dx, dy] of SLIDES) {
          const to = { x: current.x + dx, y: current.y + dy, o: current.o };
          if (fits(to, i)) options.push({ to, kind: 'slide' });
        }
        if (turnClear(layoutAt, ids[i], specs[i])) {
          const to = turned(current, lengths[i]);
          if (fits(to, i)) options.push({ to, kind: 'turn' });
        }
        for (const option of options) {
          // Only the piece being drawn may cross the hatch line.
          if (i !== target && isOutside(option.to, ids[i])) continue;
          if (i === target && isOutside(option.to, ids[i])) {
            const chain: Move[] = [{ id: ids[i], from: { ...current }, to: option.to, kind: option.kind }];
            let cursor = node.key;
            for (;;) {
              const parent = parents.get(cursor)!;
              if (!parent.move) break;
              chain.push(parent.move);
              cursor = parent.back;
            }
            chain.reverse();
            return {
              ok: true, status: 'clear', moves: chain,
              remaining: layout.filter(p => p.id !== id), states, proof: 'search',
            };
          }
          const poses = node.poses.map((pose, index) => (index === i ? option.to : pose));
          const key = keyOf(ids, poses);
          if (parents.has(key)) continue;
          parents.set(key, {
            back: node.key,
            move: { id: ids[i], from: { ...current }, to: option.to, kind: option.kind },
          });
          next.push({ poses, key });
        }
      }
    }
    frontier = next;
  }
  return { ...empty, status: 'blocked', states, proof: 'exhausted' };
}

export interface ArrangeResult {
  ok: boolean;
  /** Moves that reach the chosen arrangement. */
  moves: readonly Move[];
  layout: readonly PlacedPiece[];
  states: number;
  inconclusive: boolean;
}

/**
 * Rearrange the freight currently aboard (nothing leaves) until `accept` is
 * true, in the fewest moves. Used to trim the centre of mass after a drop-off.
 */
export function findArrangement(
  layout: readonly PlacedPiece[],
  accept: (layout: readonly PlacedPiece[]) => boolean,
  budget = 200000,
): ArrangeResult {
  if (!validLayout(layout)) return { ok: false, moves: [], layout, states: 0, inconclusive: false };
  if (accept(layout)) return { ok: true, moves: [], layout, states: 0, inconclusive: false };
  const ids = layout.map(p => p.id);
  const lengths = ids.map(value => piece(value).length);
  const specs = ids.map(value => piece(value));
  const start = layout.map(p => ({ ...p.pose }));
  const occupied = new Int8Array(GRID_W * GRID_H).fill(-1);
  const place = (poses: readonly StowPose[]) => {
    occupied.fill(-1);
    for (let i = 0; i < poses.length; i++) {
      for (const [x, y] of cellsOf(poses[i], lengths[i])) {
        if (x >= 0 && x < GRID_W && y >= 0 && y < GRID_H) occupied[y * GRID_W + x] = i;
      }
    }
  };
  const fits = (pose: StowPose, i: number) => {
    for (const [x, y] of cellsOf(pose, lengths[i])) {
      if (y < 0 || y >= GRID_H || x < 0 || x >= GRID_W) return false;
      if (occupied[y * GRID_W + x] !== -1 && occupied[y * GRID_W + x] !== i) return false;
    }
    return true;
  };
  const parents = new Map<string, { back: string; move: Move | null }>();
  const startKey = keyOf(ids, start);
  parents.set(startKey, { back: '', move: null });
  let frontier: { poses: StowPose[]; key: string }[] = [{ poses: start, key: startKey }];
  let states = 0;
  while (frontier.length) {
    if (states >= budget) {
      return { ok: false, moves: [], layout, states, inconclusive: true };
    }
    const next: { poses: StowPose[]; key: string }[] = [];
    for (const node of frontier) {
      states++;
      place(node.poses);
      const layoutAt = ids.map((value, index) => ({ id: value, pose: node.poses[index] }));
      for (let i = 0; i < ids.length; i++) {
        const current = node.poses[i];
        const options: { to: StowPose; kind: 'slide' | 'turn' }[] = [];
        for (const [dx, dy] of SLIDES) {
          const to = { x: current.x + dx, y: current.y + dy, o: current.o };
          if (fits(to, i)) options.push({ to, kind: 'slide' });
        }
        if (turnClear(layoutAt, ids[i], specs[i])) {
          const to = turned(current, lengths[i]);
          if (fits(to, i)) options.push({ to, kind: 'turn' });
        }
        for (const option of options) {
          const poses = node.poses.map((pose, index) => (index === i ? option.to : pose));
          const key = keyOf(ids, poses);
          if (parents.has(key)) continue;
          parents.set(key, {
            back: node.key,
            move: { id: ids[i], from: { ...current }, to: option.to, kind: option.kind },
          });
          const candidate = ids.map((value, index) => ({ id: value, pose: poses[index] }));
          if (accept(candidate)) {
            const chain: Move[] = [parents.get(key)!.move!];
            let cursor = node.key;
            for (;;) {
              const parent = parents.get(cursor)!;
              if (!parent.move) break;
              chain.push(parent.move);
              cursor = parent.back;
            }
            chain.reverse();
            return { ok: true, moves: chain, layout: candidate, states, inconclusive: false };
          }
          next.push({ poses, key });
        }
      }
    }
    frontier = next;
  }
  return { ok: false, moves: [], layout, states, inconclusive: false };
}

export interface StopPlan {
  ok: boolean;
  blockedAt: string | null;
  inconclusive: boolean;
  steps: { id: string; moves: readonly Move[] }[];
  remaining: readonly PlacedPiece[];
  boards: readonly (readonly PlacedPiece[])[];
}

/** Draw the named pieces in order; freight staying aboard may be shuffled between pulls. */
export function planStop(
  order: readonly string[],
  layout: readonly PlacedPiece[],
  budget = 200000,
): StopPlan {
  let board: readonly PlacedPiece[] = layout.map(p => ({ id: p.id, pose: { ...p.pose } }));
  const steps: StopPlan['steps'] = [];
  const boards: (readonly PlacedPiece[])[] = [];
  for (const id of order) {
    if (!board.some(p => p.id === id)) {
      return { ok: false, blockedAt: id, inconclusive: false, steps, remaining: board, boards };
    }
    const result = routeOut(id, board, budget);
    if (!result.ok) {
      return {
        ok: false, blockedAt: id, inconclusive: result.status === 'budget',
        steps, remaining: board, boards,
      };
    }
    steps.push({ id, moves: result.moves });
    board = result.remaining;
    boards.push(board);
  }
  return { ok: true, blockedAt: null, inconclusive: false, steps, remaining: board, boards };
}

/** Do two placed pieces share a floor cell? */
export function doPosesOverlap(a: PlacedPiece, b: PlacedPiece): boolean {
  const taken = new Set(cellsOf(a.pose, piece(a.id).length).map(([x, y]) => `${x},${y}`));
  return cellsOf(b.pose, piece(b.id).length).some(([x, y]) => taken.has(`${x},${y}`));
}
