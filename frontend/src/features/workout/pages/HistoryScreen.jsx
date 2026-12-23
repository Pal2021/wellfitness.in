import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Check, Dumbbell } from "lucide-react";
import { getWorkoutHistory, getWorkoutSets } from "../../../services/apiClient";
import Skeleton from "../../../common/components/Skeleton";
import HistorySetTable from "../components/HistorySetTable";
import { groupHistoryByMonth, groupSessionSets, historyDuration } from "../utils/historyPresentation";
import "../../progress/styles/progress.css";
import useMeasurements from "../../../common/hooks/useMeasurements";

function Session({ session }) {
  const measurements = useMeasurements();
  const [open, setOpen] = useState(false);
  const [sets, setSets] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = async () => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      setSets((await getWorkoutSets(session.id)).data?.data || []);
    } catch {
      setError("Could not load session details.");
    } finally {
      setLoading(false);
    }
  };
  const toggle = () => {
    setOpen(!open);
    if (!open && !sets) load();
  };
  const duration = historyDuration(session);
  const timestamp = session.startTime ? new Date(session.startTime) : null;
  const displayDate = timestamp && !Number.isNaN(timestamp.getTime()) ? timestamp.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'}) : 'Date unavailable';
  return <article className={`insights-history-session insights-surface${open ? ' is-open' : ''}`}>
    <button type="button" onClick={toggle} aria-expanded={open} aria-controls={`session-${session.id}`} className="insights-session-toggle" aria-label={`View ${session.splitDayLabel || 'Freestyle workout'} on ${displayDate}`}>
      <span className="insights-workout-icon"><Dumbbell size={24} aria-hidden="true" /></span><span className="insights-session-title"><strong>{session.splitDayLabel || 'Freestyle workout'}</strong><span>{session.totalVolumeKg == null ? 'Volume unavailable' : measurements.format(session.totalVolumeKg)}<small>{session.totalVolumeKg == null ? '' : ' volume'}</small></span><time dateTime={session.startTime}>{displayDate}</time></span><ChevronDown size={20} aria-hidden="true" />
    </button>
    <div className="insights-session-meta"><span>{session.status === 'COMPLETED' && <Check size={14} aria-hidden="true" />}{session.status === 'COMPLETED' ? 'Completed' : session.status}</span><span>{duration == null ? 'Duration unavailable' : `${duration} min`}</span></div>
    {open && <div id={`session-${session.id}`} className="insights-session-detail">
      <h3>Workout details</h3><dl className="insights-session-metrics"><div><dt>Workout time</dt><dd>{duration == null ? 'Unavailable' : <>{duration}<small> min</small></>}</dd></div><div><dt>Training volume</dt><dd>{session.totalVolumeKg == null ? 'Unavailable' : <>{measurements.weight(session.totalVolumeKg).toLocaleString(undefined,{maximumFractionDigits:1})}<small> {measurements.unit}</small></>}</dd></div></dl>
      {loading && <p role="status" className="insights-caption insights-loading">Loading saved sets...</p>}
      {error && <div role="alert" className="insights-error">{error}<button type="button" onClick={load} className="insights-text-action">Try again</button></div>}
      {sets?.length === 0 && <p className="insights-caption">No sets were logged in this session.</p>}
      {sets && groupSessionSets(sets).map((exercise) => <section key={exercise.key} className="insights-session-exercise"><h4>{exercise.name}</h4><HistorySetTable sets={exercise.sets} label={`${exercise.name} saved sets`} /></section>)}
    </div>}
  </article>;
}

export default function HistoryScreen() {
  const [history, setHistory] = useState([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    getWorkoutHistory(page, 20)
      .then((response) => {
        if (cancelled) return;
        setHistory((current) =>
          page === 0
            ? response.data?.data || []
            : [...current, ...(response.data?.data || [])].filter(
                (item, index, all) =>
                  all.findIndex((other) => other.id === item.id) === index,
              ),
        );
        setHasNext(Boolean(response.data?.pagination?.hasNext));
      })
      .catch(() => {
        if (!cancelled)
          setError("Could not load workout history. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, revision]);
  return <main className="training-insights insights-history">
    <p className="insights-caption insights-history-intro">Your training archive. Open a workout to see every saved set.</p>
    {error && <div role="alert" className="insights-error">{error}<button type="button" className="insights-text-action" onClick={() => { setError(''); setLoading(true); setRevision((value) => value+1); }}>Try again</button></div>}
    {loading && <Skeleton label="Loading workout history" />}
    {!loading && !error && history.length === 0 && <section className="insights-state insights-surface"><Dumbbell size={30} aria-hidden="true" /><h2>Your story starts with one workout.</h2><p>Completed sessions and saved sets will appear here.</p><Link to="/workout" className="app-button app-button--primary">Start workout</Link></section>}
    {groupHistoryByMonth(history).map((group) => <section className="insights-history-month" key={group.key} aria-label={group.label}><header className="insights-section-heading"><h2>{group.label}</h2><span>{group.sessions.length} loaded {group.sessions.length === 1 ? 'session' : 'sessions'}</span></header><div className="insights-history-list">{group.sessions.map((session) => <Session key={session.id} session={session} />)}</div></section>)}
    {hasNext && !error && <button type="button" className="insights-secondary insights-load-older" disabled={loading} onClick={() => { setLoading(true); setPage((value) => value+1); }}>Load older workouts</button>}
  </main>;
}
