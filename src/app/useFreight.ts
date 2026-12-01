import { useEffect, useMemo, useState } from 'react';
import type { Contract, FlightPlan, Voyage } from '../shared/document';
import { shipMass } from '../features/cargo/lib/manifest';
import { choosePlan } from '../features/maneuvers/lib/burns';
import { simulateLeg } from '../features/maneuvers/model/voyage';
import { INITIAL_PLAN } from '../features/maneuvers/model/constants';
import { endTime, playbackTime, startTime } from '../features/replay';
import { assessOrder } from '../features/hold/lib/plan';
import { cargoBalance } from '../features/hold/lib/balance';
import { bookOrder, changeCargo, chooseProposal, currentStop, initialSession, refuel, settleStop } from './operations';

/** Launch state is derived, so a forecast never has to be stored. */
export function useFreight() {
  const [session, setSession] = useState(initialSession);
  const [flight, setFlight] = useState<Voyage | null>(null);
  const [clock, setClock] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const mass = shipMass(session.cargoIds);

  // Assessment depends on the hold, never on the flight plan being edited.
  const holdKey = session.order
    ? `${session.order.id}|${session.order.proposalId}|${session.order.stopIndex}|` +
      session.order.layout.map(p => `${p.id}:${p.pose.x},${p.pose.y},${p.pose.o}`).join(';')
    : 'none';
  const reports = useMemo(
    () => (session.order ? assessOrder(session.order) : []),
    [holdKey],
  );
  const report = reports.find(item => item.proposalId === session.order?.proposalId) ?? null;

  const forecast = useMemo(() => {
    const order = session.order;
    const stop = order ? currentStop(order) : null;
    if (!order || !stop) return null;
    const stage = reports.find(item => item.proposalId === order.proposalId)?.stops[order.stopIndex] ?? null;
    const layout = stage?.boardStart ?? order.layout;
    return simulateLeg({
      id: session.voyages + 1,
      order,
      plan: session.plan,
      layout,
      time: session.time,
      fuel: session.fuel,
      from: session.port,
      to: stop.port,
      unload: stop.unload,
      deadline: order.deadline,
      stopIndex: order.stopIndex,
      route: stage,
    });
  }, [session, reports]);

  useEffect(() => {
    if (!flight) return;
    const start = performance.now();
    let animation = 0;
    const advance = (now: number) => {
      const time = playbackTime(flight, startTime(flight) + (now - start) * .025);
      setClock(time);
      if (time < endTime(flight)) animation = requestAnimationFrame(advance);
      else {
        setSession(current => settleStop(current, flight));
        setFlight(null);
      }
    };
    animation = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animation);
  }, [flight]);

  useEffect(() => {
    const archive = session.archive;
    if (!playing || !archive) return;
    let previous = performance.now();
    let animation = 0;
    const advance = (now: number) => {
      const elapsed = (now - previous) * .016;
      previous = now;
      setCursor(value => playbackTime(archive, (value ?? startTime(archive)) + elapsed));
      animation = requestAnimationFrame(advance);
    };
    animation = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animation);
  }, [playing, session.archive]);

  useEffect(() => {
    if (session.archive && cursor !== null && cursor >= endTime(session.archive)) setPlaying(false);
  }, [cursor, session.archive]);

  const seek = (value: number | null) => {
    setPlaying(false);
    setCursor(value);
  };

  const edit = (action: (current: typeof session) => typeof session) => {
    if (flight) return;
    seek(null);
    setSession(action);
  };

  return {
    session, flight, clock, cursor, playing, forecast, mass, report, reports,
    accept: (contract: Contract) => edit(current => bookOrder(current, contract)),
    cancel: () => edit(current => ({ ...current, order: null, cargoIds: [] })),
    proposal: (id: string) => edit(current => chooseProposal(current, id)),
    cargo: (id: string) => edit(current => changeCargo(current, id)),
    plan: (plan: FlightPlan) => edit(current => ({ ...current, plan })),
    suggest: () => edit(current => {
      const stop = current.order ? currentStop(current.order) : null;
      if (!current.order || !stop) return current;
      const reportAt = reports.find(item => item.proposalId === current.order!.proposalId);
      const stage = reportAt?.stops[current.order.stopIndex];
      const layout = stage?.boardStart ?? current.order.layout;
      const load = shipMass(layout.map(item => item.id));
      const plan = choosePlan(current.port, stop.port, current.time, load, stop.window);
      return plan ? { ...current, plan } : current;
    }),
    fuel: () => edit(refuel),
    reset: () => edit(() => initialSession),
    launch: () => {
      // A carrier plan is only generated when the stowage can serve the stop,
      // and every firing point must pass the balance check.
      if (!forecast || flight || !report?.carries) return;
      if (!cargoBalance(forecast.layoutStart).ok) return;
      seek(null);
      setClock(startTime(forecast));
      setFlight(forecast);
    },
    seek,
    play: () => {
      if (!session.archive || flight) return;
      if (cursor === null || cursor >= endTime(session.archive)) setCursor(startTime(session.archive));
      setPlaying(!playing);
    },
  };
}
