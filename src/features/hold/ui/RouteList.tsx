import type { RouteMove, StopRoute } from '../../../shared/document';
import { piece } from '../model/hold';

interface Props {
  route: StopRoute | null;
  stopIndex: number;
}

const describe = (move: RouteMove) => {
  const name = piece(move.piece).name;
  const verb = move.kind === 'turn' ? '原地转向' : '平移';
  const x = move.kind === 'turn' ? '' : `（第 ${move.to.x + 1} 列 ${move.to.y + 1} 排）`;
  return `${name}${verb}${x}`;
};

export function RouteList({ route, stopIndex }: Props) {
  if (!route) return null;
  const moves = route.moves.filter(move => move.stage === stopIndex);
  if (!route.ok) {
    return <div className="route-block">
      <h3>抽取路线</h3>
      <p className="danger">按当前摆法，第 {stopIndex + 1} 站无法把指定货件依次抽出。
        其余货件即使可以在舱内重排，也不能越过舱门线。</p>
    </div>;
  }
  if (moves.length === 0) {
    return <div className="route-block">
      <h3>抽取路线</h3>
      <p className="empty">本段无需移动：指定货件已正对舱门。</p>
    </div>;
  }
  // Group by the piece being drawn at that moment, so repositions read clearly.
  const groups: { draw: string | null; moves: RouteMove[] }[] = [];
  for (const move of moves) {
    const isDraw = !groups.some(group => group.draw === move.piece);
    if (isDraw) groups.push({ draw: move.piece, moves: [] });
    groups[groups.length - 1].moves.push(move);
  }
  return <div className="route-block">
    <h3>抽取路线 · 共 {moves.length} 步</h3>
    <ol className="route-list">
      {groups.map((group, index) => <li key={index}>
        <span className="route-step">第 {index + 1} 段</span>
        <span className="route-draw">抽出 {piece(group.draw!).name}</span>
        <ol className="route-moves">
          {group.moves.map((move, moveIndex) => <li key={moveIndex}
            className={move.piece === group.draw ? 'draw' : 'shunt'}>
            {move.piece === group.draw ? '' : '换位 · '}{describe(move)}
          </li>)}
        </ol>
      </li>)}
    </ol>
  </div>;
}
