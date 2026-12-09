import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Check,
  Clock3,
  Dumbbell,
  Plus,
  Search,
  Trophy,
  X,
} from "lucide-react";
import {
  addSet,
  endWorkout,
  getActiveSplit,
  getActiveWorkout,
  getExerciseHistory,
  getExercises,
  getWorkoutSets,
  startWorkout,
} from "../../../services/apiClient";
import WorkoutProgressBar from "../components/WorkoutProgressBar";
import { getWorkoutProgress } from "../utils/workoutProgress";
import useMeasurements from "../../../common/hooks/useMeasurements";

const REST_SECONDS = 105;
const selectionKey = (sessionId) => `workout_exercises_${sessionId}`;
const cardClass = "rounded-xl border border-line bg-elevated";
const inputClass =
  "w-full rounded-xl border border-line bg-elevated px-3 py-3 text-ink outline-none focus:border-brand";

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

function ExerciseLogCard({
  sessionId,
  exercise,
  loggedSets,
  onLog,
  onRemove,
  saving,
  suggestion,
}) {
  const measurements = useMeasurements();
  const draftKey = `workout_draft_${sessionId}_${exercise.id}${measurements.unit === 'lb' ? '_lb' : ''}`;
  const [initial] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) || "{}");
    } catch {
      return {};
    }
  });
  const [weight, setWeight] = useState(initial.weight ?? "");
  const [reps, setReps] = useState(
    initial.reps ?? String(exercise.defaultReps || 10),
  );
  const [rpe, setRpe] = useState(initial.rpe ?? "");
  const pending = useRef(false);
  useEffect(() => {
    localStorage.setItem(draftKey, JSON.stringify({ weight, reps, rpe }));
  }, [draftKey, weight, reps, rpe]);
  const [previousSets, setPreviousSets] = useState([]);
  const nextSetNumber =
    Math.max(0, ...loggedSets.map((set) => set.setNumber)) + 1;
  const previous = previousSets.find((set) => set.setNumber === nextSetNumber);

  useEffect(() => {
    let cancelled = false;
    getExerciseHistory(exercise.id)
      .then((response) => {
        if (!cancelled) setPreviousSets(response.data?.data || []);
      })
      .catch(() => {
        if (!cancelled) setPreviousSets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [exercise.id]);

  const applyPrevious = (source) => {
    setWeight(String(Number(measurements.weight(source.suggestedWeight ?? source.weightKg ?? 0).toFixed(2))));
    setReps(String(source.suggestedReps ?? source.reps ?? ""));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || pending.current) return;
    const parsedWeight = Number(weight);
    const parsedReps = Number(reps);
    const parsedRpe = rpe === "" ? null : Number(rpe);
    if (
      weight === "" ||
      !Number.isFinite(parsedWeight) ||
      parsedWeight < 0 ||
      !Number.isInteger(parsedReps) ||
      parsedReps < 1 ||
      (parsedRpe !== null &&
        (!Number.isInteger(parsedRpe) || parsedRpe < 1 || parsedRpe > 10))
    ) {
      return;
    }
    pending.current = true;
    const saved = await onLog(
      exercise.id,
      nextSetNumber,
      Number(Number(measurements.kg(parsedWeight)).toFixed(2)),
      parsedReps,
      parsedRpe,
    );
    if (saved) {
      setWeight("");
      setRpe("");
    }
    pending.current = false;
  };

  return (
    <section className={`${cardClass} overflow-hidden`}>
      <div className="flex items-start justify-between gap-3 border-b border-line p-5">
        <div>
          <h3 className="text-lg font-bold text-ink">
            <Link to={`/exercises/${exercise.id}`}>{exercise.name}</Link>
          </h3>
          <p className="mt-1 text-xs text-muted">
            {exercise.muscleGroup || exercise.equipment || "Exercise"}
            {exercise.defaultSets
              ? ` · ${exercise.defaultSets} planned sets`
              : ""}
          </p>
        </div>
        {loggedSets.length === 0 && !exercise.defaultSets && (
          <button
            type="button"
            onClick={() => onRemove(exercise.id)}
            aria-label={`Remove ${exercise.name}`}
            className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-ink"
          >
            <X size={17} />
          </button>
        )}
      </div>

      {loggedSets.length > 0 && (
        <div className="px-5 pt-4">
          <div className="grid grid-cols-[2rem_1fr_1fr_1fr_2.5rem] gap-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>Set</span>
            <span>Previous</span>
            <span>{measurements.unit}</span>
            <span>Reps</span>
            <span>Done</span>
          </div>
          {loggedSets.map((set) => (
            <div
              key={set.id}
              className="grid grid-cols-[2rem_1fr_1fr_1fr_2.5rem] items-center gap-2 border-t border-line py-3 text-sm"
            >
              <span className="font-semibold text-brand">{set.setNumber}</span>
              <span className="text-xs text-muted">
                {previousSets.find((item) => item.setNumber === set.setNumber)
                  ? `${Number(measurements.weight(previousSets.find((item) => item.setNumber === set.setNumber).weightKg).toFixed(2))} × ${previousSets.find((item) => item.setNumber === set.setNumber).reps}`
                  : "—"}
              </span>
              <span>{Number(measurements.weight(set.weightKg).toFixed(2))}</span>
              <span>{set.reps}</span>
              <span
                className="flex items-center gap-1 text-positive"
                aria-label={
                  set.isPr ? "Personal record, saved" : "Completed and saved"
                }
                title={set.isPr ? "Personal record" : "Completed"}
              >
                {set.isPr ? <Trophy size={17} /> : <Check size={17} />}
              </span>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-5 pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">
            Set {nextSetNumber}
          </span>
          <div className="flex flex-wrap justify-end gap-2">
            {previous && (
              <button
                type="button"
                onClick={() => applyPrevious(previous)}
                className="rounded-lg bg-elevated px-2 py-1 text-xs text-muted hover:bg-elevated"
              >
                Previous: {measurements.format(previous.weightKg)} × {previous.reps}
              </button>
            )}
            {suggestion && (
              <button
                type="button"
                onClick={() => applyPrevious(suggestion)}
                className="rounded-lg bg-brand/15 px-2 py-1 text-xs text-brand hover:bg-brand/25"
              >
                Suggested: {measurements.format(suggestion.suggestedWeight)} ×{" "}
                {suggestion.suggestedReps}
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_1fr_44px] items-end gap-2">
          <label className="text-xs font-semibold text-muted">
            Weight ({measurements.unit})
            <input
              className={`${inputClass} mt-2`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              required
            />
          </label>
          <label className="text-xs font-semibold text-muted">
            Reps
            <input
              className={`${inputClass} mt-2`}
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={reps}
              onChange={(event) => setReps(event.target.value)}
              required
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            aria-label={saving ? "Saving set" : `Complete set ${nextSetNumber}`}
            className="mb-0 flex h-12 w-11 items-center justify-center rounded-xl bg-brand text-onbrand disabled:opacity-50"
          >
            {saving ? <span className="button-spinner" /> : <Check size={22} />}
          </button>
          <label className="col-span-3 text-xs font-semibold text-muted">
            RPE (optional)
            <input
              className={`${inputClass} mt-2 max-w-28`}
              type="number"
              inputMode="numeric"
              min="1"
              max="10"
              step="1"
              placeholder="—"
              value={rpe}
              onChange={(event) => setRpe(event.target.value)}
            />
          </label>
        </div>
      </form>
    </section>
  );
}

export default function WorkoutLogScreen() {
  const measurements = useMeasurements();
  const navigate = useNavigate();
  const { search } = useLocation();
  const requestedDayId = new URLSearchParams(search).get("splitDayId");
  const requestedExerciseId = new URLSearchParams(search).get("exerciseId");
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [session, setSession] = useState(null);
  const [split, setSplit] = useState(null);
  const [library, setLibrary] = useState([]);
  const [loggedSets, setLoggedSets] = useState([]);
  const [selectedDayId, setSelectedDayId] = useState(requestedDayId || "");
  const [selectedExerciseIds, setSelectedExerciseIds] = useState(
    requestedExerciseId ? [requestedExerciseId] : [],
  );
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingExerciseId, setSavingExerciseId] = useState(null);
  const [suggestions, setSuggestions] = useState({});
  const [prMessage, setPrMessage] = useState("");
  const [restUntil, setRestUntil] = useState(null);
  const [now, setNow] = useState(Date.now());
  const mutationPending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [activeResult, exercisesResult, splitResult] =
          await Promise.allSettled([
            getActiveWorkout(),
            getExercises(),
            getActiveSplit(),
          ]);
        if (activeResult.status === "rejected") throw activeResult.reason;
        if (exercisesResult.status === "rejected") throw exercisesResult.reason;
        const active = activeResult.value.data?.data || null;
        const exercises = exercisesResult.value.data?.data || [];
        const activeSplit =
          splitResult.status === "fulfilled"
            ? splitResult.value.data?.data
            : null;
        const sets = active
          ? (await getWorkoutSets(active.id)).data?.data || []
          : [];
        if (cancelled) return;
        setSession(active);
        if (active)
          setRestUntil(
            Number(localStorage.getItem(`workout_rest_${active.id}`)) || null,
          );
        setLibrary(exercises);
        setSplit(activeSplit);
        setLoggedSets(sets);
        if (active) {
          setSelectedDayId(active.splitDayId || "");
          try {
            const saved = JSON.parse(
              localStorage.getItem(selectionKey(active.id)) || "[]",
            );
            if (Array.isArray(saved))
              setSelectedExerciseIds([
                ...new Set([
                  ...saved,
                  ...(requestedExerciseId ? [requestedExerciseId] : []),
                ]),
              ]);
          } catch {
            setSelectedExerciseIds(
              requestedExerciseId ? [requestedExerciseId] : [],
            );
          }
        } else if (!requestedDayId && activeSplit?.days) {
          const today = new Date()
            .toLocaleDateString("en-US", { weekday: "short" })
            .toUpperCase();
          const todayDay = activeSplit.days.find(
            (day) => day.dayOfWeek === today && !day.isRestDay,
          );
          if (todayDay) setSelectedDayId(todayDay.id);
        }
      } catch (loadError) {
        if (!cancelled)
          setError(getErrorMessage(loadError, "Could not load workout data."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, requestedDayId, requestedExerciseId]);

  useEffect(() => {
    if (!session) return;
    localStorage.setItem(
      selectionKey(session.id),
      JSON.stringify(selectedExerciseIds),
    );
  }, [session, selectedExerciseIds]);

  useEffect(() => {
    if (!session && !restUntil) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session, restUntil]);

  const selectedDay =
    split?.days?.find((day) => String(day.id) === String(selectedDayId)) ||
    null;
  const planned = useMemo(() => selectedDay?.exercises || [], [selectedDay]);
  const trackedExercises = useMemo(() => {
    const byId = new Map();
    for (const item of planned) {
      const id = item.exerciseId || item.exercise?.id;
      if (id)
        byId.set(id, {
          ...item.exercise,
          id,
          name: item.exerciseName || item.exercise?.name || "Exercise",
          defaultSets: item.defaultSets,
          defaultReps: item.defaultReps,
        });
    }
    for (const id of selectedExerciseIds) {
      const exercise = library.find((item) => item.id === id);
      if (exercise && !byId.has(id)) byId.set(id, exercise);
    }
    for (const set of loggedSets) {
      if (!byId.has(set.exerciseId))
        byId.set(
          set.exerciseId,
          library.find((item) => item.id === set.exerciseId) || {
            id: set.exerciseId,
            name: set.exerciseName,
          },
        );
    }
    return [...byId.values()];
  }, [planned, selectedExerciseIds, library, loggedSets]);

  const matchingExercises = library
    .filter(
      (exercise) =>
        !trackedExercises.some((item) => item.id === exercise.id) &&
        exercise.name?.toLowerCase().includes(exerciseSearch.toLowerCase()),
    )
    .slice(0, 12);
  const totalVolume = loggedSets.reduce(
    (sum, set) => sum + Number(set.weightKg) * Number(set.reps),
    0,
  );
  const workoutProgress = getWorkoutProgress(trackedExercises, loggedSets);
  const elapsedMinutes = session
    ? Math.max(
        0,
        Math.floor((now - new Date(session.startTime).getTime()) / 60000),
      )
    : 0;
  const restRemaining = restUntil
    ? Math.max(0, Math.ceil((restUntil - now) / 1000))
    : 0;

  const handleStart = async () => {
    if (mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await startWorkout(selectedDayId || undefined);
      const started = response.data?.data;
      if (!started?.id)
        throw new Error("The workout did not start. Please try again.");
      setSession(started);
      setLoggedSets([]);
      setSelectedExerciseIds((current) => [
        ...new Set([
          ...current,
          ...planned.map((item) => item.exerciseId).filter(Boolean),
        ]),
      ]);
    } catch (startError) {
      // A session created in another tab can be recovered without losing it.
      try {
        const active = (await getActiveWorkout()).data?.data;
        if (active) {
          setSession(active);
          setLoggedSets((await getWorkoutSets(active.id)).data?.data || []);
          setSelectedDayId(active.splitDayId || "");
        } else {
          setError(getErrorMessage(startError, "Could not start workout."));
        }
      } catch {
        setError(getErrorMessage(startError, "Could not start workout."));
      }
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  };

  const handleLog = async (exerciseId, setNumber, weightKg, reps, rpe) => {
    if (!session || mutationPending.current) return false;
    mutationPending.current = true;
    setSavingExerciseId(exerciseId);
    setError("");
    try {
      const response = await addSet(session.id, {
        exerciseId,
        setNumber,
        weightKg,
        reps,
        rpe,
      });
      const result = response.data?.data;
      if (!result?.setId)
        throw new Error("Set was not saved. Please try again.");
      setLoggedSets((current) => [
        ...current,
        { id: result.setId, ...result, weightKg, reps },
      ]);
      setSuggestions((current) => ({
        ...current,
        [exerciseId]: result.overloadSuggestion,
      }));
      setPrMessage(
        result.isPr
          ? `New personal record: ${result.exerciseName} · ${measurements.format(weightKg)} × ${reps}`
          : "",
      );
      setNow(Date.now());
      const deadline = Date.now() + REST_SECONDS * 1000;
      setRestUntil(deadline);
      localStorage.setItem(`workout_rest_${session.id}`, String(deadline));
      return true;
    } catch (saveError) {
      try {
        const savedSets = (await getWorkoutSets(session.id)).data?.data || [];
        const saved = savedSets.find(
          (set) => set.exerciseId === exerciseId && set.setNumber === setNumber,
        );
        if (saved) {
          setLoggedSets(savedSets);
          return true;
        }
      } catch {
        /* Keep the draft; do not automatically retry a write. */
      }
      setError(getErrorMessage(saveError, "Could not save set."));
      return false;
    } finally {
      mutationPending.current = false;
      setSavingExerciseId(null);
    }
  };

  const handleFinish = async () => {
    if (
      !session ||
      mutationPending.current ||
      !window.confirm(
        "Finish this workout? You can view it in History afterward.",
      )
    )
      return;
    mutationPending.current = true;
    setBusy(true);
    setError("");
    try {
      await endWorkout(session.id);
      localStorage.removeItem(selectionKey(session.id));
      localStorage.removeItem(`workout_rest_${session.id}`);
      for (const exercise of trackedExercises)
        localStorage.removeItem(`workout_draft_${session.id}_${exercise.id}`);
      navigate("/workout/history", { replace: true });
    } catch (finishError) {
      setError(getErrorMessage(finishError, "Could not finish workout."));
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas pb-32 text-ink md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 md:px-8 md:py-8">
        <header className="workout-session-header mb-5">
          <button
            onClick={() => navigate("/workout")}
            className="mb-2 flex min-h-11 w-fit items-center gap-2 text-sm text-muted hover:text-ink"
          >
            <ArrowLeft size={17} aria-hidden="true" /> Workout tracker
          </button>
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 flex-1 break-words text-2xl font-semibold tracking-tight md:text-3xl">
              {session
                ? session.splitDayLabel || "Freestyle Workout"
                : "Start Workout"}
            </h1>
            {session && (
              <button
                onClick={handleFinish}
                disabled={busy || savingExerciseId !== null}
                className="app-button app-button--primary app-button--sm shrink-0"
              >
                {busy ? "Finishing…" : "Finish workout"}
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-muted">
            {session
              ? "Log your sets, then finish when you are done."
              : "Choose a training day or start a freestyle session."}
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-negative/30 bg-negative/10 p-4 text-sm text-negative"
          >
            {error}
          </div>
        )}
        {loading ? (
          <div className="py-24 text-center text-muted">Loading workout…</div>
        ) : !session && library.length === 0 ? (
          <button
            onClick={() => setReloadKey((value) => value + 1)}
            className="rounded-xl bg-brand px-5 py-3 font-bold text-onbrand"
          >
            Try again
          </button>
        ) : (
          <>
            {!session && (
              <section className={`${cardClass} mb-6 p-5 md:p-6`}>
                <label
                  className="block text-sm font-bold"
                  htmlFor="training-day"
                >
                  Training day
                </label>
                <select
                  id="training-day"
                  value={selectedDayId}
                  onChange={(event) => setSelectedDayId(event.target.value)}
                  className={`${inputClass} mt-3 max-w-md`}
                >
                  <option value="">Freestyle workout</option>
                  {split?.days
                    ?.filter((day) => !day.isRestDay)
                    .map((day) => (
                      <option key={day.id} value={day.id}>
                        {day.label} · {day.dayOfWeek}
                      </option>
                    ))}
                </select>
                <p className="mt-3 text-sm text-muted">
                  {selectedDay
                    ? `${planned.length} scheduled exercises will be ready to log.`
                    : "Add any exercise after starting."}
                </p>
                <button
                  onClick={handleStart}
                  disabled={busy}
                  className="mt-6 rounded-xl bg-brand px-7 py-3 font-bold text-onbrand hover:bg-brand-hover disabled:opacity-50"
                >
                  {busy ? "Starting…" : "Start session"}
                </button>
              </section>
            )}

            {session && (
              <>
                <div className="mb-6 grid grid-cols-3 gap-3">
                  <div className={`${cardClass} p-4`}>
                    <Clock3 className="mb-2 text-brand" size={20} />
                    <strong className="block text-xl">
                      {elapsedMinutes} min
                    </strong>
                    <span className="text-xs text-muted">Elapsed</span>
                  </div>
                  <div className={`${cardClass} p-4`}>
                    <Activity className="mb-2 text-brand" size={20} />
                    <strong className="block text-xl">
                      {loggedSets.length}
                    </strong>
                    <span className="text-xs text-muted">Sets logged</span>
                  </div>
                  <div className={`${cardClass} p-4`}>
                    <Dumbbell className="mb-2 text-brand" size={20} />
                    <strong className="block text-xl">
                      {measurements.format(totalVolume, 0)}
                    </strong>
                    <span className="text-xs text-muted">Volume</span>
                  </div>
                </div>

                <WorkoutProgressBar {...workoutProgress} />

                {restRemaining > 0 && (
                  <div
                    className={`${cardClass} mb-6 flex items-center justify-between gap-3 p-4`}
                  >
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-muted">
                        Rest timer
                      </span>
                      <strong className="block text-2xl text-brand">
                        {Math.floor(restRemaining / 60)}:
                        {String(restRemaining % 60).padStart(2, "0")}
                      </strong>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          setRestUntil((value) => {
                            const deadline = value + 30000;
                            localStorage.setItem(
                              `workout_rest_${session.id}`,
                              String(deadline),
                            );
                            return deadline;
                          })
                        }
                        className="rounded-lg bg-elevated px-3 py-2 text-sm"
                      >
                        +30s
                      </button>
                      <button
                        onClick={() => {
                          setRestUntil(null);
                          localStorage.removeItem(`workout_rest_${session.id}`);
                        }}
                        className="rounded-lg bg-elevated px-3 py-2 text-sm"
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                )}
                {prMessage && (
                  <div
                    role="status"
                    className="mb-6 flex items-center gap-3 rounded-xl border border-positive/30 bg-positive/10 p-4 text-sm text-positive"
                  >
                    <Trophy size={20} />
                    {prMessage}
                    <button
                      onClick={() => setPrMessage("")}
                      aria-label="Dismiss record message"
                      className="ml-auto"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-xl font-bold">Exercises</h2>
                  <button
                    onClick={() => setShowPicker((value) => !value)}
                    className="flex items-center gap-2 rounded-xl border border-brand/30 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand/10"
                  >
                    <Plus size={16} /> Add exercise
                  </button>
                </div>

                {showPicker && (
                  <div className={`${cardClass} mb-5 p-4`}>
                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3 top-3.5 text-muted"
                      />
                      <input
                        value={exerciseSearch}
                        onChange={(event) =>
                          setExerciseSearch(event.target.value)
                        }
                        placeholder="Search exercises"
                        aria-label="Search exercises"
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                    <div className="mt-3 max-h-64 overflow-y-auto">
                      {matchingExercises.map((exercise) => (
                        <button
                          key={exercise.id}
                          onClick={() => {
                            setSelectedExerciseIds((current) => [
                              ...new Set([...current, exercise.id]),
                            ]);
                            setShowPicker(false);
                            setExerciseSearch("");
                          }}
                          className="flex w-full items-center justify-between border-b border-line px-2 py-3 text-left text-sm hover:bg-elevated"
                        >
                          <span>{exercise.name}</span>
                          <Plus size={16} className="text-brand" />
                        </button>
                      ))}
                      {matchingExercises.length === 0 && (
                        <p className="p-3 text-sm text-muted">
                          No matching exercises.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {trackedExercises.length === 0 ? (
                  <div
                    className={`${cardClass} mb-6 p-10 text-center text-muted`}
                  >
                    Add an exercise to log your first set.
                  </div>
                ) : (
                  <div className="grid gap-5 lg:grid-cols-2">
                    {trackedExercises.map((exercise) => (
                      <ExerciseLogCard
                        sessionId={session.id}
                        key={`${session.id}-${exercise.id}`}
                        exercise={exercise}
                        loggedSets={loggedSets.filter(
                          (set) => set.exerciseId === exercise.id,
                        )}
                        onLog={handleLog}
                        onRemove={(id) =>
                          setSelectedExerciseIds((current) =>
                            current.filter((item) => item !== id),
                          )
                        }
                        saving={busy || savingExerciseId !== null}
                        suggestion={suggestions[exercise.id]}
                      />
                    ))}
                  </div>
                )}

                <p className="mt-6 text-sm text-muted">
                  Saved sets are stored in your account. Unsubmitted inputs are
                  kept on this device.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
