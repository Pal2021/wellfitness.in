import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronRight, Dumbbell, Info, Pencil, Play, RefreshCw, Sparkles, Trophy } from "lucide-react";
import Skeleton from "../../../common/components/Skeleton";
import ActivityRings from "./ActivityRings";
import CustomizeSummary from "./CustomizeSummary";
import { progressFor, trainingGoal, workoutPresentation } from "../utils/dashboardMetrics";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const display = (value) => value == null || !Number.isFinite(Number(value)) ? "—" : number.format(Number(value));
const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

function CardHeading({ id, title, to, label }) {
  return <div className="summary-card__heading"><h2 id={id}>{title}</h2>{to && <Link to={to} className="summary-chevron" aria-label={label || `View ${title}`}><ChevronRight size={17} aria-hidden="true" /></Link>}</div>;
}

function DailyGoals({ extras, training, plan }) {
  const goals = [
    { label: "Energy intake", value: extras.nutrition?.totals?.calories ?? null, target: extras.nutrition?.targets?.calories ?? null, unit: "kcal", color: "var(--color-energy)" },
    { label: "Training", value: training.value, target: training.target, unit: "workout", color: "var(--color-training)" },
    { label: "Protein", value: extras.nutrition?.totals?.proteinGrams ?? null, target: extras.nutrition?.targets?.proteinGrams ?? null, unit: "g", color: "var(--color-protein)" },
  ];
  return <section className="summary-card summary-card--goals" aria-labelledby="summary-goals-title">
    <div className="summary-card__heading"><h2 id="summary-goals-title">Daily Goals</h2>
      <details className="summary-goals__info"><summary aria-label="About daily goals"><Info size={18} aria-hidden="true" /></summary>
        <p>Energy is food intake. Training tracks today’s scheduled workout, and protein uses your diary target. Progress stops at 100%; the numbers show actual intake.</p>
      </details>
    </div>
    <div className="summary-goals__body"><ActivityRings goals={goals} /><div className="summary-goals__metrics">
      {goals.map((goal, index) => {
        const progress = progressFor(goal.value, goal.target);
        const pending = index !== 1 && extras.loading;
        const failed = index !== 1 && extras.nutritionError;
        const note = pending ? "Loading…" : failed ? "Unavailable" : index === 1
          ? training.completed ? "Completed today" : plan?.isRestDay ? "Rest day" : progress.target ? "Scheduled today" : "No scheduled goal"
          : progress.target ? progress.overTarget ? `${display(progress.value - progress.target)} ${goal.unit} over target` : null : "Set a target";
        return <div className={`summary-ring-metric${progress.overTarget && index === 0 ? " is-over" : ""}`} key={goal.label} style={{ "--metric-color": goal.color }}>
          <p className="summary-ring-metric__label">{goal.label}</p>
          <p className="summary-ring-metric__value numeric">{pending || failed ? "—" : display(progress.value)}{progress.target !== null && <span>/{display(progress.target)}</span>}<small> {goal.unit}</small></p>
          {note && (index !== 1 && !progress.target && !pending && !failed
            ? <Link className="summary-ring-metric__setup" to="/diet">{note}<ChevronRight size={11} aria-hidden="true" /></Link>
            : <p className="summary-ring-metric__status">{note}</p>)}
        </div>;
      })}
    </div></div>
  </section>;
}

function TrainingCard({ data }) {
  const presentation = workoutPresentation(data);
  const groups = Array.isArray(data.plan?.muscleGroups) ? data.plan.muscleGroups.join(", ") : data.plan?.muscleGroups;
  const ActionIcon = presentation.emptyPlan ? Pencil : presentation.path.includes("/workout/log") ? Play : ArrowRight;
  return <section className="summary-card summary-card--training" aria-labelledby="summary-training-title">
    <img src="/assets/photos/gym.webp" alt="" className="summary-training__image" />
    <div className="summary-training__content"><div className="summary-training__top"><p>Today’s Workout</p><Dumbbell size={22} aria-hidden="true" /></div>
      <div className="summary-training__bottom"><div><p className="summary-training__plan">{data.plan?.splitName || (data.active ? "Session in progress" : "Your training")}</p>
        <h2 id="summary-training-title">{data.action.title}</h2>
        <p className="summary-training__detail">{presentation.emptyPlan ? "No exercises added yet" : data.plan?.isRestDay ? "Time to recover" : data.active ? "Your saved session is ready" : data.plan ? `${presentation.exerciseCount} ${presentation.exerciseCount === 1 ? "exercise" : "exercises"}${groups ? ` · ${groups}` : ""}` : data.split ? "Choose another training day" : "Build a routine that fits you"}</p>
      </div><Link to={presentation.path} className="summary-training__action" aria-label={presentation.label} title={presentation.label}><ActionIcon size={22} fill={ActionIcon === Play ? "currentColor" : "none"} aria-hidden="true" /></Link></div>
      {presentation.emptyPlan && <div className="summary-training__empty-actions"><Link to="/splits">Add exercises <ChevronRight size={14} aria-hidden="true" /></Link><Link to={data.action.path}>Start an empty session</Link></div>}
    </div>
  </section>;
}

