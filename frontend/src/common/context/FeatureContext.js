import { createContext } from "react";
export const FeatureContext = createContext({
  loading: true,
  enabled: true,
  coach: false,
  nutritionEstimation: false,
  planEnhancement: false,
});
