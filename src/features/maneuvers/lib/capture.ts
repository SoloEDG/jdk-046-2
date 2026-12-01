import type { FlightFrame, PortId } from '../../../shared/document';
import { length, sub } from '../../../shared/geometry';
import { port } from '../../orbits/model/ports';
import { portState } from '../../orbits/lib/ephemeris';

export function proximity(frame: FlightFrame, target: PortId) {
  const body = portState(target, frame.time);
  return {
    distance: length(sub(frame.position, body.position)),
    relativeSpeed: length(sub(frame.velocity, body.velocity)),
  };
}

export function canDock(frame: FlightFrame, target: PortId) {
  const station = port(target);
  const { distance, relativeSpeed } = proximity(frame, target);
  return distance <= station.captureRadius && relativeSpeed <= station.captureSpeed;
}
