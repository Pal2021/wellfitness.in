export const KG_PER_LB = 0.45359237;
export const CM_PER_INCH = 2.54;
export const weightUnit = (user) => (user?.unitsWeight === "LB" ? "lb" : "kg");
export const displayWeight = (kg, system = "METRIC") =>
  Number(kg) / (system === "US" ? KG_PER_LB : 1);
export const metricWeight = (value, system = "METRIC") =>
  value === "" ? "" : Number(value) * (system === "US" ? KG_PER_LB : 1);
export function heightParts(cm) {
  const inches = Math.round((Number(cm) / CM_PER_INCH) * 10) / 10;
  return {
    feet: Math.floor(inches / 12),
    inches: Number((inches % 12).toFixed(1)),
  };
}
export function formatWeight(kg, user, digits = 1) {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(displayWeight(kg, weightUnit(user) === "lb" ? "US" : "METRIC"))} ${weightUnit(user)}`;
}
export function formatHeight(cm, user) {
  if (user?.unitsHeight !== "IN") return `${cm} cm`;
  const parts = heightParts(cm);
  return `${parts.feet} ft ${parts.inches} in`;
}
