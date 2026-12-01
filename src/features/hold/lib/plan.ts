import type {
  ActiveOrder, CargoPlan, PlacedPiece, StopRoute,
} from '../../../shared/document';
import { footprintsEqual, footprintOf } from './footprint';
import { cargoBalance } from './balance';
import { findArrangement, planStop } from './motion';
import { piece } from '../model/hold';

export interface OptionReport {
  proposalId: string;
  label: string;
  note: string;
  stowable: boolean;
  /** Per stop: the piece that could not be drawn, or null. */
  blockedAt: readonly (string | null)[];
  inconclusive: readonly boolean[];
  needsReposition: readonly boolean[];
  /** Per stop: moves needed to trim the centre of mass, 0 when already balanced. */
  rebalanceMoves: readonly number[];
  carries: boolean;
  equalFootprint: boolean;
  footprint: { width: number; height: number; cells: number };
  /** Route stages from the current stop onwards. */
  stops: readonly StopRoute[];
  /** Centre-of-mass offset at the start of each leg. */
  balance: readonly number[];
}

type OrderShape = {
  stops: readonly { port: string; unload: readonly string[] }[];
  proposals: readonly { id: string; label: string; note: string; layout: readonly PlacedPiece[] }[];
};

type ProposalShape = { id: string; label: string; note: string; layout: readonly PlacedPiece[] };

/**
 * Assess one proposal from a given starting board and stop.
 *
 * At the first stop, each proposal is assessed from its own drawing. After a
 * stop has been settled, the hold is what it is: every proposal is assessed
 * from the freight actually aboard, because later stops cannot rewind the
 * earlier stowage.
 */
export function assessLayout(
  order: OrderShape,
  proposal: ProposalShape,
  startLayout: readonly PlacedPiece[] | null = null,
  startStop = 0,
): OptionReport {
  let board: readonly PlacedPiece[] = (startStop > 0 && startLayout ? startLayout : proposal.layout)
    .map(p => ({ id: p.id, pose: { ...p.pose } }));
  const blockedAt: (string | null)[] = [];
  const inconclusive: boolean[] = [];
  const needsReposition: boolean[] = [];
  const rebalanceMoves: number[] = [];
  const stops: StopRoute[] = [];
  const balance: number[] = [];
  let carries = true;
  balance.push(cargoBalance(board).offset);
  // Earlier stops are already settled: keep the arrays aligned with the stop index.
  for (let skip = 0; skip < startStop; skip++) {
    blockedAt.push(null);
    inconclusive.push(false);
    needsReposition.push(false);
    rebalanceMoves.push(0);
    balance.push(cargoBalance(board).offset);
    // Settled stops keep a placeholder so `stops[index]` still means stop `index`.
    stops.push({
      stopIndex: skip,
      port: order.stops[skip].port as StopRoute['port'],
      unload: order.stops[skip].unload,
      moves: [],
      boardStart: board,
      boardEnd: board,
      ok: true,
      settled: true,
    });
  }

  for (let index = startStop; index < order.stops.length; index++) {
    const stop = order.stops[index];
    const start = board;
    const plan = planStop(stop.unload, board);
    const touched = plan.steps.some(step => step.moves.some(move => move.id !== step.id));
    needsReposition.push(touched);
    const moves = plan.steps.flatMap(step =>
      step.moves.map(move => ({ ...move, piece: move.id, stage: index })),
    );
    if (!plan.ok) {
      blockedAt.push(plan.blockedAt);
      inconclusive.push(plan.inconclusive);
      rebalanceMoves.push(0);
      stops.push({
        stopIndex: index,
        port: stop.port as StopRoute['port'],
        unload: stop.unload,
        moves,
        boardStart: start,
        boardEnd: start,
        ok: false,
      });
      carries = false;
      break;
    }
    blockedAt.push(null);
    inconclusive.push(false);
    let end: readonly PlacedPiece[] = plan.remaining;
    // Trim the centre of mass before the next firing point.
    let rebalance = 0;
    if (index + 1 < order.stops.length && end.length > 0 && !cargoBalance(end).ok) {
      const arrangement = findArrangement(end, layout => cargoBalance(layout).ok);
      if (arrangement.ok) {
        rebalance = arrangement.moves.length;
        end = arrangement.layout;
        for (const move of arrangement.moves) moves.push({ ...move, piece: move.id, stage: index });
      } else {
        carries = false;
        inconclusive.push(arrangement.inconclusive);
      }
    }
    rebalanceMoves.push(rebalance);
    stops.push({
      stopIndex: index,
      port: stop.port as StopRoute['port'],
      unload: stop.unload,
      moves,
      boardStart: start,
      boardEnd: end,
      ok: true,
    });
    balance.push(cargoBalance(end).offset);
    board = end;
  }

  const footprint = footprintOf(proposal.layout);
  return {
    proposalId: proposal.id,
    label: proposal.label,
    note: proposal.note,
    stowable: stops.length > 0,
    blockedAt,
    inconclusive,
    needsReposition,
    rebalanceMoves,
    carries,
    equalFootprint: order.proposals.some(other =>
      other.id !== proposal.id && footprintsEqual(footprint, footprintOf(other.layout)),
    ),
    footprint: { width: footprint.width, height: footprint.height, cells: footprint.cells },
    stops,
    balance,
  };
}

/** Assess every proposal for a waybill, honouring the live hold after a stop. */
export function assessOrder(order: ActiveOrder | (OrderShape & Partial<Pick<ActiveOrder, 'layout' | 'stopIndex'>>)): OptionReport[] {
  const startStop = 'stopIndex' in order && typeof order.stopIndex === 'number' ? order.stopIndex : 0;
  const startLayout = 'layout' in order && order.layout ? order.layout : null;
  return order.proposals.map(proposal => assessLayout(order, proposal, startLayout, startStop));
}

export function planCargo(
  order: ActiveOrder,
  proposalId: string,
): CargoPlan | null {
  const proposal = order.proposals.find(p => p.id === proposalId);
  if (!proposal) return null;
  const report = assessLayout(order, proposal, order.layout, order.stopIndex);
  return {
    ok: report.carries,
    blockedAt: report.blockedAt.find(value => value !== null) ?? null,
    exhausted: report.inconclusive.some(Boolean),
    stops: report.stops,
  };
}

export const stopLabel = (stop: { unload: readonly string[] }) =>
  stop.unload.map(id => piece(id).name).join(' → ');

/** Human-readable reason an option cannot carry the manifest. */
export function blockReason(report: OptionReport): string | null {
  if (report.carries) return null;
  const index = report.blockedAt.findIndex(value => value !== null);
  if (index >= 0) {
    const id = report.blockedAt[index]!;
    return `第 ${index + 1} 站抽不出${piece(id).name}`;
  }
  const bad = report.inconclusive.findIndex(Boolean);
  return bad >= 0 ? `第 ${bad + 1} 站路线无法判定（搜索超限）` : '配平失败';
}
