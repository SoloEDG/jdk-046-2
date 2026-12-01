import { CELL, DOOR_ROWS, GRID_H, GRID_W, PILLARS, piece, pieceCells } from '../model/hold';
import type { PlacedPiece } from '../../../shared/document';
import { holdCentre } from '../lib/balance';

interface Props {
  layout: readonly PlacedPiece[];
  /** Piece currently being pulled, highlighted along with its route. */
  activeId?: string | null;
  /** Highlighted route moves, drawn as arrows between cell centres. */
  track?: readonly { from: { x: number; y: number; o: 0 | 1 }; to: { x: number; y: number; o: 0 | 1 }; piece: string }[];
  /** Live position of a piece part-way through a replay. */
  ghost?: PlacedPiece | null;
  compact?: boolean;
}

const W = GRID_W * CELL;
const H = GRID_H * CELL;

const centreOf = (pose: { x: number; y: number; o: 0 | 1 }, id: string) => {
  const cells = pieceCells(pose, piece(id));
  const cx = cells.reduce((sum, c) => sum + c.x + 0.5, 0) / cells.length;
  const cy = cells.reduce((sum, c) => sum + c.y + 0.5, 0) / cells.length;
  return { x: cx * CELL, y: cy * CELL };
};

export function HoldCanvas({ layout, activeId, track, ghost, compact }: Props) {
  const centre = holdCentre;
  const PAD = compact ? 20 : 22;
  const width = W + PAD * 2;
  const height = H + PAD + 26;
  return <svg
    className={'hold-svg' + (compact ? ' compact' : '')}
    viewBox={`${-PAD} ${-PAD} ${width} ${height}`}
    role="img"
    aria-label="货舱俯视布局：固定隔柱、右侧舱门与货件位置"
  >
    <defs>
      <marker id="route-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
        <path d="M 0 1 L 8 5 L 0 9 z" fill="currentColor" />
      </marker>
    </defs>

    <rect x={0} y={0} width={W} height={H} fill="#121b1e" stroke="#4d6660" strokeWidth={2} rx={4} />
    {Array.from({ length: GRID_W + 1 }, (_, i) => (
      <line key={'v' + i} x1={i * CELL} y1={0} x2={i * CELL} y2={H} stroke="#1b272a" strokeWidth={1} />
    ))}
    {Array.from({ length: GRID_H + 1 }, (_, i) => (
      <line key={'h' + i} x1={0} y1={i * CELL} x2={W} y2={i * CELL} stroke="#1b272a" strokeWidth={1} />
    ))}

    {PILLARS.map((cell, index) => <g key={'pillar' + index} className="hold-pillar">
      <rect x={cell.x * CELL + 1} y={cell.y * CELL + 1} width={CELL - 2} height={CELL - 2} rx={2}
        fill="#3a4c48" stroke="#4d6660" strokeWidth={1} />
    </g>)}

    {layout.map(({ id, pose }) => {
      const spec = piece(id);
      const cells = pieceCells(pose, spec);
      const minX = Math.min(...cells.map(c => c.x));
      const maxX = Math.max(...cells.map(c => c.x)) + 1;
      const minY = Math.min(...cells.map(c => c.y));
      const maxY = Math.max(...cells.map(c => c.y)) + 1;
      const active = activeId === id;
      return <g key={id} className={'hold-piece ' + spec.color + (active ? ' active' : '')}>
        <rect
          x={minX * CELL + 3}
          y={minY * CELL + 3}
          width={(maxX - minX) * CELL - 6}
          height={(maxY - minY) * CELL - 6}
          rx={5}
          fill="currentColor"
          fillOpacity={active ? .4 : .2}
          stroke="currentColor"
          strokeWidth={active ? 2.2 : 1.4}
        />
        <text x={(minX + (maxX - minX) / 2) * CELL} y={(minY + (maxY - minY) / 2) * CELL + 4}
          textAnchor="middle" fill="currentColor" fontSize={compact ? 11 : 12} fontWeight={700}>{spec.short}</text>
      </g>;
    })}

    {track && track.length > 0 && <g className="hold-track" fill="none" strokeWidth={1.4}
      strokeDasharray="4 4" markerEnd="url(#route-arrow)">
      {track.map((move, index) => {
        const from = centreOf(move.from, move.piece);
        const to = centreOf(move.to, move.piece);
        return <line key={index} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
          className={move.piece === activeId ? 'lane-draw' : 'lane-shunt'} />;
      })}
    </g>}

    {ghost && (() => {
      const spec = piece(ghost.id);
      const cells = pieceCells(ghost.pose, spec);
      const minX = Math.min(...cells.map(c => c.x));
      const maxX = Math.max(...cells.map(c => c.x)) + 1;
      const minY = Math.min(...cells.map(c => c.y));
      const maxY = Math.max(...cells.map(c => c.y)) + 1;
      return <rect x={minX * CELL + 2} y={minY * CELL + 2} width={(maxX - minX) * CELL - 4}
        height={(maxY - minY) * CELL - 4} rx={5} fill="#fff3d8" fillOpacity={.18}
        stroke="#fff3d8" strokeWidth={2} strokeDasharray="6 4" />;
    })()}

    {/* hatch opening, drawn last so it sits on top of the wall */}
    <rect x={W - 1} y={DOOR_ROWS[0] * CELL} width={5} height={DOOR_ROWS.length * CELL} fill="#8edaaf" />
    <text x={W + 8} y={DOOR_ROWS[1] * CELL + 4} fill="#8edaaf" fontSize={11} fontWeight={700}>舱门</text>
    <line x1={W} y1={-6} x2={W} y2={DOOR_ROWS[0] * CELL} stroke="#f49c86" strokeWidth={2.5} />
    <line x1={W} y1={(DOOR_ROWS[1] + 1) * CELL} x2={W} y2={H + 6} stroke="#f49c86" strokeWidth={2.5} />

    {!compact && <g opacity={0.9}>
      <circle cx={centre.x} cy={centre.y} r={9} fill="none" stroke="#e3edef" strokeWidth={1} strokeDasharray="2 3" />
      <line x1={centre.x - 6} y1={centre.y} x2={centre.x + 6} y2={centre.y} stroke="#e3edef" strokeWidth={1} />
      <line x1={centre.x} y1={centre.y - 6} x2={centre.x} y2={centre.y + 6} stroke="#e3edef" strokeWidth={1} />
    </g>}

    <text x={0} y={H + 18} fill="#7f948f" fontSize={10}>深 {GRID_H} 格 · 每格 {CELL} m</text>
    <text x={W} y={H + 18} textAnchor="end" fill="#7f948f" fontSize={10}>货件只能经右侧舱门取出</text>
  </svg>;
}
