export const WEEK = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const EXPERIENCE_GUIDANCE = {
  BEGINNER: {
    frequency: "Optional starting point: 2–3 training days per week.",
    duration: "Try 30–45 minutes and leave time to recover.",
    preference: "Simple, repeatable routines make learning easier.",
  },
  INTERMEDIATE: {
    frequency: "Consider 3–5 days with recovery between harder sessions.",
    duration: "Around 45–60 minutes can suit structured workouts.",
    preference: "Use a structured routine and increase load or reps gradually.",
  },
  ADVANCED: {
    frequency:
      "Choose frequency around your goals, training load and recovery.",
    duration: "Adjust session length to volume, intensity and recovery.",
    preference: "Customize exercise selection and progression to your goals.",
  },
};
export const emptyNutritionTargets = () => ({
  calories: "",
  proteinGrams: "",
  carbsGrams: "",
  fatGrams: "",
});
export function nutritionAutofill(preview, existingTargets, manuallyEdited) {
  if (manuallyEdited) return null;
  return preview.nutrition || existingTargets || emptyNutritionTargets();
}
export function missingNutritionInputs(form) {
  if (form.mode === "MANUAL") return [];
  const missing = [];
  if (form.specialContext === "UNSPECIFIED") missing.push("specialContext");
  if (
    ["UNSPECIFIED", "NONE_REPORTED"].includes(form.specialContext) &&
    form.metabolicSex === "UNSPECIFIED"
  )
    missing.push("metabolicSex");
  return missing;
}
export function nutritionUnavailableMessage(form, preview) {
  if (preview.nutrition) return "";
  if (form.mode === "MANUAL")
    return "Set your own targets, or request calculated suggestions.";
  if (
    form.specialContext === "UNSPECIFIED" &&
    form.metabolicSex === "UNSPECIFIED"
  )
    return "Add an equation input and complete health screening for an estimate.";
  if (form.specialContext === "UNSPECIFIED")
    return "Complete health screening for an estimate, or set reviewed manual targets.";
  if (!preview.assessment.eligible)
    return "Automatic targets are withheld for your answers. Use professionally reviewed manual targets.";
  if (form.metabolicSex === "UNSPECIFIED")
    return "Add the optional equation input for energy estimates, or enter your own targets.";
  return "No automatic targets are available within this planner’s supported range. Set reviewed manual targets.";
}
export const GOALS = [
  ["LOSE_WEIGHT", "Lose weight"],
  ["GAIN_WEIGHT", "Gain weight"],
  ["BUILD_MUSCLE", "Build muscle"],
  ["GET_STRONGER", "Get stronger"],
  ["STAY_FIT", "Stay fit"],
];
export const EQUIPMENT = [
  "BODYWEIGHT",
  "DUMBBELL",
  "BARBELL",
  "BENCH",
  "MACHINE",
  "CABLE",
  "RESISTANCE_BAND",
  "KETTLEBELL",
  "PULL_UP_BAR",
  "DIP_STATION",
  "AB_WHEEL",
];
export const LOCATION_EQUIPMENT = {
  GYM: EQUIPMENT,
  HOME: EQUIPMENT.filter(
    (item) => !["MACHINE", "CABLE", "DIP_STATION"].includes(item),
  ),
  OUTDOOR: [
    "BODYWEIGHT",
    "DUMBBELL",
    "RESISTANCE_BAND",
    "KETTLEBELL",
    "PULL_UP_BAR",
    "DIP_STATION",
  ],
};
export const label = (value) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toUpperCase());
export function initialPreferences(profile = {}, saved = {}) {
  const defaults = {
    age: "",
    weightKg: profile.bodyweightKg || "",
    heightCm: profile.heightCm || "",
    metabolicSex: "UNSPECIFIED",
    goal: profile.goal || "STAY_FIT",
    targetWeightKg: "",
    timeframeWeeks: "",
    experience: profile.experience || "BEGINNER",
    daysPerWeek: 3,
    weekdays: ["MON", "WED", "FRI"],
    sessionMinutes: 45,
    workoutPreference: "STRENGTH",
    equipment: ["BODYWEIGHT"],
    activityLevel: "SEDENTARY",
    dietaryPreferences: "",
    physicalLimitations: "",
    specialContext: "UNSPECIFIED",
    mode: "SMART",
    templateId: "",
    trainingLocation: "GYM",
    measurementSystem: "METRIC",
  };
  return {
    ...defaults,
    ...Object.fromEntries(
      Object.entries(saved).filter(([, value]) => value !== null),
    ),
    weightKg: profile.bodyweightKg || saved.weightKg || "",
    heightCm: profile.heightCm || saved.heightCm || "",
    goal: profile.goal || saved.goal || defaults.goal,
    measurementSystem:
      profile.unitsWeight || profile.unitsHeight
        ? profile.unitsWeight === "LB" || profile.unitsHeight === "IN"
          ? "US"
          : "METRIC"
        : saved.measurementSystem || "METRIC",
  };
}
export function planPayload(form) {
  return {
    ...form,
    age: Number(form.age),
    heightCm: Math.round(Number(form.heightCm)),
    weightKg: Number(Number(form.weightKg).toFixed(2)),
    daysPerWeek: Number(form.daysPerWeek),
    sessionMinutes: Number(form.sessionMinutes),
    targetWeightKg:
      form.targetWeightKg === ""
        ? null
        : Number(Number(form.targetWeightKg).toFixed(2)),
    timeframeWeeks:
      form.timeframeWeeks === "" ? null : Number(form.timeframeWeeks),
    templateId: form.templateId || null,
  };
}
export function stepError(step, form) {
  if (
    step === 0 &&
    (!Number.isInteger(Number(form.age)) ||
      Number(form.age) < 1 ||
      Number(form.age) > 100 ||
      Number(form.heightCm) < 80 ||
      Number(form.heightCm) > 250 ||
      Number(form.weightKg) < 20 ||
      Number(form.weightKg) > 500)
  )
    return "Enter age (1–100), height (80–250 cm), and weight (20–500 kg).";
  if (
    step === 1 &&
    form.targetWeightKg !== "" &&
    (Number(form.targetWeightKg) < 20 || Number(form.targetWeightKg) > 500)
  )
    return "Target weight must be 20–500 kg.";
  if (step === 3 && form.weekdays.length !== Number(form.daysPerWeek))
    return `Select exactly ${form.daysPerWeek} training weekdays.`;
  if (step === 3 && form.equipment.length === 0)
    return "Select the equipment you have, including bodyweight if applicable.";
  if (
    step === 3 &&
    (!LOCATION_EQUIPMENT[form.trainingLocation] ||
      form.equipment.some(
        (item) => !LOCATION_EQUIPMENT[form.trainingLocation].includes(item),
      ))
  )
    return "Choose equipment for your training location.";
  return "";
}
export function macroCalories(targets) {
  return (
    Number(targets.proteinGrams || 0) * 4 +
    Number(targets.carbsGrams || 0) * 4 +
    Number(targets.fatGrams || 0) * 9
  );
}
