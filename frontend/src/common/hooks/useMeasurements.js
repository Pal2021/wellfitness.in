import { useAuth } from "../context/AuthContext";
import {
  displayWeight,
  formatWeight,
  metricWeight,
  weightUnit,
} from "../utils/measurements";

export default function useMeasurements() {
  const { user } = useAuth();
  const system = weightUnit(user) === "lb" ? "US" : "METRIC";
  return {
    unit: weightUnit(user),
    system,
    weight: (kg) => displayWeight(kg, system),
    kg: (value) => metricWeight(value, system),
    format: (kg, digits) => formatWeight(kg, user, digits),
  };
}
