import { PIECES } from '../../hold/model/hold';

/** Total payload the hold may carry, tonnes. */
export const HOLD_LIMIT = 15;
export const HULL_MASS = 12;

/** One catalogue row per physical piece; masses live with the hold specs. */
export const CARGO = PIECES.map(item => ({
  id: item.id,
  name: item.name,
  mass: item.mass,
  code: item.short,
  color: item.color,
}));

export const cargo = (id: string) => CARGO.find(item => item.id === id)!;
