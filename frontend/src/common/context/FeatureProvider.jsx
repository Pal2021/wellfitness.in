import { useEffect, useState } from "react";
import api from "../../services/api";
import { FeatureContext } from "./FeatureContext";

export default function FeatureProvider({ children }) {
  const [features, setFeatures] = useState({
    loading: true,
    enabled: true,
    coach: false,
    nutritionEstimation: false,
    mealSuggestions: false,
    planEnhancement: false,
  });
  useEffect(() => {
    let alive = true;
    const unavailable = () => {
      if (alive)
        setFeatures({
          loading: false,
          enabled: true,
          coach: true,
          nutritionEstimation: true,
          mealSuggestions: true,
          planEnhancement: false,
        });
    };
    api
      .get("/features")
      .then(({ data }) => {
        if (alive && typeof data?.data?.enabled === "boolean")
          setFeatures({ ...data.data, loading: false });
        else unavailable();
      })
      .catch(unavailable);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <FeatureContext.Provider value={features}>
      {children}
    </FeatureContext.Provider>
  );
}
