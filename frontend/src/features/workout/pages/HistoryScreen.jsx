import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Check } from "lucide-react";
import { getWorkoutHistory, getWorkoutSets } from "../../../services/apiClient";
import Skeleton from "../../../common/components/Skeleton";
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
  const duration =
    session.endTime && session.startTime
      ? Math.max(
          0,
          Math.round(
            (new Date(session.endTime) - new Date(session.startTime)) / 60000,
          ),
        )
      : null;
  return (
    <article className="border-b border-line py-4">
      <button
        onClick={toggle}
        aria-expanded={open}
        aria-controls={`session-${session.id}`}
        className="flex min-h-16 w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <strong className="text-base font-semibold">
            {session.splitDayLabel || "Freestyle workout"}
          </strong>
          <span className="mt-1 block text-xs text-muted">
            {new Date(session.startTime).toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {session.status === "COMPLETED" && (
            <Check size={16} className="text-positive" />
          )}
          <span>
            {session.status === "COMPLETED" ? "Completed" : session.status}
          </span>
          <ChevronDown size={18} />
        </span>
      </button>
      <div className="mt-3 flex flex-wrap gap-5 text-sm text-muted">
        <span className="numeric">
          {duration == null ? "Duration unavailable" : `${duration} min`}
        </span>
        <span className="numeric">
          {session.totalVolumeKg == null
            ? "Volume unavailable"
            : `${measurements.format(session.totalVolumeKg)} volume`}
        </span>
      </div>
      {open && (
        <div
          id={`session-${session.id}`}
          className="mt-4 rounded-xl bg-panel p-4"
        >
          {loading && (
            <p role="status" className="text-sm text-muted">
              Loading saved sets…
            </p>
          )}
          {error && (
            <p role="alert">
              {error}
              <button onClick={load} className="app-button app-button--ghost">
                Try again
              </button>
            </p>
          )}
          {sets?.length === 0 && (
            <p className="text-sm text-muted">
              No sets were logged in this session.
            </p>
          )}
          {sets?.map((set) => (
            <div
              key={set.id}
              className="flex justify-between gap-3 border-b border-line py-3 text-sm"
            >
              <span>
                {set.exerciseName || "Exercise"} · Set {set.setNumber}
              </span>
              <span className="numeric shrink-0">
                {measurements.format(set.weightKg)} × {set.reps}
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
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
  return (
    <main className="mx-auto max-w-5xl p-4 md:p-8 text-ink">
      <header className="mb-6">
        <h1>Workout history</h1>
        <p className="mt-2 text-sm text-muted">
          Every completed session. Every saved set.
        </p>
      </header>
      {error && (
        <div role="alert">
          {error}
          <button
            className="app-button app-button--ghost"
            onClick={() => {
              setError("");
              setLoading(true);
              setRevision((value) => value + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {loading && <Skeleton label="Loading workout history" />}
      {!loading && !error && history.length === 0 && (
        <section className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">
            Your workout history will appear here after your first completed
            session.
          </p>
          <Link to="/workout" className="app-button app-button--primary mt-4">
            Start workout
          </Link>
        </section>
      )}
      {history.map((session) => (
        <Session key={session.id} session={session} />
      ))}
      {hasNext && !error && (
        <button
          className="app-button app-button--outline mt-6"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setPage((value) => value + 1);
          }}
        >
          Load older workouts
        </button>
      )}
    </main>
  );
}
