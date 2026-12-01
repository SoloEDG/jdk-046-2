import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { StopRoute } from '../../../shared/document';
import { piece } from '../model/hold';
import { routeSegments, walkRoute } from '../lib/walk';
import { HoldCanvas } from './HoldCanvas';

interface Props {
  route: StopRoute | null;
  stopIndex: number;
  step: number;
  onStep: (count: number) => void;
}

/** Step through the extraction route one move at a time. */
export function RoutePlayer({ route, stopIndex, step, onStep }: Props) {
  const [playing, setPlaying] = useState(false);
  const moves = useMemo(
    () => (route ? route.moves.filter(move => move.stage === stopIndex) : []),
    [route, stopIndex],
  );
  const capped = Math.min(step, moves.length);
  const walk = useMemo(
    () => (route ? walkRoute(route.boardStart, moves, capped) : null),
    [route, moves, capped],
  );
  const segments = useMemo(() => routeSegments(moves), [moves]);
  const targets = useMemo(() => new Set(route ? route.unload : []), [route]);

  useEffect(() => {
    if (!playing) return;
    if (capped >= moves.length) { setPlaying(false); return; }
    const timer = setTimeout(() => onStep(capped + 1), 420);
    return () => clearTimeout(timer);
  }, [playing, capped, moves.length, onStep]);

  // Rewind when the displayed stop changes.
  useEffect(() => { onStep(0); }, [stopIndex, onStep]);

  if (!route || !walk) return null;
  const current = capped > 0 ? moves[capped - 1] : null;
  const toggle = () => {
    if (capped >= moves.length) onStep(0);
    setPlaying(value => !value);
  };
  return <div className="route-player">
    <div className="route-head">
      <h3>抽取演示</h3>
      <div className="player-controls">
        <button aria-label="回到起点" title="回到起点" onClick={() => { setPlaying(false); onStep(0); }} disabled={capped === 0}><SkipBack size={14} /></button>
        <button aria-label={playing ? '暂停演示' : '播放演示'} title={playing ? '暂停演示' : '播放演示'} onClick={toggle}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button aria-label="下一步" title="下一步" onClick={() => { setPlaying(false); onStep(Math.min(moves.length, capped + 1)); }} disabled={capped >= moves.length}><SkipForward size={14} /></button>
        <span className="numeric">{capped} / {moves.length}</span>
      </div>
    </div>
    <input type="range" min={0} max={moves.length} step={1} value={capped}
      aria-label="抽取步骤" onChange={event => { setPlaying(false); onStep(event.currentTarget.valueAsNumber); }} />
    <HoldCanvas layout={walk.layout} activeId={current ? current.piece : null} ghost={walk.ghost} />
    <div className="player-status" aria-live="polite">
      {current
        ? <><strong>{piece(current.piece).name}</strong>{current.kind === 'turn' ? '原地转向' : `移到第 ${current.to.x + 1} 列 ${current.to.y + 1} 排`}{current.to.x >= 10 ? ' · 已出舱门' : ''}</>
        : <span className="empty">起点。按播放逐格演示抽取过程。</span>}
      {walk.removed.length > 0 && <small>已抽出：{walk.removed.map(id => piece(id).name).join('、')}</small>}
    </div>
    <ol className="segments">
      {segments.map((segment, index) => {
        const draw = targets.has(segment.piece);
        return <li key={index} className={(segment.piece === current?.piece ? 'active ' : '') + (draw ? 'draw' : 'shunt')}>
          <span>{index + 1}. {draw ? '抽出' : '换位'} · {piece(segment.piece).name}</span>
          <small>第 {segment.from + 1}–{segment.to + 1} 步</small>
        </li>;
      })}
    </ol>
  </div>;
}
