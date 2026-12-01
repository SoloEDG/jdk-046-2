import type {
  ActiveOrder, Contract, FlightPlan, PlacedPiece, PortId, Voyage,
} from '../shared/document';
import { FUEL_CAPACITY, INITIAL_PLAN } from '../features/maneuvers/model/constants';
import { acceptOrder } from '../features/orders/model/settlement';
import { endTime } from '../features/replay/model/playback';
import { findArrangement, routeOut } from '../features/hold/lib/motion';
import { cargoBalance } from '../features/hold/lib/balance';

export interface Session {
  time: number;
  port: PortId;
  fuel: number;
  cargoIds: readonly string[];
  order: ActiveOrder | null;
  plan: FlightPlan;
  credits: number;
  voyages: number;
  archive: Voyage | null;
  /** Set when a stop could not be settled and the manifest is void. */
  failed: string | null;
}

export const initialSession: Session = {
  time: 0, port: 'dawn', fuel: FUEL_CAPACITY, cargoIds: [], order: null,
  plan: INITIAL_PLAN, credits: 0, voyages: 0, archive: null, failed: null,
};

export function currentStop(order: ActiveOrder) {
  return order.stops[order.stopIndex] ?? null;
}

/** Pick a stowage option, then re-derive the plan for the current stop. */
export function chooseProposal(session: Session, proposalId: string): Session {
  // Once the ship has sailed, the hold is loaded as it is — no re-stowing on paper.
  if (!session.order || session.order.stopIndex > 0) return session;
  if (session.order.proposalId === proposalId) return session;
  const proposal = session.order.proposals.find(p => p.id === proposalId);
  if (!proposal) return session;
  return {
    ...session,
    order: {
      ...session.order,
      proposalId,
      layout: proposal.layout,
      stopIndex: 0,
      legStart: session.time,
      deadline: session.time + session.order.stops[0].window,
    },
    plan: INITIAL_PLAN,
  };
}

export function bookOrder(session: Session, contract: Contract): Session {
  if (session.order || session.port !== contract.origin) return session;
  // Default to the first option whose first stop is actually drawable.
  let chosen = contract.proposals[0];
  for (const proposal of contract.proposals) {
    const route = routeOut(contract.stops[0].unload[0], proposal.layout);
    if (route.ok) { chosen = proposal; break; }
  }
  const order = acceptOrder(contract, session.time, chosen.id, chosen.layout);
  return {
    ...session,
    cargoIds: contract.cargoIds,
    order,
    plan: INITIAL_PLAN,
    failed: null,
  };
}

export function changeCargo(session: Session, id: string): Session {
  if (session.order) return session;
  const has = session.cargoIds.includes(id);
  return {
    ...session,
    cargoIds: has ? session.cargoIds.filter(value => value !== id) : [...session.cargoIds, id],
  };
}

export function refuel(session: Session): Session {
  if (session.fuel >= FUEL_CAPACITY) return session;
  const time = session.time + 6;
  // Service time counts against the current port's window.
  const order = session.order
    ? { ...session.order, deadline: session.order.deadline + 6 }
    : null;
  return { ...session, time, fuel: FUEL_CAPACITY, order };
}

/**
 * Dock, then settle the stop: the specified freight must actually be drawn, and
 * the hold is re-trimmed for balance before the next leg. Fuel is recomputed
 * from the freight that is genuinely still aboard.
 */
export function settleStop(session: Session, voyage: Voyage): Session {
  const order = session.order;
  if (!order) return { ...session, archive: voyage };
  const stop = order.stops[order.stopIndex];
  const docked = voyage.events.some(event => event.kind === 'dock');
  const drawn = voyage.result === 'delivered';
  const end = endTime(voyage);
  const fuel = voyage.frames.at(-1)!.fuel;

  if (!docked || voyage.result === 'late' || !drawn) {
    const backToOrigin = !docked;
    return {
      ...session,
      time: end,
      // A missed docking means a tug brings the ship home; a refusal to sign
      // leaves it docked where it is, with the row undeclared.
      port: backToOrigin ? voyage.from : voyage.to,
      fuel,
      // The port reclaims the freight with its own crane, but no signature —
      // and no fee — is issued.
      cargoIds: backToOrigin ? session.cargoIds : [],
      archive: voyage,
      failed: !docked ? '错过交会，拖船返航'
        : voyage.result === 'late' ? '逾期到港，未获签收'
          : '未能抽出指定货件，未获签收',
      order: null,
    };
  }

  // Freight that is genuinely still aboard. The hold re-trims itself for the
  // next firing point; the manifest rides on the fuel actually left, too.
  let board: readonly PlacedPiece[] = voyage.layoutEnd;
  const next = order.stops[order.stopIndex + 1];
  if (next && board.length > 0 && !cargoBalance(board).ok) {
    const arrangement = findArrangement(board, layout => cargoBalance(layout).ok);
    if (arrangement.ok) board = arrangement.layout;
  }

  if (!next) {
    return {
      ...session,
      time: end,
      port: stop.port,
      fuel,
      cargoIds: [],
      order: null,
      credits: session.credits + stop.reward,
      voyages: session.voyages + 1,
      archive: voyage,
      failed: null,
    };
  }

  return {
    ...session,
    time: end,
    port: stop.port,
    fuel,
    cargoIds: board.map(p => p.id),
    credits: session.credits + stop.reward,
    voyages: session.voyages + 1,
    archive: voyage,
    failed: null,
    order: {
      ...order,
      stopIndex: order.stopIndex + 1,
      legStart: end,
      deadline: end + next.window,
      layout: board,
    },
    plan: INITIAL_PLAN,
  };
}
