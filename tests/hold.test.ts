/**
 * Hold and waybill invariants. Run with:  npx tsx tests/hold.test.ts
 *
 * These are plain assertions over the pure modules — no DOM required.
 */
import type { ActiveOrder, PlacedPiece } from '../src/shared/document';
import { CONTRACTS } from '../src/features/orders/model/contracts';
import {
  doPosesOverlap, isOutside, planStop, routeOut, validLayout,
} from '../src/features/hold/lib/motion';
import { footprintOf, footprintsEqual } from '../src/features/hold/lib/footprint';
import { cargoBalance } from '../src/features/hold/lib/balance';
import { assessOrder } from '../src/features/hold/lib/plan';
import { piece, PIECES } from '../src/features/hold/model/hold';
import { simulateLeg } from '../src/features/maneuvers/model/voyage';
import { choosePlan } from '../src/features/maneuvers/lib/burns';
import { shipMass } from '../src/features/cargo/lib/manifest';
import { FUEL_CAPACITY } from '../src/features/maneuvers/model/constants';
import { bookOrder, chooseProposal, initialSession, refuel, settleStop, currentStop } from '../src/app/operations';

let passed = 0;
let failed = 0;
const check = (name: string, condition: boolean, detail = '') => {
  if (condition) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
};

const type = (spec: [string, number, number, 0 | 1][]): PlacedPiece[] =>
  spec.map(([id, x, y, o]) => ({ id, pose: { x, y, o } }));

console.log('\n# 货舱几何');
for (const spec of PIECES) {
  // a piece parked in the middle of the hatch row can be drawn without any shunting
  const pose = { x: 10 - spec.length, y: 1, o: 0 as const };
  const layout = [{ id: spec.id, pose }];
  const route = routeOut(spec.id, layout);
  check(`${spec.name} 正对舱门可直接抽出`, validLayout(layout) && route.ok, route.status);
}

{
  // vertical long piece: the deck has no 4x4 pillar-free window, so it can never turn
  const layout = type([['valves', 0, 0, 1]]);
  const route = routeOut('valves', layout);
  check('长件竖立在舱内被证明抽不出', !route.ok && route.proof === 'static', `${route.status}/${route.proof}`);
}

{
  // a small piece parked across the long one's lane has to be moved out of the way first
  const layout = type([['valves', 2, 1, 0], ['cells', 7, 1, 1]]);
  const route = routeOut('valves', layout);
  const shunted = route.moves.some(move => move.id !== 'valves');
  check('抽出长件前会先挪开挡路货件', route.ok && shunted);
  check('换位不会把其它货件搬出舱门',
    route.moves.every(move => move.id === 'valves' || !isOutside(move.to, move.id)));
}

console.log('\n# 每张运单都两种摆法');
for (const contract of CONTRACTS) {
  const reports = assessOrder({
    ...contract, acceptedAt: 0, stopIndex: 0, legStart: 0,
    deadline: contract.stops[0].window, proposalId: contract.proposals[0].id,
    layout: contract.proposals[0].layout,
  } as ActiveOrder);
  check(`${contract.title} 有两个摆法`, contract.proposals.length === 2);
  check(`${contract.title} 至少一个摆法可承运`, reports.some(r => r.carries));
  check(`${contract.title} 至少一个摆法抽不出`, reports.some(r => !r.carries));
  check(`${contract.title} 摆法均为合法装载`, contract.proposals.every(p => validLayout(p.layout)));
}

console.log('\n# 同占地不同结局');
{
  const contract = CONTRACTS.find(c => c.id === 'relay')!;
  const [good, decoy] = contract.proposals;
  check('两种摆法占地相同', footprintsEqual(footprintOf(good.layout), footprintOf(decoy.layout)));
  const goodPlan = planStop(contract.stops[0].unload, good.layout);
  const decoyPlan = planStop(contract.stops[0].unload, decoy.layout);
  check('甲摆法能抽出前站长件', goodPlan.ok);
  check('乙摆法抽不出前站长件', !decoyPlan.ok && !decoyPlan.inconclusive);
}

