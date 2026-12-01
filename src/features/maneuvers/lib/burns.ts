import type { Burn, FlightPlan } from '../../../shared/document';
import { add, length, scale, sub } from '../../../shared/geometry';
import type { PortId } from '../../../shared/document';
import { portState } from '../../orbits/lib/ephemeris';

export function makeBurns(from: PortId, to: PortId, plan: FlightPlan, time: number): Burn[] {
  const launch = time + plan.wait;
  const approach = launch + plan.coast;
  const source = portState(from, launch);
  const target = portState(to, approach);
  const transfer = add(scale(sub(target.position, source.position), 1 / plan.coast), plan.correction);
  const initial = { time: launch, delta: sub(transfer, source.velocity), label: '转移点火' };
  if (!plan.guidedBrake) return [initial];
  return [initial, { time: approach, delta: sub(target.velocity, transfer), label: '交会制动' }];
}

export const fuelFor = (burn: Burn, mass: number) => length(burn.delta) * mass * 0.29;

export const initialPlan = (): FlightPlan =>
  ({ wait: 10, coast: 38, correction: { x: 0, y: 0 }, guidedBrake: true });

/**
 * Cheapest plan that docks inside the window. Tries shorter coasts first so a
 * manifest never defaults to an unachievable window.
 */
export function choosePlan(from: PortId, to: PortId, time: number, mass: number, window: number): FlightPlan | null {
  let best: FlightPlan | null = null;
  let minimum = Infinity;
  for (let wait = 0; wait <= 44; wait += 2) {
    for (let coast = 18; coast <= 92; coast += 2) {
      if (wait + coast > window) break;
      const plan = { wait, coast, correction: { x: 0, y: 0 }, guidedBrake: true };
      const cost = makeBurns(from, to, plan, time).reduce((sum, burn) => sum + fuelFor(burn, mass), 0);
      if (cost >= minimum) continue;
      best = plan;
      minimum = cost;
    }
  }
  return best;
}
