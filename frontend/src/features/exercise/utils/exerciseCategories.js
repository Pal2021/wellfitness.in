export function exerciseCategories(exercises) {
  const groups = new Map();
  for (const exercise of exercises) {
    if (exercise.userId || !exercise.muscleGroup) continue;
    const key = exercise.muscleGroup;
    if (!groups.has(key)) groups.set(key, { key, name: readable(key), exercises: [] });
    groups.get(key).exercises.push(exercise);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function readable(value = '') {
  return String(value).toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
