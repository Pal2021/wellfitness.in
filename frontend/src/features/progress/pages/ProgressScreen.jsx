import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Award, ChevronRight, Dumbbell, Flame, RefreshCw, Trophy } from 'lucide-react';
import Skeleton from '../../../common/components/Skeleton';
import WeeklyProgressChart from '../components/WeeklyProgressChart';
import ExerciseProgress from '../components/ExerciseProgress';
import { getProgressData } from '../services/progressService';
import { buildWeeklyProgress } from '../utils/progressMetrics';
import useMeasurements from '../../../common/hooks/useMeasurements';

import '../styles/progress.css';
const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ProgressScreen() {
  const measurements = useMeasurements();
  const navigate = useNavigate();
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [chartMetric, setChartMetric] = useState('volumeKg');
  const [range, setRange] = useState('four');

  useEffect(() => {
    let cancelled = false;
    getProgressData()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError?.response?.data?.message || 'Could not load progress. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const refresh = () => {
    setLoading(true);
    setError('');
    setReloadKey((value) => value + 1);
  };

  const allWeeks = data ? buildWeeklyProgress(data.sessions) : [];
  const weeks = range === 'week' ? allWeeks.slice(-1) : allWeeks;
  const recentWorkouts = weeks.reduce((sum, week) => sum + week.workouts, 0);
  const recentVolume = weeks.reduce((sum, week) => sum + week.volumeKg, 0);

  return <main className="training-insights">
    <div className="insights-toolbar"><p className="insights-caption">Your training, over time.</p><button type="button" onClick={refresh} disabled={loading} className="insights-icon-button" aria-label="Refresh progress"><RefreshCw size={19} /></button></div>
    <div className="insights-layout"><div className="insights-column">
    {loading && <Skeleton label="Loading progress" />}
    {!loading && error && <div role="alert" className="insights-state insights-surface"><Activity size={28} aria-hidden="true" /><h2>Progress is unavailable</h2><p>{error}</p><button type="button" onClick={refresh} className="insights-secondary">Try again</button></div>}
    {!loading && !error && data && <>
        <section className="insights-activity insights-surface" aria-labelledby="weekly-title">
          <header className="insights-heading"><h2 id="weekly-title"><Activity size={19} aria-hidden="true" />Training activity</h2></header>
          <div className="insights-segmented" role="group" aria-label="Training date range">{[['week','This week'],['four','4 weeks']].map(([value,label]) => <button type="button" key={value} aria-pressed={range === value} onClick={() => setRange(value)}>{label}</button>)}</div>
          <div className="insights-live-metrics"><div><p className="insights-caption">Training volume</p><p className="insights-large-number">{numberFormatter.format(measurements.weight(recentVolume))}<small>{measurements.unit}</small></p></div><div><p className="insights-caption">Workouts</p><p className="insights-frequency">{recentWorkouts}</p></div></div>
          <div className="insights-chart-controls" role="group" aria-label="Chart metric"><button type="button" onClick={() => setChartMetric('volumeKg')} aria-pressed={chartMetric === 'volumeKg'}>Volume</button><button type="button" onClick={() => setChartMetric('workouts')} aria-pressed={chartMetric === 'workouts'}>Frequency</button></div>
          <WeeklyProgressChart weeks={weeks} metric={chartMetric} />
          <p className="insights-caption insights-chart-note">{range === 'week' ? 'Current calendar week' : 'Four calendar weeks'} / completed sessions</p>
          {recentWorkouts === 0 && <div className="insights-inline-empty"><p>No completed workouts in this range.</p><button type="button" onClick={() => navigate('/workout/log')} className="insights-text-action">Start workout<ArrowRight size={16} /></button></div>}
        </section>
        <div className="insights-stat-pair"><article className="insights-surface insights-stat"><h2><Dumbbell size={18} aria-hidden="true" />Workouts</h2><strong>{numberFormatter.format(data.dashboard.totalWorkouts || 0)}</strong><p className="insights-caption">All time</p></article><article className="insights-surface insights-stat insights-streak"><h2><Flame size={18} aria-hidden="true" />Streak</h2><strong>{data.dashboard.streak?.current || 0}<small>days</small></strong><p className="insights-caption">Current{data.dashboard.streak?.longest != null ? ` / best ${data.dashboard.streak.longest} days` : ''}</p></article></div>
        <section className="insights-surface insights-recent" aria-labelledby="recent-title"><header className="insights-heading"><h2 id="recent-title">Recent workouts</h2><Link className="insights-text-action" to="/workout/history">History<ChevronRight size={16} /></Link></header>{data.sessions.length === 0 ? <p className="insights-caption">No completed sessions in the last four weeks.</p> : data.sessions.slice(0,5).map((session) => <Link to="/workout/history" className="insights-recent-row" key={session.id}><span className="insights-workout-icon"><Dumbbell size={20} aria-hidden="true" /></span><span><strong>{session.splitDayLabel || 'Freestyle Workout'}</strong><small>{formatDate(session.startTime)} / {session.sets?.length || 0} sets</small></span><span className="insights-recent-volume">{measurements.format(Number(session.totalVolumeKg) || 0,0)}</span><ChevronRight size={16} aria-hidden="true" /></Link>)}</section>
      </>}
      </div><div className="insights-column"><ExerciseProgress />
        {!loading && !error && data && <>
        <section aria-labelledby="records-title"><header className="insights-section-heading"><h2 id="records-title">Personal records</h2><span>{data.records.length} records</span></header>{data.records.length === 0 ? <div className="insights-state insights-surface"><Trophy size={28} aria-hidden="true" /><h3>Your next best starts here.</h3><p>Log a set to begin tracking personal records.</p></div> : <div className="insights-record-grid">{data.records.map((record) => <article className="insights-record insights-surface" key={record.id}><span className="insights-award"><Award size={28} aria-hidden="true" /></span><h3>{record.exerciseName || 'Exercise'}</h3><strong>{measurements.format(Number(record.estimated1rm) || 0,0)}</strong><p className="insights-caption">Estimated 1RM</p><time className="insights-caption" dateTime={record.achievedAt}>{formatDate(record.achievedAt)}</time></article>)}</div>}</section>
      </>}</div>
    </div>
  </main>;
}
