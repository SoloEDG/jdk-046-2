import { useEffect, useState } from 'react';
import { ArrowDownUp, PackageCheck } from 'lucide-react';
import type { ActiveOrder, StopRoute } from '../../../shared/document';
import { port } from '../../orbits';
import { cargoBalance } from '../lib/balance';
import type { OptionReport } from '../lib/plan';
import { blockReason, stopLabel } from '../lib/plan';
import { DOOR_ROWS, GRID_W, piece } from '../model/hold';
import { HoldCanvas } from './HoldCanvas';
import { RouteList } from './RouteList';
import { RoutePlayer } from './RoutePlayer';

interface Props {
  order: ActiveOrder | null;
  reports: readonly OptionReport[];
  locked: boolean;
  onProposal: (id: string) => void;
}

export function HoldPanel({ order, reports, locked, onProposal }: Props) {
  const report = reports.find(item => item.proposalId === order?.proposalId) ?? reports[0] ?? null;
  // Before sailing you can compare stowages; after departure only the live hold exists.
  const live = (order?.stopIndex ?? 0) > 0;
  const [picked, setPicked] = useState(0);
  const [step, setStep] = useState(0);
  const safeStop = live ? order!.stopIndex : Math.min(picked, Math.max(0, (order?.stops.length ?? 1) - 1));
  const stage: StopRoute | null = report?.stops[safeStop] ?? null;
  const board = stage?.boardStart ?? (order?.layout ?? []);
  const balance = cargoBalance(board);
  const stop = order?.stops[safeStop] ?? null;
  const stageRouteMoves = stage ? stage.moves.filter(move => move.stage === safeStop) : [];
  const topMoves = stageRouteMoves[0]?.piece ?? null;

  useEffect(() => { setStep(0); }, [safeStop, order?.proposalId]);

  if (!order) {
    return <section className="panel hold-panel">
      <div className="panel-head"><h2><ArrowDownUp size={16} /> 货舱装载</h2><span className="meta">HOLD</span></div>
      <div className="panel-body">
        <p className="empty">接单后在此预览备选摆法。占地相同不代表都能抽货——只有能依次抽出各站指定货件的摆法，才允许生成承运计划。</p>
        <HoldCanvas layout={[]} compact />
        <div className="hold-legend">
          <span><i className="swatch pillar" />固定隔柱</span>
          <span><i className="swatch door" />舱门（第 {DOOR_ROWS.map(row => row + 1).join('、')} 排）</span>
          <span><i className="swatch com" />舱底重心</span>
        </div>
      </div>
    </section>;
  }

  return <section className="panel hold-panel">
    <div className="panel-head">
      <h2><ArrowDownUp size={16} /> 货舱装载</h2>
      <span className="meta">舱门在第 {GRID_W} 列 · 第 {DOOR_ROWS.map(row => row + 1).join('、')} 排</span>
    </div>
    <div className="panel-body">
      {!live && <div className="hold-options" role="radiogroup" aria-label="装载摆法">
        {order.proposals.map(proposal => {
          const option = reports.find(item => item.proposalId === proposal.id);
          return <button key={proposal.id} type="button" role="radio" aria-checked={proposal.id === order.proposalId}
            className={'stow-option' + (proposal.id === order.proposalId ? ' selected' : '')}
            disabled={locked} onClick={() => { onProposal(proposal.id); setPicked(0); }}>
            <span className="stow-head">
              <strong>{proposal.label}</strong>
              {option?.equalFootprint && <em>同占地</em>}
              {option?.carries
                ? <PackageCheck size={14} className="ok" aria-label="可承运" />
                : <span className="blocked-tag">抽不出</span>}
            </span>
            <span>{proposal.note}</span>
            {option && <small>
              占地 {option.footprint.width}×{option.footprint.height} 格 · 第 1 站
              {option.blockedAt[0] ? `卡在${piece(option.blockedAt[0]).name}` : '可按序抽出'}
              {option.needsReposition[0] ? '（需换位）' : ''}
            </small>}
          </button>;
        })}
      </div>}
      {live && <p className="hold-note locked">
        已离港：舱内按第 {order.stopIndex} 站卸货后的实际余货摆放，摆法不再可选。
      </p>}

      <div className="tab-row" role="tablist" aria-label="停港阶段">
        {order.stops.map((item, index) => (
          <button key={item.port + index} type="button" role="tab" aria-selected={index === safeStop}
            className={'tab' + (index === safeStop ? ' selected' : '')}
            disabled={live && index !== safeStop} onClick={() => !live && setPicked(index)}>
            <span>{index + 1}. {port(item.port).name}{report?.stops[index]?.settled ? ' · 已离港' : ''}</span>
            <small>卸 {item.unload.map(id => piece(id).short).join(' + ')}</small>
          </button>
        ))}
      </div>

      {stage && stageRouteMoves.length > 0
        ? <RoutePlayer route={stage} stopIndex={safeStop} step={step} onStep={setStep} />
        : <HoldCanvas layout={board} activeId={topMoves}
          track={stageRouteMoves.map(move => ({ from: move.from, to: move.to, piece: move.piece }))} />}

      <div className="hold-summary">
        <div>
          <span>本段重心偏距</span>
          <strong className={balance.ok ? '' : 'danger'}>{balance.offset.toFixed(2)} m</strong>
          <small>上限 {balance.limit.toFixed(2)} m，每次点火逐一验算</small>
        </div>
        <div>
          <span>第 {safeStop + 1} 站抽取</span>
          <strong className={stage?.ok ? '' : 'danger'}>
            {stage ? (stage.ok ? `可抽出 · ${stageRouteMoves.length} 步` : '抽不出') : '—'}
          </strong>
          <small>{report && report.rebalanceMoves[safeStop]
            ? `卸后需再挪 ${report.rebalanceMoves[safeStop]} 步配平`
            : '卸后无需配平'}</small>
        </div>
        <div>
          <span>承运判定</span>
          <strong className={report?.carries ? '' : 'danger'}>{report?.carries ? '可生成计划' : '不可承运'}</strong>
          <small>{report?.carries ? '各站都能按令抽出' : (report ? blockReason(report) ?? '至少一站抽不出指定货件' : '—')}</small>
        </div>
      </div>

      {stop && <p className="hold-note">
        {port(stop.port).name}：须依次抽出 {stopLabel(stop)}；靠港后 {stop.window} 刻内完成可签收。
        后续停港的货可在舱内重排，但不能搬出舱门借地。
      </p>}

      <RouteList route={stage} stopIndex={safeStop} />
    </div>
  </section>;
}
