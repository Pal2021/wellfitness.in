import { Award } from 'lucide-react';
import useMeasurements from '../../../common/hooks/useMeasurements';
import { recordPresentation } from '../utils/personalRecords';

export default function PersonalRecordCard({ record }) {
  const measurements = useMeasurements();
  const view = recordPresentation(record);
  return <article className="insights-record insights-surface">
    <span className="insights-award"><Award size={28} aria-hidden="true" /></span>
    <h3>{record.exerciseName || 'Exercise'}</h3>
    <strong>{view.bodyweight ? `${record.reps} reps` : record.estimated1rm == null ? '—' : measurements.format(Number(record.estimated1rm), 0)}</strong>
    <p className="insights-caption">{view.bodyweight ? 'Bodyweight best' : 'Estimated 1RM'}</p>
    {view.conventionLabel && <p className="insights-caption">{view.conventionLabel}</p>}
    {view.historical && <p className="insights-caption">Historical record</p>}
    {view.dateTime ? <time className="insights-caption" dateTime={view.dateTime}>{view.dateLabel}</time> : <p className="insights-caption">{view.dateLabel}</p>}
  </article>;
}
