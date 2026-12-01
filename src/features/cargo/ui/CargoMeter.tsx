import { round } from '../../../shared/geometry';

export function CargoMeter({ mass, limit }: { mass: number; limit: number }) {
  return <div className="meter-group">
    <div className="metric-caption"><span>货舱载荷</span><strong>{round(mass)} / {limit} t</strong></div>
    <meter min={0} max={limit} value={mass} aria-label="货舱载荷" />
  </div>;
}
