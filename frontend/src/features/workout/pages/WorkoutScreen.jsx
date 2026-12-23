import { useEffect, useState, createElement } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarDays, Check, ChevronRight, History, ChartNoAxesCombined, Plus } from 'lucide-react';
import useTrainingOverview from '../../../common/hooks/useTrainingOverview';
import Skeleton from '../../../common/components/Skeleton';
import { getExercises } from '../../../services/apiClient';
import TrainingHero from '../components/TrainingHero';
import ExerciseCategories from '../../exercise/components/ExerciseCategories';
import { workoutPresentation } from '../../dashboard/utils/dashboardMetrics';
import '../styles/training.css';

const tools = [
  { label: 'Training plan', detail: 'Your schedule and exercises', path: '/splits', icon: CalendarDays },
  { label: 'Exercise library', detail: 'Browse movements', path: '/exercises', icon: BookOpen },
  { label: 'Workout history', detail: 'Every saved session', path: '/workout/history', icon: History },
  { label: 'Progress', detail: 'Follow your lifts', path: '/progress', icon: ChartNoAxesCombined },
];
const weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function WeeklySchedule({ data }) {
  const today = new Date();
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return <section className="training-section training-calendar-section" aria-labelledby="workout-week-title">
    <div className="training-section__heading"><h2 id="workout-week-title">This Week</h2><Link to="/splits" aria-label="View training plan"><ChevronRight size={20} /></Link></div>
    <div className="training-calendar">{weekdays.map((weekday, i) => {
      const date = new Date(monday); date.setDate(monday.getDate() + i);
      const plan = data.split?.days?.find((day) => day.dayOfWeek === weekday);
      const current = date.toDateString() === today.toDateString();
      const completed = data.sessions.some((session) => session.status === 'COMPLETED' && new Date(session.endTime || session.startTime).toDateString() === date.toDateString());
      return <Link to="/splits" key={weekday} className={`training-calendar__day${current ? ' is-today' : ''}${completed ? ' is-completed' : ''}`} aria-label={`${weekday}, ${date.getDate()}: ${completed ? 'Completed. ' : ''}${plan?.isRestDay ? 'Rest day' : plan?.label || 'No schedule'}`} aria-current={current ? 'date' : undefined}>
        <small>{weekday.slice(0, 1) + weekday.slice(1).toLowerCase()}</small><span className="training-calendar__date">{completed ? <Check size={18} aria-hidden="true" /> : date.getDate()}</span><span className="training-calendar__name">{plan?.isRestDay ? 'Rest' : plan?.label || '—'}</span>
      </Link>;
    })}</div>
    {data.split?.name && <p className="training-caption training-calendar__plan">{data.split.name}</p>}
  </section>;
}

export default function WorkoutScreen() {
  const { data, error, loading, refresh } = useTrainingOverview();
  const [exercises, setExercises] = useState([]);
  const [categoryError, setCategoryError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getExercises().then((response) => { if (!cancelled) setExercises(response.data?.data || []); })
      .catch(() => { if (!cancelled) setCategoryError(true); });
    return () => { cancelled = true; };
  }, []);
  const presentation = data && workoutPresentation(data);
  const plan = data?.plan;
  const detail = data?.active ? 'Your saved session is ready to continue' : presentation?.emptyPlan ? 'No exercises added yet' : plan?.isRestDay ? 'Make room for recovery' : plan ? [presentation.exerciseCount != null ? `${presentation.exerciseCount} exercises` : null, plan.muscleGroups].filter(Boolean).join(' · ') : 'Choose a plan or train freestyle';
  return <main className="training-page">
    <div className="training-section__heading"><h2>Your Training</h2><Link to="/splits" className="training-text-action">Edit plan</Link></div>
    {loading && <Skeleton label="Loading your training" />}
    {error && <div className="training-empty" role="alert"><p>{error}</p><button type="button" className="app-button app-button--secondary" onClick={refresh}>Try again</button></div>}
    {data && <div className="training-overview-grid"><TrainingHero title={data.action.title} planName={plan?.splitName} detail={detail}
      status={data.active ? 'Workout in progress' : data.action.path === '/workout/history' ? 'Completed today' : plan?.isRestDay ? 'Rest day' : 'Today’s workout'}
      action={{ ...presentation, kind: presentation.emptyPlan ? 'edit' : presentation.path.includes('/workout/log') ? 'start' : 'view' }}
      emptyAction={presentation.emptyPlan ? { path: data.action.path, label: 'Start an empty session' } : undefined} /><WeeklySchedule data={data} /></div>}
    <section className="training-section" aria-labelledby="workout-explore-title"><div className="training-section__heading"><h2 id="workout-explore-title">Explore Exercises</h2><Link to="/exercises" aria-label="View all exercises"><ChevronRight size={20} /></Link></div>
      {exercises.length ? <ExerciseCategories exercises={exercises} compact /> : <Link className="training-empty training-empty--link" to="/exercises">{categoryError ? 'Open the exercise library' : 'Find your next movement'}<ChevronRight size={20} /></Link>}
    </section>
    <section className="training-section" aria-labelledby="workout-tools-title"><div className="training-section__heading"><h2 id="workout-tools-title">Training Tools</h2></div><div className="training-grouped-list">{tools.map(({ label, detail: description, path, icon }) => <Link to={path} key={path} className="training-tool">{createElement(icon, { size: 21, 'aria-hidden': true })}<span><strong>{label}</strong><small>{description}</small></span><ChevronRight size={18} aria-hidden="true" /></Link>)}</div></section>
    <Link to="/workout/log" className="training-freestyle"><Plus size={18} aria-hidden="true" /> Start a freestyle workout</Link>
  </main>;
}
