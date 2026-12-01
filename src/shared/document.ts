import type { Vec } from './geometry';

export type PortId = 'dawn' | 'jade' | 'ember';

/** A piece's footprint on the hold floor: anchor cell plus orientation. */
export interface StowPose {
  x: number;
  y: number;
  /** 0 = long side along X, 1 = long side along Y. */
  o: 0 | 1;
}

export interface PlacedPiece {
  id: string;
  pose: StowPose;
}

export interface RouteMove {
  piece: string;
  from: StowPose;
  to: StowPose;
  kind: 'slide' | 'turn';
  /** Unload stage this move prepares (0-based over the whole remaining sequence). */
  stage: number;
}

/** One waybill stowage option. Footprint is derived, never declared. */
export interface StowProposal {
  id: string;
  label: string;
  note: string;
  layout: readonly PlacedPiece[];
}

export interface StopSpec {
  port: PortId;
  /** Pieces leaving at this stop, in the order the manifest demands. */
  unload: readonly string[];
  /** Time allowed from arrival (or acceptance) to docking, in ticks. */
  window: number;
  reward: number;
}

export interface Contract {
  id: string;
  title: string;
  origin: PortId;
  /** Everything loaded at the origin, including freight for later stops. */
  cargoIds: readonly string[];
  stops: readonly StopSpec[];
  proposals: readonly StowProposal[];
}

export interface ActiveOrder extends Contract {
  acceptedAt: number;
  stopIndex: number;
  /** Clock anchor for the current leg's window. */
  legStart: number;
  /** Latest docking time for the current leg. */
  deadline: number;
  proposalId: string;
  /** Freight currently aboard, with where it sits. */
  layout: readonly PlacedPiece[];
}

export interface FlightPlan {
  wait: number;
  coast: number;
  correction: Vec;
  guidedBrake: boolean;
}

export interface Burn {
  time: number;
  delta: Vec;
  label: string;
}

export interface FlightFrame {
  time: number;
  position: Vec;
  velocity: Vec;
  fuel: number;
  mass: number;
}

export interface FlightEvent {
  time: number;
  kind: 'launch' | 'burn' | 'dock' | 'miss' | 'unload';
  label: string;
}

export type FlightResult =
  | 'delivered'
  | 'late'
  | 'missed'
  | 'outOfFuel'
  | 'offBalance'
  | 'blocked';

export interface BurnCheck {
  time: number;
  label: string;
  /** Payload centre-of-mass offset from the hold centre, metres. */
  offset: number;
  limit: number;
}

export interface StopRoute {
  stopIndex: number;
  port: PortId;
  unload: readonly string[];
  moves: readonly RouteMove[];
  boardStart: readonly PlacedPiece[];
  boardEnd: readonly PlacedPiece[];
  ok: boolean;
  /** True for stops already settled before this assessment. */
  settled?: boolean;
}

export interface CargoPlan {
  ok: boolean;
  /** Piece that could not be drawn at its stop, if any. */
  blockedAt: string | null;
  /** True when the search hit its state budget and cannot certify a route. */
  exhausted: boolean;
  stops: readonly StopRoute[];
}

export interface Voyage {
  id: number;
  from: PortId;
  to: PortId;
  stopIndex: number;
  unload: readonly string[];
  deadline: number;
  order: ActiveOrder;
  frames: readonly FlightFrame[];
  events: readonly FlightEvent[];
  result: FlightResult;
  reward: number;
  layoutStart: readonly PlacedPiece[];
  layoutEnd: readonly PlacedPiece[];
  route: readonly RouteMove[];
  burns: readonly BurnCheck[];
}

export interface Ship {
  port: PortId;
  fuel: number;
}

/** A waybill proposal's derived footprint, used to flag equal-footprint options. */
export interface Footprint {
  width: number;
  height: number;
  cells: number;
}