console.log('\n# 承运与靠港');
{
  const contract = CONTRACTS.find(c => c.id === 'relay')!;
  let session = bookOrder(initialSession, contract);
  check('接单默认选可承运的摆法',
    Boolean(session.order) && assessOrder(session.order!).find(r => r.proposalId === session.order!.proposalId)!.carries);

  session = chooseProposal(session, contract.proposals[1].id);
  const badReport = assessOrder(session.order!).find(r => r.proposalId === session.order!.proposalId)!;
  check('换成抽不出的摆法后不能承运', !badReport.carries);

  session = chooseProposal(session, contract.proposals[0].id);
  const report = assessOrder(session.order!).find(r => r.proposalId === session.order!.proposalId)!;
  const stop = currentStop(session.order!)!;
  const stage = report.stops[0];
  const plan = choosePlan(session.port, stop.port, session.time,
    shipMass(stage.boardStart.map(p => p.id)), stop.window)!;
  const voyage = simulateLeg({
    id: 1, order: session.order!, plan, layout: stage.boardStart, time: session.time,
    fuel: session.fuel, from: session.port, to: stop.port, unload: stop.unload,
    deadline: session.order!.deadline, stopIndex: 0, route: stage,
  });
  check('前站可正常靠港', voyage.result === 'delivered', voyage.result);
  const before = session.order!.proposalId;
  session = settleStop(session, voyage);
  check('卸货后进入下一站', session.order?.stopIndex === 1);
  check('卸货后舱内只剩后续货件',
    session.order?.layout.map(p => p.id).join(',') === 'cells,medicine');
  check('离港后不可再改摆法', chooseProposal(session, 'relay-b').order!.proposalId === before);
  const fuelAfter = session.fuel;
  session = refuel(session);
  check('中途补给按实际余油重算，不超容量', session.fuel === FUEL_CAPACITY && fuelAfter < FUEL_CAPACITY);

  const report2 = assessOrder(session.order!).find(r => r.proposalId === session.order!.proposalId)!;
  const stop2 = currentStop(session.order!)!;
  const stage2 = report2.stops[1];
  const plan2 = choosePlan(session.port, stop2.port, session.time,
    shipMass(stage2.boardStart.map(p => p.id)), stop2.window)!;
  const voyage2 = simulateLeg({
    id: 2, order: session.order!, plan: plan2, layout: stage2.boardStart, time: session.time,
    fuel: session.fuel, from: session.port, to: stop2.port, unload: stop2.unload,
    deadline: session.order!.deadline, stopIndex: 1, route: stage2,
  });
  session = settleStop(session, voyage2);
  check('末站完成整单结算', session.order === null && session.failed === null);
  check('总收入等于各站奖励之和',
    session.credits === contract.stops.reduce((sum, item) => sum + item.reward, 0));
}

console.log('\n# 签收条件');
{
  const contract = CONTRACTS.find(c => c.id === 'relay')!;
  let session = bookOrder(initialSession, contract);
  session = chooseProposal(session, contract.proposals[1].id); // 抽不出长件
  const report = assessOrder(session.order!).find(r => r.proposalId === session.order!.proposalId)!;
  const stop = currentStop(session.order!)!;
  const stage = report.stops[0];
  const plan = choosePlan(session.port, stop.port, session.time,
    shipMass(stage.boardStart.map(p => p.id)), stop.window)!;
  const voyage = simulateLeg({
    id: 1, order: session.order!, plan, layout: stage.boardStart, time: session.time,
    fuel: session.fuel, from: session.port, to: stop.port, unload: stop.unload,
    deadline: session.order!.deadline, stopIndex: 0, route: stage,
  });
  check('抽不出指定货件时靠港不签收', voyage.result === 'blocked', voyage.result);
  session = settleStop(session, voyage);
  check('未签收则订单作废且不给运费',
    session.order === null && session.credits === 0 && Boolean(session.failed));
}

console.log('\n# 重心');
{
  const balanced = type([['valves', 2, 1, 0], ['cells', 6, 1, 1], ['medicine', 1, 2, 0]]);
  check('居中摆放通过重心校验', cargoBalance(balanced).ok);
  const corner = type([['valves', 0, 4, 0], ['cells', 0, 0, 1], ['medicine', 0, 2, 1]]);
  check('靠边摆放超出重心上限', !cargoBalance(corner).ok);
  const overlap = type([['cells', 0, 0, 0], ['medicine', 1, 0, 0]]);
  check('重叠摆放不是合法装载', !validLayout(overlap));
  check('同格重叠被检测到', doPosesOverlap(
    { id: 'cells', pose: { x: 0, y: 0, o: 0 } },
    { id: 'medicine', pose: { x: 1, y: 0, o: 0 } },
  ));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
