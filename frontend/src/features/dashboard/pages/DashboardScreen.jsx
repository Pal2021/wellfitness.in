import { useEffect, useState } from "react";
import { getDietDay, getPRs } from "../../../services/apiClient";
import { useAuth } from "../../../common/context/AuthContext";
import useTrainingOverview from "../../../common/hooks/useTrainingOverview";
import useMeasurements from "../../../common/hooks/useMeasurements";
import useFeatures from "../../../common/hooks/useFeatures";
import SummaryContent from "../components/SummaryContent";
import { normalizeSummaryLayout } from "../utils/dashboardMetrics";
import "./DashboardScreen.css";

const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function DashboardScreen() {
  const { user } = useAuth();
  const features = useFeatures();
  const measurements = useMeasurements();
  const { data, loading, error, refresh } = useTrainingOverview();
  const [extrasRevision, setExtrasRevision] = useState(0);
  const [extras, setExtras] = useState({ nutrition: null, records: null, nutritionError: false, recordsError: false, loading: true });
  const storageKey = `wellfitness-summary-layout:${user?.id || "guest"}`;
  const [layout, setLayout] = useState(() => {
    try { return normalizeSummaryLayout(JSON.parse(localStorage.getItem(storageKey))); }
    catch { return normalizeSummaryLayout(null); }
  });
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getDietDay(dateKey(new Date())), getPRs()]).then(([diet, prs]) => {
      if (cancelled) return;
      setExtras({
        nutrition: diet.status === "fulfilled" ? diet.value.data?.data ?? null : null,
        records: prs.status === "fulfilled" ? prs.value.data?.data ?? [] : null,
        nutritionError: diet.status === "rejected", recordsError: prs.status === "rejected", loading: false,
      });
    });
    return () => { cancelled = true; };
  }, [extrasRevision]);
  const reloadExtras = () => { setExtras((current) => ({ ...current, loading: true })); setExtrasRevision((value) => value + 1); };
  const refreshAll = () => { refresh(); reloadExtras(); };
  const updateLayout = (next) => {
    setLayout(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep this session's choice if storage is disabled. */ }
  };
  return <SummaryContent data={data} loading={loading} error={error} extras={extras} layout={layout}
    onLayoutChange={updateLayout} onRefresh={refreshAll} onRetryNutrition={reloadExtras}
    coachAvailable={features.coach} measurements={measurements} />;
}
