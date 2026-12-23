// Dev-server-only visual fixtures. No authentication, API calls, or persisted account data.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { UserRound } from "lucide-react";
import SummaryContent from "../src/features/dashboard/components/SummaryContent";
import SideNav from "../src/common/components/SideNav";
import BottomNav from "../src/common/components/BottomNav";
import { normalizeSummaryLayout } from "../src/features/dashboard/utils/dashboardMetrics";
import "../src/index.css";
import "../src/features/dashboard/pages/DashboardScreen.css";

const params = new URLSearchParams(window.location.search);
const appearance = params.get("theme") === "light" ? "light" : "dark";
document.documentElement.className = `${appearance}-theme${appearance === "dark" ? " dark" : ""}`;
document.documentElement.style.colorScheme = appearance;
const state = params.get("state") || "empty";
const today = new Date("2026-12-22T12:00:00");
const populated = state === "populated";
const sessions = populated ? [
  { id: "fixture-1", splitDayLabel: "Upper Body", status: "COMPLETED", startTime: "2026-12-22T09:00:00", endTime: "2026-12-22T09:48:00", totalVolumeKg: 2450 },
  { id: "fixture-2", splitDayLabel: "Lower Body", status: "COMPLETED", startTime: "2026-12-21T09:00:00", endTime: "2026-12-21T09:42:00", totalVolumeKg: 3100 },
] : [];
const data = {
  plan: state === "no-plan" ? null : { dayId: "fixture", label: "Push A", splitName: "Push Pull Legs", exerciseCount: populated ? 5 : 0, muscleGroups: populated ? "Chest, shoulders, triceps" : "", exercises: [], isRestDay: state === "rest" },
  active: null,
  split: { name: "Push Pull Legs", days: ["MON", "TUE", "THU", "SAT"].map((dayOfWeek) => ({ dayOfWeek, isRestDay: false })) },
  sessions,
  dashboard: { totalWorkouts: populated ? 24 : 0, streak: { current: populated ? 3 : 0 }, weeklyVolume: Object.fromEntries(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => [day, populated ? [3100, 2450, 0, 2800, 0, 2100, 0][i] : 0])) },
  action: { title: state === "rest" ? "Recovery Day" : state === "no-plan" ? "Start your routine" : "Push A", path: state === "rest" || state === "no-plan" ? "/splits" : "/workout/log?splitDayId=fixture", label: state === "rest" ? "View training plan" : "Start workout" },
};
const extras = {
  nutrition: state === "error" ? null : { totals: { calories: populated ? 2140 : 0, proteinGrams: populated ? 118 : 0, carbsGrams: populated ? 242 : 0, fatGrams: populated ? 68 : 0 }, targets: populated ? { calories: 2000, proteinGrams: 140, carbsGrams: 250, fatGrams: 70 } : null, entries: populated ? [{ id: "fixture" }] : [] },
  records: populated ? [{ exerciseName: "Bench Press", weightKg: 80, reps: 5 }] : [],
  loading: state === "loading", nutritionError: state === "error", recordsError: state === "error",
};

export default function Preview() {
  const [layout, setLayout] = useState(normalizeSummaryLayout(null));
  const [collapsed, setCollapsed] = useState(false);
  return <BrowserRouter><div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
    <SideNav isCollapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
    <div className="app-workspace"><header className="app-header app-header--primary"><div className="app-header__titles"><h1 className="app-header__large-title">Summary</h1></div><span className="account-avatar"><UserRound size={22} /></span></header>
      <div className="app-content"><SummaryContent data={data} loading={false} error="" extras={extras} layout={layout} onLayoutChange={setLayout} onRefresh={() => window.location.reload()} onRetryNutrition={() => window.location.reload()} coachAvailable={false} measurements={{ unit: "kg", weight: (value) => value, format: (value) => `${Number(value).toLocaleString()} kg` }} today={today} />
        <p style={{ textAlign: "center", padding: "12px", color: "var(--color-text-secondary)", fontSize: "12px" }}>Isolated development fixture · {state} · {appearance}</p>
      </div>
    </div><BottomNav />
  </div></BrowserRouter>;
}

if (import.meta.env.DEV) createRoot(document.getElementById("root")).render(<Preview />);
