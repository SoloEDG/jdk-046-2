import { Box, Check, ShieldAlert } from 'lucide-react';
import { PIECES, piece } from '../../hold/model/hold';
import { CargoMeter } from './CargoMeter';
import { HOLD_LIMIT } from '../model/catalog';
import { loadMass } from '../lib/manifest';
import { useMemo } from 'react';

interface Props {
  ids: readonly string[];
  locked: boolean;
}

export function CargoPanel({ ids, locked }: Props) {
  const mass = useMemo(() => loadMass(ids), [ids]);
  return <section className="panel">
    <div className="panel-head"><h2><Box size={16} /> 在舱货件</h2><span className="meta">{ids.length} 件 · {mass.toFixed(1)} t</span></div>
    <div className="panel-body">
      <CargoMeter mass={mass} limit={HOLD_LIMIT} />
      {ids.length === 0
        ? <p className="empty">货舱空载。接单后按派单装载，货件位置由所选摆法决定。</p>
        : <div className="inventory">
          {PIECES.filter(item => ids.includes(item.id)).map(item => <div key={item.id} className="cargo-row loaded" aria-label={piece(item.id).name}>
            <span className={'cargo-icon ' + item.color}><Box size={15} /></span>
            <span className="cargo-name">{item.name}<small>{item.short} · {item.length} 格</small></span>
            <span className="numeric">{item.mass.toFixed(1)} t</span>
            <Check size={14} />
          </div>)}
        </div>}
      {locked && <p className="cargo-note"><ShieldAlert size={13} /> 执行中的订单不能在舱外增减货件。</p>}
    </div>
  </section>;
}
