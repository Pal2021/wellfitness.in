export function groupHistoryByMonth(sessions) {
  const groups = new Map();
  const ordered = [...sessions].sort((a, b) => (new Date(b.startTime).getTime() || 0) - (new Date(a.startTime).getTime() || 0));
  for (const session of ordered) {
    const date = new Date(session.startTime);
    const valid = Boolean(session.startTime) && !Number.isNaN(date.getTime());
    const key = valid ? `${date.getFullYear()}-${date.getMonth()}` : 'unknown';
    if (!groups.has(key)) groups.set(key, { key, label: valid ? date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Date unavailable', sessions: [] });
    groups.get(key).sessions.push(session);
  }
  return [...groups.values()];
}

export function groupSessionSets(sets) {
  const groups = new Map();
  for (const set of sets) {
    const key = set.exerciseId || set.exerciseName || 'unknown';
    if (!groups.has(key)) groups.set(key, { key, name: set.exerciseName || 'Exercise', sets: [] });
    groups.get(key).sets.push(set);
  }
  return [...groups.values()];
}

// Preserve History's rounded-minute duration rule; unavailable dates are not zero.
export function historyDuration(session) {
  if (!session.startTime || !session.endTime) return null;
  const difference = new Date(session.endTime) - new Date(session.startTime);
  return Number.isFinite(difference) ? Math.max(0, Math.round(difference / 60000)) : null;
}
