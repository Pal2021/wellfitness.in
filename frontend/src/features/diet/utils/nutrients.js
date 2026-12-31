export const NUTRIENTS = [
  ['VITAMIN_D', 'Vitamin D', 'mcg', 'VITAMINS'], ['VITAMIN_B12', 'Vitamin B12', 'mcg', 'VITAMINS'],
  ['VITAMIN_C', 'Vitamin C', 'mg', 'VITAMINS'], ['CALCIUM', 'Calcium', 'mg', 'MINERALS'],
  ['MAGNESIUM', 'Magnesium', 'mg', 'MINERALS'], ['IRON', 'Iron', 'mg', 'MINERALS'],
  ['ZINC', 'Zinc', 'mg', 'MINERALS'], ['POTASSIUM', 'Potassium', 'mg', 'MINERALS'],
  ['SODIUM', 'Sodium', 'mg', 'MINERALS'], ['FIBER', 'Dietary fiber', 'g', 'OTHER'],
];

export function scaleNutrients(values = {}, factor = 1) {
  return Object.fromEntries(Object.entries(values || {}).map(([key, value]) => [key, {
    ...value, amount: value.amount == null ? null : Number((Number(value.amount) * factor).toFixed(6)),
  }]));
}

// OFF _100g masses are normalized to grams, independently of the label's *_unit.
// Salt is not a substitute for a measured sodium value. Unknowns remain missing.
export function nutrientsFromOff(nutriments = {}, grams = 100, code = '') {
  const fields = ['vitamin-d', 'vitamin-b12', 'vitamin-c', 'calcium', 'magnesium', 'iron', 'zinc', 'potassium', 'sodium', 'fiber'];
  const result = {};
  NUTRIENTS.forEach(([key, , unit], index) => {
    const raw = nutriments[`${fields[index]}_100g`];
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw)) || Number(raw) < 0) return;
    const conversion = unit === 'mcg' ? 1e6 : unit === 'mg' ? 1000 : 1;
    result[key] = { amount: Number((Number(raw) * conversion * grams / 100).toFixed(6)), unit, source: 'DATABASE', reference: `https://world.openfoodfacts.org/product/${code}` };
  });
  return result;
}

export function nutrientNumber(value) {
  return value == null ? '—' : new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);
}

// Recipes sum only nutrients reported for EVERY ingredient; partial sums would mislead.
export function combineIngredients(ingredients) {
  const nutrients = {};
  for (const [key, , unit] of NUTRIENTS) {
    const entries = ingredients.map(item => item.nutrients?.[key]);
    if (!entries.length || entries.some(value => value?.amount == null)) continue;
    nutrients[key] = { amount: entries.reduce((sum, value) => sum + Number(value.amount), 0), unit,
      source: entries.some(value => value.source === 'AI_ESTIMATED') ? 'AI_ESTIMATED' : entries.every(value => value.source === 'DATABASE') ? 'DATABASE' : 'USER_PROVIDED',
      reference: [...new Set(entries.map(value => value.reference || 'User record').map(reference => reference.replace('https://fdc.nal.usda.gov/food-details/', 'FDC:').replace('/nutrients', '').replace('https://world.openfoodfacts.org/product/', 'OFF:')))].join('; ').slice(0, 240) };
  }
  return nutrients;
}
