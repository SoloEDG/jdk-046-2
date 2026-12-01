import { cargo, HULL_MASS } from '../model/catalog';

export { HULL_MASS };

export const loadMass = (ids: readonly string[]) => ids.reduce((mass, id) => mass + (cargo(id)?.mass ?? 0), 0);
export const shipMass = (ids: readonly string[]) => HULL_MASS + loadMass(ids);
