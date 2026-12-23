import useMeasurements from '../../../common/hooks/useMeasurements';
const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export default function WeeklyProgressChart({ weeks, metric }) {
  const measurements = useMeasurements();
  const isVolume = metric === 'volumeKg';
  const maximum = Math.max(1, ...weeks.map((week) => week[metric]));
  const chartDescription = weeks
    .map((week) => `${week.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${isVolume ? measurements.format(week[metric], 0) : `${numberFormatter.format(week[metric])} workouts`}`)
    .join(', ');

  return <div className={`insights-bar-chart${isVolume ? '' : ' is-frequency'}`} role="img" aria-label={`Weekly ${isVolume ? 'training volume' : 'workouts'}: ${chartDescription}`}>
    <div className="insights-bar-grid" aria-hidden="true"><span /><span /><span /></div>
    <div className="insights-bar-columns" style={{ gridTemplateColumns: `repeat(${weeks.length},minmax(0,1fr))` }}>{weeks.map((week) => <div key={week.start.toISOString()} className="insights-bar-column"><strong>{isVolume ? numberFormatter.format(measurements.weight(week[metric])) : numberFormatter.format(week[metric])}</strong><div className="insights-bar-track"><span style={{ height: `${week[metric] > 0 ? Math.max(6,week[metric] / maximum * 100) : 0}%` }} /></div><span className="insights-caption">{week.start.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div>)}</div>
  </div>;
}
