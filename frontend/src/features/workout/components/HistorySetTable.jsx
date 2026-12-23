import { Check, Trophy } from 'lucide-react';
import useMeasurements from '../../../common/hooks/useMeasurements';

export default function HistorySetTable({ sets, label }) {
  const measurements = useMeasurements();
  return <table className="insights-set-table" aria-label={label}>
    <thead><tr><th scope="col">Set</th><th scope="col">Weight</th><th scope="col">Reps</th><th scope="col">Status</th></tr></thead>
    <tbody>{sets.map((set, index) => <tr key={set.id || `${set.setNumber}-${index}`}><th scope="row">{set.setNumber}</th><td>{measurements.format(set.weightKg)}{set.rpe != null && <small>RPE {set.rpe}</small>}</td><td>{set.reps}</td><td><span className="insights-set-status">{set.completed !== false ? <Check size={16} aria-label="Saved" /> : <span>Incomplete</span>}{set.isPr && <Trophy size={15} aria-label="Personal record" />}</span></td></tr>)}</tbody>
  </table>;
}
