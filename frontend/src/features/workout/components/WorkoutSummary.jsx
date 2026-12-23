import { Check, Trophy } from 'lucide-react';
import { elapsedSeconds, formatClock, trainingVolume } from '../utils/sessionMetrics';
import { getWorkoutProgress } from '../utils/workoutProgress';

export default function WorkoutSummary({ session, sets, exercises, measurements, onDone }) {
  const records = sets.filter((set) => set.isPr);
  const completedExercises = exercises.filter((exercise) => getWorkoutProgress([exercise], sets).percentage === 100).length;
  return <main className="workout-summary" aria-labelledby="workout-complete-title">
    <div className="workout-summary__check"><Check size={42} strokeWidth={3} aria-hidden="true" /></div>
    <p className="session-kicker">{session.splitDayLabel || 'Freestyle Workout'}</p><h1 id="workout-complete-title" tabIndex={-1}>Workout Complete</h1>
    <p className="session-subtitle">Your session is saved.</p>
    <div className="workout-summary__duration"><span>Total time</span><strong>{formatClock(elapsedSeconds(session.startTime, 0, session.endTime))}</strong></div>
    <dl className="workout-summary__metrics"><div><dt>Exercises completed</dt><dd>{completedExercises}<small> / {exercises.length}</small></dd></div><div><dt>Sets completed</dt><dd>{sets.filter((set) => set.completed !== false).length}</dd></div><div><dt>Training volume</dt><dd>{measurements.weight(session.totalVolumeKg ?? trainingVolume(sets)).toLocaleString(undefined, { maximumFractionDigits: 0 })}<small> {measurements.unit}</small></dd></div></dl>
    {records.length > 0 && <section className="workout-summary__records"><h2><Trophy size={20} aria-hidden="true" />Personal records</h2>{records.map((set) => <div key={set.id}><strong>{set.exerciseName || exercises.find((exercise) => exercise.id === set.exerciseId)?.name}</strong><span>{measurements.format(set.weightKg)} × {set.reps}</span></div>)}</section>}
    <button type="button" className="app-button app-button--primary workout-summary__done" onClick={onDone}>Done</button>
  </main>;
}
