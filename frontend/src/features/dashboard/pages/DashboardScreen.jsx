import { useEffect, useState } from "react";
import useMeasurements from "../../../common/hooks/useMeasurements";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";
import { getDietDay, getPRs } from "../../../services/apiClient";
import { useAuth } from "../../../common/context/AuthContext";
import useTrainingOverview from "../../../common/hooks/useTrainingOverview";
import Skeleton from "../../../common/components/Skeleton";
import useFeatures from '../../../common/hooks/useFeatures';

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export default function DashboardScreen() {
  const measurements = useMeasurements();
  const features = useFeatures();
  const { user } = useAuth();
  const { data, loading, error, refresh } = useTrainingOverview();
  const [nutrition, setNutrition] = useState(null);
  const [records, setRecords] = useState(null);
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getDietDay(dateKey(new Date())), getPRs()]).then(
      ([diet, prs]) => {
        if (cancelled) return;
        if (diet.status === "fulfilled") setNutrition(diet.value.data?.data);
        if (prs.status === "fulfilled")
          setRecords(prs.value.data?.data?.length ?? null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return day;
  });
  return (
    <main className="mx-auto max-w-6xl p-4 md:p-8 text-ink">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">
            {today.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
          <h1 className="mt-2">
            Hello, {user?.name?.split(" ")[0] || "there"}.
          </h1>
          <p className="mt-2 text-sm text-muted">Your training, at a glance.</p>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          className="icon-button border border-line"
          aria-label="Refresh dashboard"
        >
          <RefreshCw size={18} />
        </button>
      </header>
      {loading && <Skeleton label="Loading your training" />}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/40 p-4">
          <p>{error}</p>
          <button onClick={refresh} className="app-button app-button--ghost">
            Try again
          </button>
        </div>
      )}
      {data && (
        <>
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <section className="rounded-xl border border-line bg-panel p-4 sm:p-6">
              <p className="text-xs text-muted">
                Today’s training
                {data.plan?.splitName ? ` · ${data.plan.splitName}` : ""}
              </p>
              <h2 className="mt-3 text-2xl font-semibold">
                {data.action.title}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {data.active
                  ? "Your saved session is ready to continue."
                  : data.plan?.isRestDay
                    ? "Time to recover. Your next training day is in your plan."
                    : data.plan
                      ? `${data.plan.exerciseCount ?? data.plan.exercises?.length ?? 0} planned exercises${data.plan.muscleGroups ? ` · ${data.plan.muscleGroups}` : ""}`
                      : "Choose a plan that fits your goals and schedule."}
              </p>
              <Link
                to={data.action.path}
                className="app-button app-button--primary mt-6 w-full sm:w-auto"
              >
                {data.action.label}
                <ArrowRight size={18} />
              </Link>
            </section>
            <section className="py-4">
              <h2 className="text-lg font-semibold">This week</h2>
              <div className="mt-5 grid grid-cols-7 gap-1">
                {days.map((day) => {
                  const completed = data.sessions.some(
                    (session) =>
                      session.status === "COMPLETED" &&
                      new Date(
                        session.endTime || session.startTime,
                      ).toDateString() === day.toDateString(),
                  );
                  const weekday = day
                    .toLocaleDateString("en-US", { weekday: "short" })
                    .toUpperCase();
                  const planned = data.split?.days?.find(
                    (item) => item.dayOfWeek === weekday,
                  );
                  const state = completed
                    ? "Completed"
                    : planned?.isRestDay
                      ? "Rest day"
                      : planned
                        ? "Scheduled"
                        : "No schedule";
                  return (
                    <div
                      key={day.toISOString()}
                      className="flex flex-col items-center gap-2 text-xs"
                      title={`${day.toLocaleDateString()}: ${state}`}
                    >
                      <span className="text-muted">
                        {day.toLocaleDateString(undefined, {
                          weekday: "narrow",
                        })}
                      </span>
                      <span
                        className={`flex h-9 w-8 items-center justify-center rounded-lg border ${completed ? "border-positive text-positive" : day.toDateString() === today.toDateString() ? "border-brand text-brand" : "border-line text-muted"}`}
                      >
                        {completed ? "✓" : day.getDate()}
                      </span>
                      <span className="sr-only">{state}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-xs text-muted">
                ✓ Completed sessions · Dates follow your local calendar
              </p>
            </section>
          </div>
          <section
            aria-label="Training statistics"
            className="my-6 grid grid-cols-3 divide-x divide-line border-y border-line py-5"
          >
            {[
              [data.dashboard.totalWorkouts, "Workouts"],
              [data.dashboard.streak?.current, "Day streak"],
              [records, "Personal records"],
            ].map(([value, label]) => (
              <div key={label} className="px-3 first:pl-0">
                <strong className="metric text-3xl font-semibold">
                  {value ?? "—"}
                </strong>
                <p className="mt-1 text-xs text-muted">{label}</p>
              </div>
            ))}
          </section>
          <section
            className="mb-6 border-b border-line pb-6"
            aria-label="Training volume by weekday"
          >
            <div className="flex justify-between gap-3">
              <h2 className="text-lg font-semibold">Training volume</h2>
              <span className="text-xs text-muted">Last 7 days</span>
            </div>
            <div className="mt-4 grid grid-cols-7 items-end gap-2">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
                const value = Math.max(
                  0,
                  Number(data.dashboard.weeklyVolume?.[day]) || 0,
                );
                const maximum = Math.max(
                  1,
                  ...Object.values(data.dashboard.weeklyVolume || {}).map(
                    Number,
                  ),
                );
                return (
                  <div key={day} className="text-center">
                    <span className="numeric text-[10px] text-muted">
                      {measurements.format(value, 0)}
                    </span>
                    <div className="mt-2 flex h-16 items-end rounded-t-lg bg-elevated">
                      <div
                        className="w-full rounded-t-lg bg-brand"
                        style={{ height: `${(value / maximum) * 100}%` }}
                      />
                    </div>
                    <span className="mt-2 block text-xs text-muted">{day}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted">
              Training volume in kilograms, grouped by weekday.
            </p>
          </section>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-line p-4">
              <div className="flex justify-between gap-3">
                <h2 className="text-lg font-semibold">Today’s nutrition</h2>
                <Link to="/diet" className="text-sm text-brand">
                  Open diary
                </Link>
              </div>
              {nutrition ? (
                <>
                  <p className="metric mt-4 text-3xl font-semibold">
                    {nutrition.totals?.calories ?? 0}
                    <span className="text-sm text-muted"> kcal logged</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {nutrition.targets?.calories ? (
                      `of ${nutrition.targets.calories} kcal target`
                    ) : (
                      <Link to="/diet" className="text-brand">
                        Set nutrition targets
                      </Link>
                    )}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted">
                    {[
                      ["proteinGrams", "Protein"],
                      ["carbsGrams", "Carbs"],
                      ["fatGrams", "Fat"],
                    ].map(([key, label]) => (
                      <span key={key}>
                        {label}{" "}
                        <strong className="numeric text-ink">
                          {nutrition.totals?.[key] ?? 0} g
                        </strong>
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  Open your diary to view meals and targets.
                </p>
              )}
            </section>
            <section className="rounded-xl border border-line p-4">
              <Sparkles size={22} className="text-coach" />
              <h2 className="mt-3 text-lg font-semibold">
                {features.coach ? 'Your personal AI Coach' : 'Your training progress'}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {features.coach ? 'Ask about your workouts, meals, and progress using your saved activity.' : 'Review your saved workouts, training volume, and strength progress.'}
              </p>
              <Link to={features.coach ? '/ai-coach' : '/progress'} className="app-button app-button--secondary mt-4">
                {features.coach ? 'Ask your coach' : 'Review progress'} <ArrowRight size={16} />
              </Link>
            </section>
          </div>
          <div className="mt-6 flex flex-wrap gap-4 border-t border-line pt-4">
            <Link to="/progress" className="app-button app-button--ghost">
              View progress <ArrowRight size={16} />
            </Link>
            <Link
              to="/profile#profile-settings-title"
              className="app-button app-button--ghost"
            >
              Update body measurements
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
