import { Rocket, Scale, SlidersHorizontal, WandSparkles } from 'lucide-react';
import type { ActiveOrder, FlightPlan, Voyage } from '../../../shared/document';
import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { RESULT_LABEL } from '../../orders';
import type { OptionReport } from '../../hold';
import { piece } from '../../hold';
import { RangeField } from './RangeField';

interface Props {
  order: ActiveOrder | null;
  plan: FlightPlan;
  forecast: Voyage | null;
  report: OptionReport | null;
  locked: boolean;
  onPlan: (plan: FlightPlan) => void;
  onSuggest: () => void;
  onLaunch: () => void;
}

export function PlanPanel({ order, plan, forecast, report, locked, onPlan, onSuggest, onLaunch }: Props) {
  const first = forecast?.frames[0];
  const final = forecast?.frames.at(-1);
  const dock = forecast?.events.find(event => event.kind === 'dock');
  const cost = first && final ? first.fuel - final.fuel : 0;
  const stop = order?.stops[order.stopIndex] ?? null;
  const carrying = Boolean(report?.carries);
  const stage = report?.stops[order?.stopIndex ?? 0] ?? null;
  const canLaunch = Boolean(order && forecast && !locked && carrying);
  const balance = forecast?.burns ?? [];
  return <section className="panel plan-panel">
    <div className="panel-head"><h2><SlidersHorizontal size={16} /> 飞船机动</h2>
      <button disabled={!order || locked} onClick={onSuggest}><WandSparkles size={14} /> 推荐方案</button>
    </div>
    <div className="panel-body">
      <fieldset disabled={!order || locked}>
        <div className="range-grid">
          <RangeField label="等待发射" value={plan.wait} min={0} max={70} step={.5} onChange={wait => onPlan({ ...plan, wait })} />
          <RangeField label="转移时长" value={plan.coast} min={12} max={98} step={.5} onChange={coast => onPlan({ ...plan, coast })} />
          <RangeField label="X 轴修正" value={plan.correction.x} min={-1} max={1} step={.1}
            onChange={x => onPlan({ ...plan, correction: { ...plan.correction, x } })} />
          <RangeField label="Y 轴修正" value={plan.correction.y} min={-1} max={1} step={.1}
            onChange={y => onPlan({ ...plan, correction: { ...plan.correction, y } })} />
        </div>
        <label className="check"><input type="checkbox" checked={plan.guidedBrake}
          onChange={event => onPlan({ ...plan, guidedBrake: event.currentTarget.checked })} /> 交会制动</label>
      </fieldset>

      {stop && <div className="burn-checks">
        <h3><Scale size={13} /> 点火前重心验算</h3>
        {balance.length === 0 && <p className="empty">设定航段后逐一点验。</p>}
        {balance.map(item => <div key={item.time + item.label} className={'burn-row' + (item.offset > item.limit ? ' danger' : '')}>
          <span>{formatTime(item.time)} · {item.label}</span>
          <strong>{item.offset.toFixed(2)} / {item.limit.toFixed(2)} m</strong>
        </div>)}
        {stage && <div className="burn-note">
          第 {order!.stopIndex + 1} 站卸 {piece(stop.unload[0]).name}
          {report?.rebalanceMoves[order!.stopIndex] ? `，卸后需 ${report.rebalanceMoves[order!.stopIndex]} 步配平` : '，卸后无需配平'}
        </div>}
      </div>}

      <div className="launch">
        <div aria-live="polite" className="launch-metric">
          <strong>{forecast ? round(cost) + ' u' : '—'}</strong>
          <span>{forecast
            ? `${forecast.events.length ? RESULT_LABEL[forecast.result] : '待发射'}${dock ? ' · ' + formatTime(dock.time) : ''}`
            : '接单后生成航迹'}</span>
          {order && !carrying && <span className="danger">当前摆法抽不出本站货件，不能生成承运计划</span>}
        </div>
        <button className="primary" disabled={!canLaunch} onClick={onLaunch} title={carrying ? '执行本段航程' : '无法承运'}><Rocket size={17} /> 执行航段</button>
      </div>
    </div>
  </section>;
}
