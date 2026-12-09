import { createElement } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  History,
  ChartNoAxesCombined,
} from "lucide-react";
import useTrainingOverview from "../../../common/hooks/useTrainingOverview";
import Skeleton from "../../../common/components/Skeleton";
const tools = [
  {
    label: "Training plan",
    detail: "Your weekly schedule and exercises",
    path: "/splits",
    icon: CalendarDays,
  },
  {
    label: "Exercise library",
    detail: "Find movements or add your own",
    path: "/exercises",
    icon: BookOpen,
  },
  {
    label: "Workout history",
    detail: "Review completed sessions",
    path: "/workout/history",
    icon: History,
  },
  {
    label: "Progress",
    detail: "Follow your lifts over time",
    path: "/progress",
    icon: ChartNoAxesCombined,
  },
];
export default function WorkoutScreen() {
  const { data, error, loading, refresh } = useTrainingOverview();
  return (
    <main className="workout-overview mx-auto max-w-6xl p-4 md:p-8 text-ink">
      <header className="mb-6">
        <h1>Workout</h1>
        <p className="mt-2 text-sm text-muted">
          Plan your training. Make every set count.
        </p>
      </header>
      {loading && <Skeleton label="Loading workout overview" />}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/40 p-4">
          {error}
          <button className="app-button app-button--ghost" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {data && (
        <>
          <section className="rounded-xl border border-line bg-panel p-4 sm:p-6">
            <p className="text-xs text-muted">
              {data.active ? "Session in progress" : "Today’s training"}
            </p>
            <h2 className="mt-3 text-2xl font-semibold">{data.action.title}</h2>
            <p className="mt-2 text-sm text-muted">
              {data.plan?.isRestDay
                ? "Recovery is part of your plan."
                : data.plan
                  ? `${data.plan.exerciseCount ?? data.plan.exercises?.length ?? 0} planned exercises`
                  : "Choose a training plan or start a freestyle session."}
            </p>
            <div className="context-action">
              <Link
                className="app-button app-button--primary w-full sm:w-auto"
                to={data.action.path}
              >
                {data.action.label}
                <ArrowRight size={18} />
              </Link>
            </div>
          </section>
          {data.split?.days?.length > 0 && (
            <section className="mt-6">
              <h2 className="text-lg font-semibold">Training schedule</h2>
              <p className="mt-1 text-sm text-muted">{data.split.name}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {data.split.days.map((day) => (
                  <Link
                    key={day.id}
                    to="/splits"
                    className="rounded-xl border border-line p-3"
                  >
                    <p className="text-xs text-muted">{day.dayOfWeek}</p>
                    <p className="mt-1 text-sm font-medium">
                      {day.isRestDay ? "Rest" : day.label}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <section className="mt-6">
        <h2 className="text-lg font-semibold">Training tools</h2>
        <div className="mt-3 grid md:grid-cols-2 md:gap-x-6">
          {tools.map(({ label, detail, path, icon: Icon }) => (
            <Link
              key={path}
              to={path}
              className="flex min-h-20 items-center gap-4 border-b border-line py-4"
            >
              {createElement(Icon, {
                size: 22,
                className: "shrink-0 text-muted",
              })}
              <span className="flex-1">
                <strong className="text-sm font-semibold">{label}</strong>
                <span className="mt-1 block text-xs text-muted">{detail}</span>
              </span>
              <ArrowRight size={18} className="text-muted" />
            </Link>
          ))}
        </div>
        <Link to="/workout/log" className="app-button app-button--ghost mt-4">
          Start a freestyle workout <ArrowRight size={16} />
        </Link>
      </section>
    </main>
  );
}
