export function elapsedSeconds(startTime, now = Date.now(), endTime) {
  if (!startTime) return 0;
  const start = new Date(startTime).getTime();
  const end = endTime ? new Date(endTime).getTime() : now;
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.floor((end - start) / 1000)) : 0;
}

export function remainingSeconds(deadline, now = Date.now()) {
  return Number.isFinite(Number(deadline)) ? Math.max(0, Math.ceil((Number(deadline) - now) / 1000)) : 0;
}

export function formatClock(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const tail = String(value % 60).padStart(2, '0');
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`;
}

// Same completed-set weight × reps rule as the existing backend; storage stays in kg.
export function trainingVolume(sets) {
  return sets.filter((set) => set.completed !== false).reduce((sum, set) => sum + Number(set.weightKg) * Number(set.reps), 0);
}

export function validateSetDraft(weight, reps, rpe = '') {
  const parsedWeight = Number(weight);
  const parsedReps = Number(reps);
  const parsedRpe = rpe === '' ? null : Number(rpe);
  if (String(weight).trim() === '' || !Number.isFinite(parsedWeight) || parsedWeight < 0) return { error: 'Enter a weight of zero or more.' };
  if (!Number.isInteger(parsedReps) || parsedReps < 1) return { error: 'Enter a whole number of repetitions, at least 1.' };
  if (parsedRpe !== null && (!Number.isInteger(parsedRpe) || parsedRpe < 1 || parsedRpe > 10)) return { error: 'RPE must be a whole number from 1 to 10.' };
  return { weight: parsedWeight, reps: parsedReps, rpe: parsedRpe };
}

export function canFinishSession(session, pending) {
  return Boolean(session?.id && session.status === 'ACTIVE' && !pending);
}

export function matchesSavedSet(set, { exerciseId, setNumber, weightKg, reps, rpe }) {
  return set?.completed !== false && set?.exerciseId === exerciseId && Number(set.setNumber) === setNumber
    && Number(set.weightKg) === weightKg && Number(set.reps) === reps && (set.rpe == null ? null : Number(set.rpe)) === rpe;
}

export function adjustRestDeadline(deadline, deltaSeconds, now = Date.now()) {
  return Math.max(now, Number(deadline) + deltaSeconds * 1000);
}

// Storage is best-effort; unavailable storage must not block server persistence.
export function readStored(key, fallback = null) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
export function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Browser storage can be unavailable. */ }
}
export function removeStored(key) {
  try { localStorage.removeItem(key); } catch { /* Keep the server session usable. */ }
}
