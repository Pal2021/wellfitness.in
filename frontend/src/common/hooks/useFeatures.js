import { useContext } from "react";
import { FeatureContext } from "../context/FeatureContext";
export default function useFeatures() {
  return useContext(FeatureContext);
}
