const exercise = (name) => `/assets/exercises/${name}.webp`;
const photo = (name) => `/assets/photos/${name}.webp`;

// Photos describe activities and equipment, never body ideals.
export const optionImages = {
  'Fitness goal': {
    LOSE_WEIGHT: photo('outdoor'), GAIN_WEIGHT: photo('balanced-meal'),
    BUILD_MUSCLE: exercise('incline-db-press'), GET_STRONGER: exercise('deadlift'), STAY_FIT: photo('outdoor'),
  },
  'Training experience': {
    BEGINNER: exercise('push-up'), INTERMEDIATE: exercise('single-arm-db-row'), ADVANCED: exercise('barbell-squat'),
  },
  'Workout preference': {
    STRENGTH: exercise('deadlift'), BODYWEIGHT: exercise('pull-up'), MIXED: photo('gym'),
  },
  'Training location': { GYM: photo('gym'), HOME: photo('home'), OUTDOOR: photo('outdoor') },
};

export const equipmentImages = {
  BODYWEIGHT: exercise('push-up'), DUMBBELL: exercise('hammer-curl'), BARBELL: exercise('deadlift'),
  BENCH: exercise('barbell-bench-press'), MACHINE: exercise('leg-press'), CABLE: exercise('cable-row'),
  RESISTANCE_BAND: photo('resistance-band'), KETTLEBELL: photo('kettlebell'),
  PULL_UP_BAR: exercise('pull-up'), DIP_STATION: exercise('tricep-dip'), AB_WHEEL: exercise('ab-wheel'),
};

export const mealImages = { BREAKFAST: photo('breakfast'), LUNCH: photo('balanced-meal'), DINNER: photo('balanced-meal'), SNACK: photo('fruit') };
export function trainingImage(name = '') {
  if (/push.*pull.*leg|full.?body|upper.*lower/i.test(name)) return photo('gym');
  if (/leg|lower|quad|glute/i.test(name)) return exercise('barbell-squat');
  if (/pull|back|bicep/i.test(name)) return exercise('lat-pulldown');
  if (/push|chest|upper|arnold/i.test(name)) return exercise('barbell-bench-press');
  return photo('gym');
}
