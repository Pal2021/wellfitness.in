import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Dumbbell } from 'lucide-react';
import { getExerciseProgress, getExerciseSessionHistory } from '../../../services/apiClient';
import useMeasurements from '../../../common/hooks/useMeasurements';

import HistorySetTable from '../../workout/components/HistorySetTable';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function StrengthTrend({ sessions }) {
  const measurements = useMeasurements();
  const recent = sessions.slice(0, 8).reverse();
  const maximum = Math.max(1, ...recent.map((session) => Number(session.bestWeightKg) || 0));

  return <div className="insights-strength-chart"><h3 className="insights-caption">Best weight by session / latest {recent.length}</h3><div role="img" aria-label={`Best weight by session: ${recent.map((session) => `${formatDate(session.startTime)}: ${measurements.format(session.bestWeightKg)}`).join(', ')}`} className="insights-bar-chart is-strength"><div className="insights-bar-grid" aria-hidden="true"><span /><span /><span /></div><div className="insights-bar-columns" style={{ gridTemplateColumns: `repeat(${recent.length},minmax(0,1fr))` }}>{recent.map((session) => {
    const weight = Number(session.bestWeightKg) || 0;
    return <div key={session.sessionId} className="insights-bar-column"><strong>{measurements.weight(weight).toLocaleString(undefined,{maximumFractionDigits:1})}</strong><div className="insights-bar-track"><span style={{ height: `${weight > 0 ? Math.max(5,weight / maximum * 100) : 0}%` }} /></div><span className="insights-caption">{new Date(session.startTime).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})}</span></div>;
  })}</div></div></div>;
}

export default function ExerciseProgress() {
  const measurements = useMeasurements();
  const [searchParams] = useSearchParams();
  const requestedExerciseId = searchParams.get('exerciseId');
  const [exercises, setExercises] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [sessions, setSessions] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getExerciseProgress()
      .then((response) => {
        if (cancelled) return;
        const items = response.data?.data || [];
        setExercises(items);
        setHistoryLoading(items.length > 0);
        setSelectedId((current) => {
          if (items.some((item) => item.exerciseId === current)) return current;
          if (items.some((item) => item.exerciseId === requestedExerciseId)) return requestedExerciseId;
          return items[0]?.exerciseId || '';
        });
      })
      .catch(() => {
        if (!cancelled) setListError('Could not load exercise progress.');
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => { cancelled = true; };
  }, [reloadKey, requestedExerciseId]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    getExerciseSessionHistory(selectedId)
      .then((response) => {
        if (!cancelled) setSessions(response.data?.data || []);
      })
      .catch(() => {
        if (!cancelled) setHistoryError('Could not load sessions for this exercise.');
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedId, reloadKey]);

  const selectExercise = (event) => {
    setSelectedId(event.target.value);
    setSessions([]);
    setHistoryError('');
    setHistoryLoading(true);
  };

  const retry = () => {
    setListError('');
    setHistoryError('');
    setListLoading(true);
    setHistoryLoading(Boolean(selectedId));
    setReloadKey((value) => value + 1);
  };

  const selected = exercises.find((exercise) => exercise.exerciseId === selectedId);

  return <section className="insights-exercise insights-surface" aria-labelledby="exercise-progress-title">
    <header className="insights-heading"><h2 id="exercise-progress-title"><Dumbbell size={19} aria-hidden="true" />Strength progression</h2></header>
    {exercises.length > 0 && <div className="insights-exercise-picker"><label htmlFor="progress-exercise">Exercise</label><select id="progress-exercise" value={selectedId} onChange={selectExercise}>{exercises.map((exercise) => <option key={exercise.exerciseId} value={exercise.exerciseId}>{exercise.exerciseName || 'Exercise'}</option>)}</select></div>}
    {listLoading && <p role="status" className="insights-caption insights-loading">Loading exercises...</p>}
    {!listLoading && listError && <div role="alert" className="insights-error">{listError}<button type="button" onClick={retry} className="insights-text-action">Try again</button></div>}
    {!listLoading && !listError && exercises.length === 0 && <div className="insights-inline-empty"><Dumbbell size={24} aria-hidden="true" /><p>Complete a workout to see your strength history.</p></div>}
    {!listLoading && !listError && selected && <>
      <p className="insights-caption">{selected.sessionCount} completed {selected.sessionCount === 1 ? 'session' : 'sessions'} / last {formatDate(selected.lastPerformedAt)}</p>
      {historyLoading && <p role="status" className="insights-caption insights-loading">Loading sessions...</p>}
      {!historyLoading && historyError && <div role="alert" className="insights-error">{historyError}<button type="button" onClick={retry} className="insights-text-action">Try again</button></div>}
      {!historyLoading && !historyError && sessions.length > 0 && <><p className="insights-caption insights-strength-label">Last session's best</p><p className="insights-large-number">{measurements.weight(Number(sessions[0].bestWeightKg) || 0).toLocaleString(undefined,{maximumFractionDigits:1})}<small>{measurements.unit}</small></p><StrengthTrend sessions={sessions} /><details className="insights-exercise-sessions"><summary>All sessions<span>{sessions.length}<ChevronDown size={17} aria-hidden="true" /></span></summary>{sessions.map((session) => <article key={session.sessionId}><header><h3>{formatDate(session.startTime)}</h3><p className="insights-caption">{session.splitDayLabel || 'Freestyle Workout'} / {measurements.format(Number(session.volumeKg) || 0)} volume</p></header><HistorySetTable sets={session.sets} label={`Saved sets on ${formatDate(session.startTime)}`} /></article>)}</details></>}
      {!historyLoading && !historyError && sessions.length === 0 && <p className="insights-inline-empty">No completed sessions for this exercise.</p>}
    </>}
  </section>;
}
