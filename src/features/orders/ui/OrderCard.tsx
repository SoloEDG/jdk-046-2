import { ArrowRight, Clock3, Radio } from 'lucide-react';
import type { ActiveOrder, Contract, StopSpec } from '../../../shared/document';
import { formatTime } from '../../../shared/time';
import { piece } from '../../hold';
import { port } from '../../orbits';

const unloadLabel = (stop: StopSpec) => stop.unload.map(id => piece(id).name).join(' → ');

export function OrderCard({ contract, onAccept }: { contract: Contract; onAccept?: () => void }) {
  const last = contract.stops[contract.stops.length - 1];
  return <div className={'order-card' + (onAccept ? '' : ' active-order')}>
    <div className="order-title"><Radio size={14} /> <strong>{contract.title}</strong>
      <span className="reward">+{contract.stops.reduce((sum, stop) => sum + stop.reward, 0)} CR</span></div>
    <div className="route"><span>{port(contract.origin).name}</span>
      {contract.stops.map(stop => <span key={stop.port} className="hop"><ArrowRight size={13} />{port(stop.port).name}</span>)}
    </div>
    <div className="order-summary">
      {contract.stops.map((stop, index) => <span key={stop.port} className="stop-line">
        <b>{index + 1}</b>{unloadLabel(stop)} <small>限 {stop.window} 刻</small>
      </span>)}
    </div>
    <div className="order-foot">
      <span><Clock3 size={13} />终点 {port(last.port).name}</span>
      {onAccept && <button onClick={onAccept}>接单</button>}
    </div>
  </div>;
}

export function CurrentOrder({ order, onCancel }: { order: ActiveOrder; onCancel?: () => void }) {
  const stop = order.stops[order.stopIndex];
  return <>
    <OrderCard contract={order} />
    <div className="active-stop">
      <span>当前第 {order.stopIndex + 1} 站 · {port(stop.port).name}</span>
      <strong>{formatTime(order.deadline)}</strong>
      <small>须抽出 {unloadLabel(stop)}</small>
    </div>
    {onCancel && <button className="text-button" onClick={onCancel}>取消订单</button>}
  </>;
}
