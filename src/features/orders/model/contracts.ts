import type { Contract } from '../../../shared/document';

/**
 * Waybills. Each lists every proposal the shipper drafted for the same hold,
 * the stop windows, and the freight. Two proposals can occupy the same floor
 * footprint; only the one whose long piece can actually be drawn at the first
 * port may generate a carrying plan.
 */
export const CONTRACTS: readonly Contract[] = [
  {
    id: 'relay',
    title: '两站接力 · 阀组与医药',
    origin: 'dawn',
    cargoIds: ['valves', 'cells', 'medicine'],
    stops: [
      { port: 'jade', unload: ['valves'], window: 78, reward: 610 },
      { port: 'ember', unload: ['cells', 'medicine'], window: 86, reward: 540 },
    ],
    proposals: [
      {
        id: 'relay-a',
        label: '摆法 甲 · 长件横放在门道',
        note: '空出靠门两排，长件一端正对舱门；小件压在中段。',
        layout: [
          { id: 'valves', pose: { x: 1, y: 2, o: 0 } },
          { id: 'cells', pose: { x: 5, y: 2, o: 1 } },
          { id: 'medicine', pose: { x: 4, y: 1, o: 0 } },
        ],
      },
      {
        id: 'relay-b',
        label: '摆法 乙 · 同占地，长件竖立',
        note: '占地与甲完全相同，但长件竖着卡在后舱，门口只留一行。',
        layout: [
          { id: 'valves', pose: { x: 5, y: 1, o: 1 } },
          { id: 'cells', pose: { x: 1, y: 2, o: 0 } },
          { id: 'medicine', pose: { x: 4, y: 1, o: 1 } },
        ],
      },
    ],
  },
  {
    id: 'ore',
    title: '矿样中转 · 电芯续运',
    origin: 'jade',
    cargoIds: ['valves', 'cells', 'samples'],
    stops: [
      { port: 'ember', unload: ['samples'], window: 74, reward: 520 },
      { port: 'dawn', unload: ['valves', 'cells'], window: 92, reward: 700 },
    ],
    proposals: [
      {
        id: 'ore-a',
        label: '摆法 甲 · 矿样贴门',
        note: '矿样单件放在门口一格，长件沿下层横贯，电芯竖在中段。',
        layout: [
          { id: 'valves', pose: { x: 0, y: 2, o: 0 } },
          { id: 'cells', pose: { x: 6, y: 1, o: 1 } },
          { id: 'samples', pose: { x: 9, y: 1, o: 1 } },
        ],
      },
      {
        id: 'ore-b',
        label: '摆法 乙 · 长件立舱',
        note: '长件竖着卡进顶排，看着更省门口，但舱内无处可横转。',
        layout: [
          { id: 'valves', pose: { x: 0, y: 0, o: 1 } },
          { id: 'cells', pose: { x: 6, y: 1, o: 1 } },
          { id: 'samples', pose: { x: 9, y: 1, o: 1 } },
        ],
      },
    ],
  },
  {
    id: 'valve',
    title: '阀组回程 · 医药随行',
    origin: 'ember',
    cargoIds: ['valves', 'cells', 'medicine'],
    stops: [
      { port: 'dawn', unload: ['cells'], window: 80, reward: 560 },
      { port: 'jade', unload: ['valves', 'medicine'], window: 88, reward: 640 },
    ],
    proposals: [
      {
        id: 'valve-a',
        label: '摆法 甲 · 电芯挡门待挪',
        note: '电芯先占住门道，抽长件前需要先把它换到后舱空位。',
        layout: [
          { id: 'valves', pose: { x: 3, y: 1, o: 0 } },
          { id: 'cells', pose: { x: 7, y: 1, o: 1 } },
          { id: 'medicine', pose: { x: 0, y: 3, o: 1 } },
        ],
      },
      {
        id: 'valve-b',
        label: '摆法 乙 · 长件立舱',
        note: '长件改成竖放，门口一时清爽，却没有回转空间。',
        layout: [
          { id: 'valves', pose: { x: 2, y: 1, o: 1 } },
          { id: 'cells', pose: { x: 7, y: 1, o: 1 } },
          { id: 'medicine', pose: { x: 0, y: 3, o: 1 } },
        ],
      },
    ],
  },
];
