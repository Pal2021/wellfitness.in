import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Weight } from 'lucide-react';
import { addWeightEntry, deleteWeightEntry, getCurrentPlan, getWeightEntries, updateWeightEntry } from '../../../services/apiClient';
import useMeasurements from '../../../common/hooks/useMeasurements';
import { useAuth } from '../../../common/context/AuthContext';
import '../styles/bodyWeight.css';

const today = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
const dateLabel = (value) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function BodyWeightSection() {
  const measurements = useMeasurements();
  const { user } = useAuth();
  const [entries, setEntries] = useState([]);
  const [target, setTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const [history, plan] = await Promise.allSettled([getWeightEntries(), getCurrentPlan()]);
    if (history.status === 'fulfilled') setEntries(history.value.data?.data || []);
    else setError('Could not load weight history. Try again.');
    if (plan.status === 'fulfilled') setTarget(plan.value.data?.data?.preferences?.targetWeightKg ?? null);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const points = useMemo(() => entries.filter((item) => item.weightKg != null).sort((a, b) => a.loggedDate.localeCompare(b.loggedDate)), [entries]);
  const first = points[0];
  const last = points.at(-1);
  const currentKg = last?.weightKg ?? (Number(user?.bodyweightKg) || null);
  const changeKg = first && last ? Number(last.weightKg) - Number(first.weightKg) : null;
  const display = (kg) => kg == null ? '—' : `${Number(measurements.weight(kg).toFixed(1))} ${measurements.unit}`;
  const chart = useMemo(() => {
    if (!points.length) return '';
    const values = points.map((item) => Number(item.weightKg));
    const min = Math.min(...values) - 1;
    const max = Math.max(...values) + 1;
    const span = Math.max(1, new Date(`${points.at(-1).loggedDate}T12:00:00`) - new Date(`${points[0].loggedDate}T12:00:00`));
    return points.map((item, index) => {
      const elapsed = new Date(`${item.loggedDate}T12:00:00`) - new Date(`${points[0].loggedDate}T12:00:00`);
      const x = points.length === 1 ? 50 : 8 + elapsed / span * 84;
      const y = 80 - (values[index] - min) / (max - min) * 60;
      return `${x},${y}`;
    }).join(' ');
  }, [points]);

  const reset = () => { setEditing(null); setDate(today()); setWeight(''); setConfirmDelete(null); };
  const save = async (event) => {
    event.preventDefault();
    const kg = Number(measurements.kg(Number(weight)).toFixed(2));
    if (!Number.isFinite(kg) || kg < 20 || kg > 500) { setError('Enter a weight between 20 and 500 kg.'); return; }
    setBusy(true); setError('');
    try {
      const payload = { loggedDate: date, weightKg: kg };
      if (editing) await updateWeightEntry(editing, payload);
      else await addWeightEntry(payload);
      reset(); await load();
    } catch (requestError) { setError(requestError?.response?.data?.message || 'Could not save weight. Try again.'); }
    finally { setBusy(false); }
  };
  const remove = async (id) => {
    setBusy(true); setError('');
    try { await deleteWeightEntry(id); reset(); await load(); }
    catch (requestError) { setError(requestError?.response?.data?.message || 'Could not delete weight. Try again.'); }
    finally { setBusy(false); }
  };

  return <section className="weight-section" aria-labelledby="weight-title">
    <header className="weight-heading"><h2 id="weight-title"><Weight size={19} aria-hidden="true" />Weight trend</h2></header>
    {loading ? <p className="weight-caption">Loading weight history…</p> : <>
      <div className="weight-metrics">
        <div><small>Starting</small><strong>{display(first?.weightKg)}</strong></div>
        <div><small>Current</small><strong>{display(currentKg)}</strong></div>
        <div><small>Target</small><strong>{display(target)}</strong></div>
        <div><small>Total change</small><strong>{changeKg == null ? '—' : `${changeKg > 0 ? '+' : ''}${Number(measurements.weight(changeKg).toFixed(1))} ${measurements.unit}`}</strong></div>
      </div>
      {points.length > 0 ? <div className="weight-chart"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Body weight from ${dateLabel(first.loggedDate)} to ${dateLabel(last.loggedDate)}`}><polyline points={chart} fill="none" stroke="var(--color-protein)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />{points.length === 1 && <circle cx="50" cy="50" r="2" fill="var(--color-protein)" />}</svg><div><span>{dateLabel(first.loggedDate)}</span><span>{dateLabel(last.loggedDate)}</span></div></div> : <p className="weight-caption">Record a weight to see your trend.</p>}
      {points.length > 0 && <details className="weight-history"><summary>Weight entries ({points.length})</summary><ul>{[...points].reverse().map((item) => <li key={item.id}><span>{dateLabel(item.loggedDate)} · {display(item.weightKg)}</span><button type="button" aria-label={`Edit weight on ${dateLabel(item.loggedDate)}`} onClick={() => { setEditing(item.id); setDate(item.loggedDate); setWeight(String(Number(measurements.weight(item.weightKg).toFixed(2)))); }}><Pencil size={16} /></button><button type="button" aria-label={`Delete weight on ${dateLabel(item.loggedDate)}`} onClick={() => setConfirmDelete(item.id)}><Trash2 size={16} /></button></li>)}</ul></details>}
      {confirmDelete && <div className="weight-confirm" role="group" aria-label="Confirm weight deletion"><span>Delete this weight entry?</span><button type="button" disabled={busy} onClick={() => remove(confirmDelete)}>Delete</button><button type="button" onClick={() => setConfirmDelete(null)}>Cancel</button></div>}
      <form onSubmit={save} className="weight-form"><label>Date<input required type="date" max={today()} value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Weight ({measurements.unit})<input required type="number" min={measurements.unit === 'lb' ? '44' : '20'} max={measurements.unit === 'lb' ? '1102' : '500'} step="0.01" inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} /></label><button type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Record weight'}</button>{editing && <button type="button" onClick={reset}>Cancel edit</button>}</form>
    </>}
    {error && <p className="weight-error" role="alert">{error} {points.length === 0 && <button type="button" onClick={load}>Retry</button>}</p>}
  </section>;
}
