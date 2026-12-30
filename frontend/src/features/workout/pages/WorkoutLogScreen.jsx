import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Dumbbell, List, Plus, Search, Trophy, X } from 'lucide-react';
import { addSet, endWorkout, getActiveSplit, getActiveWorkout, getExercises, getWorkout, getWorkoutSets, startWorkout } from '../../../services/apiClient';
import WorkoutProgressBar from '../components/WorkoutProgressBar';
import SessionSetEditor from '../components/SessionSetEditor';
import SessionRestTimer from '../components/SessionRestTimer';
import SessionExerciseHero from '../components/SessionExerciseHero';
import SessionDialog from '../components/SessionDialog';
import WorkoutSummary from '../components/WorkoutSummary';
import ExercisePhoto from '../../exercise/components/ExercisePhoto';
import { readable } from '../../exercise/utils/exerciseCategories';
import { getWorkoutProgress } from '../utils/workoutProgress';
import { adjustRestDeadline, advanceElapsedClock, canFinishSession, createElapsedClock, formatClock, matchesSavedSet, readStored, remainingSeconds, removeStored, store, trainingVolume } from '../utils/sessionMetrics';
import useMeasurements from '../../../common/hooks/useMeasurements';
import '../styles/session.css';

const REST_SECONDS = 105;
const selectionKey = (sessionId) => `workout_exercises_${sessionId}`;
function getErrorMessage(error, fallback) { return error?.response?.data?.message || error?.message || fallback; }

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
  const [elapsedClock, setElapsedClock] = useState(null);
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
  const [currentExerciseId, setCurrentExerciseId] = useState('');
  const [showExerciseList, setShowExerciseList] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [completedSummary, setCompletedSummary] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [restDuration, setRestDuration] = useState(() => {
    const saved = Number(readStored('workout_rest_duration', REST_SECONDS));
    return [60, 90, 105, 120, 180].includes(saved) ? saved : REST_SECONDS;
  });
  const [restSpan, setRestSpan] = useState(REST_SECONDS);
  const [restFinished, setRestFinished] = useState(false);
  const onDraftChange = useCallback((id, dirty) => setDrafts((current) => current[id] === dirty ? current : { ...current, [id]: dirty }), []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [activeResult, exercisesResult, splitResult] =
          await Promise.allSettled([
            getActiveWorkout().then(response => ({ response, receivedAt: Date.now() })),
            getExercises(),
            getActiveSplit(),
          ]);
        if (activeResult.status === "rejected") throw activeResult.reason;
        if (exercisesResult.status === "rejected") throw exercisesResult.reason;
        const active = activeResult.value.response.data?.data || null;
        const receivedAt = activeResult.value.receivedAt;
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
        setNow(Date.now());
        setElapsedClock(createElapsedClock(active, receivedAt));
        if (active) {
          setCurrentExerciseId(readStored(`workout_current_${active.id}`, ''));
          setRestSpan(Number(readStored(`workout_rest_span_${active.id}`, REST_SECONDS)) || REST_SECONDS);
        }
        if (active)
          setRestUntil(
            Number(readStored(`workout_rest_${active.id}`)) || null,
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
    store(selectionKey(session.id), selectedExerciseIds);
  }, [session, selectedExerciseIds]);

  useEffect(() => {
    if (!session && !restUntil) return;
    const tick = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (restUntil && restUntil <= timestamp) {
        setRestUntil(null); setRestFinished(true);
        if (session) removeStored(`workout_rest_${session.id}`);
      }
    };
    const interval = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('pageshow', tick);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', tick); window.removeEventListener('focus', tick); window.removeEventListener('pageshow', tick); };
  }, [session, restUntil]);

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let pending = false;
    const resume = async () => {
      if (document.visibilityState === 'hidden' || pending) return;
      setNow(Date.now());
      pending = true;
      try {
        const saved = (await getWorkout(sessionId)).data?.data;
        if (cancelled || saved?.id !== sessionId) return;
        const receivedAt = Date.now();
        setElapsedClock(createElapsedClock(saved, receivedAt));
        setNow(receivedAt);
      } catch { /* Offline: keep advancing the existing wall-clock anchor. */ }
      finally { pending = false; }
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [sessionId]);

  useEffect(() => {
    if (completedSummary) document.getElementById('workout-complete-title')?.focus();
  }, [completedSummary]);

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
          ...library.find((exercise) => exercise.id === id),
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
  const totalVolume = trainingVolume(loggedSets);
  const workoutProgress = getWorkoutProgress(trackedExercises, loggedSets);
  const elapsed = session ? advanceElapsedClock(elapsedClock, now) : 0;
  const restRemaining = remainingSeconds(restUntil, now);
  const currentIndex = Math.max(0, trackedExercises.findIndex((exercise) => exercise.id === currentExerciseId));
  const currentExercise = trackedExercises[currentIndex];
  const selectExercise = (id) => {
    setCurrentExerciseId(id);
    if (session) store(`workout_current_${session.id}`, id);
  };
  const startRest = () => {
    const timestamp = Date.now();
    const deadline = timestamp + restDuration * 1000;
    setNow(timestamp); setRestUntil(deadline); setRestSpan(restDuration); setRestFinished(false);
    store(`workout_rest_${session.id}`, deadline);
    store(`workout_rest_span_${session.id}`, restDuration);
  };
  const skipRest = () => {
    setRestUntil(null); setRestFinished(false);
    removeStored(`workout_rest_${session.id}`);
  };
  const adjustRest = (seconds) => {
    if (!restUntil || remainingSeconds(restUntil) <= 0) return;
    const timestamp = Date.now();
    const deadline = adjustRestDeadline(restUntil, seconds, timestamp);
    const span = Math.max(restSpan, remainingSeconds(deadline, timestamp));
    setNow(timestamp); setRestUntil(deadline); setRestSpan(span);
    store(`workout_rest_${session.id}`, deadline); store(`workout_rest_span_${session.id}`, span);
  };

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
      const startedAt = Date.now();
      setElapsedClock(createElapsedClock(started, startedAt));
      setNow(startedAt);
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
          const startedAt = Date.now();
          setElapsedClock(createElapsedClock(active, startedAt));
          setNow(startedAt);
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
      startRest();
      return true;
    } catch (saveError) {
      try {
        const savedSets = (await getWorkoutSets(session.id)).data?.data || [];
        const saved = savedSets.find(
          (set) => set.exerciseId === exerciseId && set.setNumber === setNumber,
        );
        if (saved && matchesSavedSet(saved, { exerciseId, setNumber, weightKg, reps, rpe })) {
          setLoggedSets(savedSets);
          setPrMessage(saved.isPr ? `New personal record: ${saved.exerciseName} / ${measurements.format(saved.weightKg)} x ${saved.reps}` : '');
          startRest();
          return true;
        }
        if (saved) {
          setLoggedSets(savedSets);
          setError('This set was saved with different values in another tab. Your draft is kept; review the saved set before retrying.');
          return false;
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

  const completeSession = (finished) => {
    setCompletedSummary({ session: finished, sets: finished.sets || loggedSets, exercises: trackedExercises });
    removeStored(selectionKey(session.id));
    removeStored(`workout_rest_${session.id}`);
    removeStored(`workout_rest_span_${session.id}`);
    removeStored(`workout_current_${session.id}`);
    for (const exercise of trackedExercises) {
      removeStored(`workout_draft_${session.id}_${exercise.id}`);
      removeStored(`workout_draft_${session.id}_${exercise.id}_lb`);
    }
    setSession(null); setRestUntil(null); setFinishOpen(false);
  };
  const handleFinish = async () => {
    if (!canFinishSession(session, mutationPending.current)) return;
    mutationPending.current = true; setBusy(true); setError('');
    try {
      const finished = (await endWorkout(session.id)).data?.data;
      if (finished?.id !== session.id || finished.status !== 'COMPLETED') throw new Error('Completion was not confirmed. Your session is still available.');
      completeSession(finished);
    } catch (finishError) {
      // Recover an acknowledged server completion after a lost response; never repeat a write automatically.
      try {
        const finished = (await getWorkout(session.id)).data?.data;
        if (finished?.id === session.id && finished.status === 'COMPLETED') completeSession(finished);
        else setError(getErrorMessage(finishError, 'Could not finish workout. Try again.'));
      } catch { setError(getErrorMessage(finishError, 'Could not finish workout. Try again.')); }
    } finally { mutationPending.current = false; setBusy(false); }
  };

  if (completedSummary) return <WorkoutSummary {...completedSummary} measurements={measurements} onDone={() => navigate('/workout/history', { replace: true })} />;
  return <main className="workout-session">
    <header className="session-header"><button type="button" className="session-icon-button" aria-label={session ? 'Minimize workout, keep session active' : 'Back to Workout'} onClick={() => navigate('/workout')}><ChevronDown size={23} /></button><h1>{session ? session.splitDayLabel || 'Freestyle Workout' : 'Start Workout'}</h1>{session ? <button type="button" className="session-finish" disabled={busy || savingExerciseId !== null} onClick={() => { setError(''); setFinishOpen(true); }}>{busy ? 'Saving...' : 'Finish'}</button> : <span />}</header>
    {error && <div role="alert" className="session-error">{error}{!session && <button type="button" className="session-add-exercise" onClick={() => setReloadKey((value) => value + 1)}>Try again</button>}</div>}
    {loading && !session && <p role="status" className="session-note">Loading workout...</p>}
    {!loading && !session && library.length > 0 && <section className="session-setup"><Dumbbell size={32} aria-hidden="true" /><h2>Make this session yours.</h2><p>Choose your training day or start freestyle.</p><label htmlFor="training-day">Training day<select id="training-day" value={selectedDayId} onChange={(event) => setSelectedDayId(event.target.value)}><option value="">Freestyle workout</option>{split?.days?.filter((day) => !day.isRestDay).map((day) => <option key={day.id} value={day.id}>{day.label?.trim() || day.dayOfWeek}</option>)}</select></label><p>{selectedDay ? `${planned.length} scheduled exercises` : 'Add exercises after starting'}</p><button type="button" onClick={() => setStartOpen(true)} disabled={busy} className="app-button app-button--primary">{busy ? 'Starting...' : 'Start session'}</button></section>}
    {session && <>
      <section className="session-metrics" aria-label="Live workout metrics"><div><p className="session-kicker">Elapsed time</p><strong className={`session-elapsed${elapsed >= 3600 ? " session-elapsed--hours" : ""}`} role="timer" aria-live="off">{formatClock(elapsed)}</strong></div><dl><div><dt>Sets completed</dt><dd>{loggedSets.filter((set) => set.completed !== false).length}</dd></div><div><dt>Training volume</dt><dd>{measurements.weight(totalVolume).toLocaleString(undefined, { maximumFractionDigits: 0 })}<small> {measurements.unit}</small></dd></div></dl></section>
      {prMessage && <div role="status" className="session-record"><Trophy size={21} aria-hidden="true" /><span>{prMessage}</span><button type="button" className="session-icon-button" aria-label="Dismiss record message" onClick={() => setPrMessage('')}><X size={18} /></button></div>}
      {currentExercise ? <div className="session-workspace"><div className="session-training"><SessionExerciseHero key={currentExercise.id} exercise={currentExercise} index={currentIndex} total={trackedExercises.length} /><nav className="session-exercise-nav" aria-label="Exercise progression"><button type="button" className="session-icon-button" aria-label="Previous exercise" disabled={currentIndex === 0} onClick={() => selectExercise(trackedExercises[currentIndex - 1].id)}><ChevronLeft size={22} /></button><button type="button" className="session-current-exercise" onClick={() => setShowExerciseList(true)}><List size={18} /><span>{currentIndex + 1} of {trackedExercises.length} exercises</span></button><button type="button" className="session-icon-button" aria-label="Next exercise" disabled={currentIndex === trackedExercises.length - 1} onClick={() => selectExercise(trackedExercises[currentIndex + 1].id)}><ChevronRight size={22} /></button></nav><WorkoutProgressBar {...workoutProgress} /><button type="button" className="session-add-exercise" onClick={() => setShowPicker(true)}><Plus size={19} />Add exercise</button></div>
        <div className="session-log-column">{trackedExercises.map((exercise) => <div key={`${session.id}-${exercise.id}-${measurements.unit}`} className="session-exercise-panel" hidden={exercise.id !== currentExercise.id}><SessionSetEditor sessionId={session.id} exercise={exercise} loggedSets={loggedSets.filter((set) => set.exerciseId === exercise.id)} onLog={handleLog} onRemove={(id) => setSelectedExerciseIds((current) => current.filter((item) => item !== id))} saving={busy || savingExerciseId !== null} suggestion={suggestions[exercise.id]} measurements={measurements} onDraftChange={onDraftChange} /></div>)}<SessionRestTimer remaining={restRemaining} duration={restSpan} preference={restDuration} onPreferenceChange={(value) => { setRestDuration(value); store('workout_rest_duration', value); }} onAdjust={adjustRest} onSkip={skipRest} finished={restFinished} /></div>
      </div> : <section className="session-empty"><Dumbbell size={30} aria-hidden="true" /><h2>Your first set starts here.</h2><p>Add an exercise to begin logging.</p><button type="button" className="app-button app-button--secondary" onClick={() => setShowPicker(true)}><Plus size={18} />Add exercise</button></section>}
      <p className="session-note">Saved sets stay in your account. Unsubmitted values stay on this device.</p>
    </>}
    {showPicker && <SessionDialog title="Add exercise" id="session-picker-title" onClose={() => setShowPicker(false)}><div className="session-picker-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Search exercises to log" placeholder="Search exercises" value={exerciseSearch} onChange={(event) => setExerciseSearch(event.target.value)} /></div>{matchingExercises.map((exercise) => <button type="button" key={exercise.id} className="session-picker-row" onClick={() => { setSelectedExerciseIds((current) => [...new Set([...current, exercise.id])]); selectExercise(exercise.id); setShowPicker(false); setExerciseSearch(''); }}><ExercisePhoto exercise={exercise} thumbnail className="h-12 w-12 shrink-0 rounded-xl" /><span><strong>{exercise.name}</strong><small>{[exercise.muscleGroup, exercise.equipment].filter(Boolean).map(readable).join(' / ')}</small></span><Plus size={20} /></button>)}{matchingExercises.length === 0 && <p>No matching exercises.</p>}</SessionDialog>}
    {showExerciseList && <SessionDialog title="Your exercises" id="session-list-title" onClose={() => setShowExerciseList(false)}>{trackedExercises.map((exercise, index) => <button type="button" key={exercise.id} className="session-picker-row" aria-current={exercise.id === currentExercise?.id ? 'step' : undefined} onClick={() => { selectExercise(exercise.id); setShowExerciseList(false); }}><span className="session-set-number">{index + 1}</span><span><strong>{exercise.name}</strong><small>{getWorkoutProgress([exercise], loggedSets).completedSets} of {getWorkoutProgress([exercise], loggedSets).targetSets} sets</small></span>{getWorkoutProgress([exercise], loggedSets).percentage === 100 && <Check size={20} aria-label="Exercise complete" />}</button>)}</SessionDialog>}
    {startOpen && <SessionDialog title="Start workout?" id="session-start-title" onClose={() => setStartOpen(false)} busy={busy}><p>{selectedDay?.label?.trim() || selectedDay?.dayOfWeek || 'Freestyle workout'} will start now. You can cancel without creating a session.</p><div className="session-dialog__actions"><button type="button" className="session-secondary" disabled={busy} onClick={() => setStartOpen(false)}>Cancel</button><button type="button" className="app-button app-button--primary" disabled={busy} aria-busy={busy || undefined} onClick={async () => { await handleStart(); setStartOpen(false); }}>{busy ? 'Starting...' : 'Start workout'}</button></div></SessionDialog>}
    {finishOpen && <SessionDialog title="Finish workout?" id="session-finish-title" onClose={() => setFinishOpen(false)} busy={busy}><p>{workoutProgress.percentage < 100 ? `${workoutProgress.completedSets} of ${workoutProgress.targetSets} planned sets are complete. You can finish now or keep training.` : 'Your planned sets are complete. Save your workout and view the summary.'}</p>{Object.values(drafts).some(Boolean) && <p className="session-note">You have unsubmitted values. Only saved sets will be included.</p>}{error && <div role="alert" className="session-error">{error}</div>}<div className="session-dialog__actions"><button type="button" className="session-secondary" disabled={busy} onClick={() => setFinishOpen(false)}>Keep training</button><button type="button" className="app-button app-button--primary" disabled={busy || savingExerciseId !== null} aria-busy={busy || undefined} onClick={handleFinish}>{busy ? 'Finishing...' : 'Finish workout'}</button></div></SessionDialog>}
  </main>;
}