function NutritionCard({ extras, onRetry }) {
  const calories = progressFor(extras.nutrition?.totals?.calories ?? null, extras.nutrition?.targets?.calories ?? null);
  const macros = [["proteinGrams", "Protein", "var(--color-protein)"], ["carbsGrams", "Carbs", "var(--color-training)"], ["fatGrams", "Fat", "var(--color-energy)"]];
  return <section className="summary-card summary-card--metric" aria-labelledby="summary-nutrition-title">
    <CardHeading id="summary-nutrition-title" title="Nutrition" to="/diet" label="Open food diary" />
    <p className="summary-card__period">Today</p>
    {extras.loading ? <div role="status" aria-label="Loading nutrition" className="skeleton summary-metric-skeleton" /> : extras.nutritionError ? <div className="summary-card__empty" role="alert">Couldn’t load nutrition.<button onClick={onRetry} type="button" className="summary-inline-action">Retry</button></div> : <>
      <p className="summary-number summary-number--energy numeric">{display(calories.value)}<small> kcal</small></p>
      <p className={`summary-card__caption${calories.overTarget ? " is-over" : ""}`}>{calories.target ? `${display(Math.abs(calories.target - (calories.value ?? 0)))} ${calories.overTarget ? "over" : "remaining"}` : extras.nutrition?.entries?.length ? "Energy logged" : "No meals logged"}</p>
      {calories.target ? <p className="summary-card__caption">of {display(calories.target)} kcal</p> : <Link className="summary-inline-action" to="/diet">Set daily targets</Link>}
      <div className="summary-mini-macros" aria-label="Macronutrients">{macros.map(([key, label, color]) => {
        const progress = progressFor(extras.nutrition?.totals?.[key] ?? null, extras.nutrition?.targets?.[key] ?? null);
        return <div key={key} title={`${label}: ${display(progress.value)}${progress.target ? ` of ${display(progress.target)}` : ""} g`}>
          <span style={{ color }}>{label}</span><strong className="numeric">{display(progress.value)}<small> g</small></strong>
          <span className="summary-mini-macros__track"><i style={{ width: `${progress.ratio * 100}%`, background: color }} /></span>
        </div>;
      })}</div>
    </>}
  </section>;
}

function WeeklyCard({ data, today }) {
  const monday = new Date(today); monday.setHours(0, 0, 0, 0); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const completed = data.sessions.filter((session) => session.status === "COMPLETED");
  return <section className="summary-card summary-card--metric" aria-labelledby="summary-weekly-title">
    <CardHeading id="summary-weekly-title" title="Workouts" to="/workout/history" /><p className="summary-card__period">This week</p>
    <p className="summary-number numeric">{completed.length}</p>
    <p className="summary-card__caption">{data.dashboard.streak?.current > 0 ? `${data.dashboard.streak.current} day streak` : "Build your consistency"}</p>
    <div className="summary-weekly__days" aria-label="Completed workouts this week">{weekdays.map((weekday, index) => {
      const day = new Date(monday); day.setDate(monday.getDate() + index);
      const done = completed.some((session) => new Date(session.endTime || session.startTime).toDateString() === day.toDateString());
      const plan = data.split?.days?.find((item) => item.dayOfWeek === weekday.toUpperCase());
      const state = done ? "Completed" : day > today ? "Upcoming" : plan?.isRestDay ? "Rest" : "No completed workout";
      return <div key={weekday} className="summary-weekly__day" aria-label={`${weekday}: ${state}`} title={`${formatDate(day)}: ${state}`}><span className={`summary-weekly__mark${done ? " is-complete" : ""}${day.toDateString() === today.toDateString() ? " is-today" : ""}`}>{done ? <Check size={12} aria-hidden="true" /> : null}</span><small>{weekday.slice(0, 1)}</small></div>;
    })}</div>
  </section>;
}

function ProgressCards({ data, extras, measurements }) {
  const volumes = weekdays.map((day) => {
    const value = data.dashboard.weeklyVolume?.[day];
    return value == null || !Number.isFinite(Number(value)) ? null : Math.max(0, Number(value));
  });
  const total = volumes.some((value) => value === null) ? null : volumes.reduce((sum, value) => sum + value, 0);
  const max = Math.max(1, ...volumes.map((value) => value || 0));
  return <>
    <section className="summary-card summary-card--metric" aria-labelledby="summary-records-title"><CardHeading id="summary-records-title" title="Records" to="/progress" />
      <Trophy className="summary-records__icon" size={26} strokeWidth={1.6} aria-hidden="true" />
      <p className="summary-number numeric">{extras.loading || extras.recordsError ? "—" : display(extras.records?.length)}</p>
      <p className="summary-card__caption">{extras.loading ? "Loading…" : extras.recordsError ? "Records unavailable" : extras.records?.length ? "Personal bests" : "Your first best is ahead"}</p>
      {extras.records?.length > 0 && <p className="summary-card__caption">{extras.records[0].exerciseName || "Exercise"}</p>}
    </section>
    <section className="summary-card summary-card--metric" aria-labelledby="summary-volume-title"><CardHeading id="summary-volume-title" title="Volume" to="/progress" /><p className="summary-card__period">Last 7 days</p>
      <p className="summary-number numeric">{total === null ? "—" : display(measurements.weight(total))}<small> {measurements.unit}</small></p>
      <div className="summary-volume-chart" role="img" aria-label={`Logged volume: ${weekdays.map((day, i) => `${day} ${volumes[i] === null ? "unavailable" : measurements.format(volumes[i], 0)}`).join(", ")}`}>
        {weekdays.map((day, index) => <div key={day}><span className="summary-volume-chart__track"><i style={{ height: `${(volumes[index] || 0) / max * 100}%` }} /></span><small>{day.slice(0, 1)}</small></div>)}
      </div>
      <p className="summary-card__caption">{total === null ? "Volume unavailable" : total === 0 ? "Log sets to begin" : `${display(data.dashboard.totalWorkouts)} all-time workouts`}</p>
    </section>
  </>;
}

