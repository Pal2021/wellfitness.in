export const mealLabels = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const mealTypes = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

export function progressPercent(value, target) {
  return target > 0 ? Math.max(0, Math.min(100, (Number(value) / Number(target)) * 100)) : 0;
}

// Visual grouping only: never infer macros from calories.
export function mealDistribution(entries, metric = 'calories') {
  return mealTypes.map((type, index) => {
    const meals = entries.filter((entry) => entry.mealType === type);
    const known = meals.filter((entry) => entry[metric] != null);
    return { label: mealLabels[index], value: known.reduce((sum, entry) => sum + Number(entry[metric]), 0), missing: meals.length - known.length, count: meals.length };
  });
}
