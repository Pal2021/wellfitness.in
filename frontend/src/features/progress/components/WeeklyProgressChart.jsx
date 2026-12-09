import useMeasurements from '../../../common/hooks/useMeasurements';
const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export default function WeeklyProgressChart({ weeks, metric }) {
  const measurements = useMeasurements();
  const isVolume = metric === 'volumeKg';
  const maximum = Math.max(1, ...weeks.map((week) => week[metric]));
  const chartDescription = weeks
    .map((week) => `${week.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${isVolume ? measurements.format(week[metric], 0) : `${numberFormatter.format(week[metric])} workouts`}`)
    .join(', ');

  return (
    <div role="img" aria-label={`Weekly ${isVolume ? 'training volume' : 'workouts'}: ${chartDescription}`}>
      <div className="grid h-48 grid-cols-4 items-end gap-3 border-b border-line pb-2 md:gap-6">
        {weeks.map((week) => (
          <div key={week.start.toISOString()} className="flex h-full flex-col items-center justify-end gap-2">
            <span className="text-xs font-semibold tabular-nums text-muted">
              {isVolume ? measurements.format(week[metric], 0) : numberFormatter.format(week[metric])}
            </span>
            <div className="flex h-36 w-full items-end overflow-hidden rounded-t-lg bg-elevated">
              <div
                className="w-full rounded-t-lg bg-brand transition-[height] duration-300"
                style={{ height: `${week[metric] > 0 ? Math.max(6, (week[metric] / maximum) * 100) : 0}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-3 text-center text-xs text-muted md:gap-6">
        {weeks.map((week) => (
          <span key={week.start.toISOString()}>
            {week.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </span>
        ))}
      </div>
    </div>
  );
}