function RecentCard({ sessions, measurements }) {
  const recent = sessions.filter((session) => session.status === "COMPLETED").sort((a, b) => new Date(b.startTime) - new Date(a.startTime)).slice(0, 3);
  return <section className="summary-card summary-card--recent" aria-labelledby="summary-recent-title"><CardHeading id="summary-recent-title" title="Recent Sessions" to="/workout/history" />
    {recent.length ? <div>{recent.map((session) => {
      const minutes = session.endTime && session.startTime ? Math.round((new Date(session.endTime) - new Date(session.startTime)) / 60000) : null;
      return <Link to="/workout/history" className="summary-recent__row" key={session.id}><span className="summary-recent__icon"><Dumbbell size={20} aria-hidden="true" /></span><span className="summary-recent__text"><strong>{session.splitDayLabel || "Freestyle Workout"}</strong><small>{formatDate(session.endTime || session.startTime)}{Number.isFinite(minutes) && minutes >= 0 ? ` · ${minutes} min` : ""}{session.totalVolumeKg != null ? ` · ${measurements.format(session.totalVolumeKg, 0)}` : ""}</small></span><ChevronRight size={17} aria-hidden="true" /></Link>;
    })}</div> : <Link to="/workout/history" className="summary-recent__empty"><span className="summary-recent__icon"><Dumbbell size={22} aria-hidden="true" /></span><span><strong>Your sessions belong here</strong><small>Complete a workout to start your history.</small></span><ChevronRight size={17} aria-hidden="true" /></Link>}
  </section>;
}

export default function SummaryContent({ data, loading, error, extras, layout, onLayoutChange, onRefresh, onRetryNutrition, coachAvailable, measurements, today = new Date() }) {
  const [customize, setCustomize] = useState(false);
  const training = data && trainingGoal(data.plan, data.sessions, today);
  const cards = {
    weekly: data && <WeeklyCard data={data} today={today} />,
    nutrition: <NutritionCard extras={extras} onRetry={onRetryNutrition} />,
    progress: data && <ProgressCards data={data} extras={extras} measurements={measurements} />,
    recent: data && <RecentCard sessions={data.sessions} measurements={measurements} />,
    coach: <section className="summary-card summary-card--coach"><Link to="/ai-coach"><Sparkles size={21} aria-hidden="true" /><span><strong>Ask your AI Coach</strong><small>Make sense of your training.</small></span><ChevronRight size={17} aria-hidden="true" /></Link></section>,
  };
  const visible = layout.filter((item) => item.visible && (item.id !== "coach" || coachAvailable));
  const renderCard = ({ id }) => id === "progress" ? <ProgressCards key={id} data={data} extras={extras} measurements={measurements} /> : <div className={`summary-grid__item summary-grid__item--${id}`} key={id}>{cards[id]}</div>;
  // Keep the essential training card after the leading compact cards, even when optional cards are hidden.
  const leadingCount = visible[0] && ["nutrition", "weekly"].includes(visible[0].id) ? (visible[1] && ["nutrition", "weekly"].includes(visible[1].id) ? 2 : 1) : 0;
  return <main className="summary-page text-ink">
    <div className="summary-page__date-row"><p>{today.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</p><button type="button" className="summary-refresh" onClick={onRefresh} disabled={loading || extras.loading} aria-label="Refresh Summary"><RefreshCw size={16} aria-hidden="true" /></button></div>
    {loading && <Skeleton label="Loading Summary" />}
    {error && <div className="summary-card summary-card__error" role="alert"><p>{error}</p><button type="button" onClick={onRefresh} className="summary-inline-action">Try again</button></div>}
    {data && <><div className="summary-grid"><DailyGoals extras={extras} training={training} plan={data.plan} />
      {visible.slice(0, leadingCount).map(renderCard)}<TrainingCard data={data} />{visible.slice(leadingCount).map(renderCard)}
    </div><div className="summary-page__footer"><button type="button" onClick={() => setCustomize(true)} className="summary-edit"><Pencil size={14} aria-hidden="true" />Edit Summary</button></div></>}
    {customize && <CustomizeSummary layout={layout} onChange={onLayoutChange} onClose={() => setCustomize(false)} coachAvailable={coachAvailable} />}
  </main>;
}
