import type { ActiveOrder, Contract, FlightResult, PlacedPiece } from '../../../shared/document';

export function acceptOrder(
  contract: Contract,
  time: number,
  proposalId: string,
  layout: readonly PlacedPiece[],
): ActiveOrder {
  return {
    ...contract,
    acceptedAt: time,
    stopIndex: 0,
    legStart: time,
    deadline: time + contract.stops[0].window,
    proposalId,
    layout,
  };
}

export const RESULT_LABEL: Record<FlightResult, string> = {
  delivered: '已靠港 · 可卸货',
  late: '逾期到港',
  missed: '错过交会',
  outOfFuel: '燃料不足',
  offBalance: '重心超限',
  blocked: '指定货件抽不出',
};
