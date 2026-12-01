import type {
  ActiveOrder, FlightEvent, FlightFrame, FlightPlan, FlightResult, PlacedPiece, PortId, StopRoute,
} from '../../../shared/document';
import { add, length, scale, sub } from '../../../shared/geometry';
import { HULL_MASS, loadMass } from '../../cargo/lib/manifest';
import { portState } from '../../orbits/lib/ephemeris';
import { fuelFor, makeBurns } from '../lib/burns';
import { canDock } from '../lib/capture';
import { ARRIVAL_TAIL, STEP } from './constants';
import { cargoBalance } from '../../hold/lib/balance';

interface Input {
  id: number;
  order: ActiveOrder;
  plan: FlightPlan;
  /** Freight aboard at launch, with where it sits. */
  layout: readonly PlacedPiece[];
  time: number;
  fuel: number;
  from: PortId;
  to: PortId;
  unload: readonly string[];
  /** Latest docking time for this leg. */
  deadline: number;
  stopIndex: number;
  /** Hatch route to be flown out on arrival (already planned). */
  route: StopRoute | null;
}

export function simulateLeg({
  id, order, plan, layout, time, fuel, from, to, unload, deadline, stopIndex, route,
}: Input): import('../../../shared/document').Voyage {
  const burns = makeBurns(from, to, plan, time);
  const launch = burns[0].time;
  const limit = launch + plan.coast + ARRIVAL_TAIL;
  const mass = HULL_MASS + loadMass(layout.map(p => p.id));
  let frame: FlightFrame = { time, ...portState(from, time), fuel, mass };
  const frames: FlightFrame[] = [frame];
  const events: FlightEvent[] = [];
  let result: FlightResult = 'missed';
  const reading = cargoBalance(layout);
  const burnsCheck = burns.map(burn => ({
    time: burn.time, label: burn.label, offset: reading.offset, limit: reading.limit,
  }));
  let offBalance = !reading.ok;

  for (let next = time; next <= limit + STEP;) {
    const dt = next - frame.time;
    const state = next <= launch ? portState(from, next)
      : { position: add(frame.position, scale(frame.velocity, dt)), velocity: frame.velocity };
    frame = { ...frame, ...state, time: next };
    const burn = burns.find(item => Math.abs(item.time - next) < 1e-7);
    if (burn) {
      if (offBalance) {
        result = 'offBalance';
        events.push({ time: next, kind: 'miss', label: '点火中止 · 重心偏距超限' });
        frames.push(frame);
        break;
      }
      const cost = fuelFor(burn, mass);
      if (cost > frame.fuel + 1e-7) {
        result = 'outOfFuel';
        events.push({ time: next, kind: 'miss', label: '点火失败 · 燃料不足' });
        frames.push(frame);
        break;
      }
      frame = { ...frame, fuel: Math.max(0, frame.fuel - cost), velocity: add(frame.velocity, burn.delta) };
      events.push({ time: next, kind: burn === burns[0] ? 'launch' : 'burn', label: burn.label });
    }
    if (next > launch && canDock(frame, to)) {
      const ids = layout.map(p => p.id);
      const late = next > deadline;
      const complete = unload.every(pieceId => ids.includes(pieceId));
      const blocked = Boolean(route && !route.ok);
      result = late ? 'late' : blocked ? 'blocked' : complete ? 'delivered' : 'blocked';
      events.push({
        time: next, kind: 'dock',
        label: result === 'delivered' ? '靠港 · 舱门已开启'
          : result === 'late' ? '靠港 · 已超停港时限'
            : blocked ? '靠港 · 指定货件抽不出' : '靠港 · 货件不齐',
      });
      frames.push(frame);
      break;
    }
    if (next >= limit) {
      events.push({ time: next, kind: 'miss', label: '错过交会 · 拖船返航' });
      frames.push(frame);
      break;
    }
    frames.push(frame);
    const upcoming = burns.find(item => item.time > next + 1e-7);
    next = Math.min(next + STEP, upcoming?.time ?? Infinity, limit);
  }

  const layoutEnd = result === 'delivered'
    ? layout.filter(p => !unload.includes(p.id))
    : layout;
  return {
    id, from, to, stopIndex, unload, deadline, order,
    frames, events, result, reward: 0, layoutStart: layout, layoutEnd,
    route: route?.moves ?? [], burns: burnsCheck,
  };
}
