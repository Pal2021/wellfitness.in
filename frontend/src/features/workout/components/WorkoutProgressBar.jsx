export default function WorkoutProgressBar({ completedSets, targetSets, percentage }) {
  const description = targetSets > 0
    ? `${completedSets} of ${targetSets} planned sets completed`
    : 'Add an exercise to set a target';

  return (
    <section aria-label="Workout progress" className="session-progress">
      <div className="session-progress__labels">
        <span>{description}</span>
        <span className="tabular-nums">{percentage}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Planned sets completed"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        aria-valuetext={description}
        className="session-progress__track"
      >
        <div style={{ width: `${percentage}%` }} />
      </div>
    </section>
  );
}
