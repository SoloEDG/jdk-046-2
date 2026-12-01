import { Fuel, Orbit, RotateCcw } from 'lucide-react';
import { round } from '../shared/geometry';
import { CargoPanel } from '../features/cargo';
import { FUEL_CAPACITY, PlanPanel } from '../features/maneuvers';
import { OrbitPanel, port, portState } from '../features/orbits';
import { HoldPanel } from '../features/hold';
import { OrdersPanel } from '../features/orders';
import { ReplayPanel, sampleVoyage } from '../features/replay';
import { useFreight } from './useFreight';

export function App() {
  const game = useFreight();
  const { session, flight, cursor, forecast, mass, report } = game;
  const reviewing = cursor !== null && session.archive;
  const voyage = flight || (reviewing ? session.archive : null);
  const time = flight ? game.clock : (cursor ?? session.time);
  const ship = voyage ? sampleVoyage(voyage, time) : {
    time, ...portState(session.port, time), fuel: session.fuel, mass,
  };
  const trail = voyage ? [...voyage.frames.filter(point => point.time < time), ship] : (forecast?.frames ?? []);
  const state = flight ? '航行中' : reviewing ? '航程回放' : '停泊中';
  const target = voyage ? voyage.to : (session.order ? session.order.stops[session.order.stopIndex].port : null);
  return <main className="workspace">
    <header className="top">
      <div className="brand"><Orbit size={30} /><div><span>ORBITAL FREIGHT</span><h1>远星邮航</h1></div></div>
      <div className="telemetry">
        <div><span>飞船状态</span><strong>{state === '停泊中' ? port(session.port).name : state}</strong></div>
        <div><span>储备燃料</span><strong>{round(ship.fuel)} u</strong></div>
        <div><span>运费收入</span><strong>{session.credits} CR</strong></div>
        <button title="站内补给，耗时 6" disabled={Boolean(flight) || session.fuel >= FUEL_CAPACITY} onClick={game.fuel}><Fuel size={16} /> 补给</button>
        <button aria-label="重开游戏" title="重开游戏" disabled={Boolean(flight)} onClick={game.reset}><RotateCcw size={16} /></button>
      </div>
    </header>
    <div className="grid">
      <div className="column">
        <OrbitPanel mode={state} time={time} target={target}
          ship={ship} trail={trail} forecast={!voyage} />
        <PlanPanel order={session.order} plan={session.plan} forecast={forecast} report={report}
          locked={Boolean(flight)} onPlan={game.plan} onSuggest={game.suggest} onLaunch={game.launch} />
      </div>
      <aside className="column">
        <OrdersPanel active={session.order} port={session.port} locked={Boolean(flight)}
          last={session.archive?.result} onAccept={game.accept} onCancel={game.cancel} />
        <HoldPanel order={session.order} reports={game.reports} locked={Boolean(flight)} onProposal={game.proposal} />
        <CargoPanel ids={session.cargoIds} locked={Boolean(flight) || Boolean(session.order)} />
        <ReplayPanel voyage={session.archive} cursor={cursor} playing={game.playing} locked={Boolean(flight)}
          onSeek={game.seek} onPlay={game.play} />
      </aside>
    </div>
  </main>;
}
