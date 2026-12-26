import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Moon, Plus, Repeat2, Sparkles } from 'lucide-react';
import { getActiveWorkout } from '../../../services/apiClient';
import SplitExerciseCard from '../components/SplitExerciseCard';
import SplitRestTimer from '../components/SplitRestTimer';
import ChangeSplitModal from '../components/ChangeSplitModal';
import SelectExerciseModal from '../components/SelectExerciseModal';
import * as splitService from '../services/splitService';
import { orderWeekdays } from '../../../common/utils/weekdayOrder';

import TrainingHero from '../../workout/components/TrainingHero';
import '../../workout/styles/training.css';


function chooseDay(days, selectedId) {
  if (days.some((day) => day.id === selectedId)) return selectedId;
  const weekday = new Date().toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  return (days.find((day) => day.dayOfWeek === weekday)
    || days.find((day) => !day.isRestDay)
    || days[0])?.id || '';
}

function trainingDayName(day) {
  return day?.label?.trim() || (day?.dayOfWeek
    ? day.dayOfWeek[0] + day.dayOfWeek.slice(1).toLowerCase()
    : day?.isRestDay ? 'Rest' : 'Workout');
}

export default function SplitScreen() {
  const navigate = useNavigate();
  const [activeSplit, setActiveSplit] = useState(null);
  const [activeWorkout, setActiveWorkout] = useState(null);
  const [selectedDayId, setSelectedDayId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [removingId, setRemovingId] = useState('');
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [showAddExerciseModal, setShowAddExerciseModal] = useState(false);

  const loadSplit = useCallback(async () => {
    try {
      setError('');
      const [splitData, workoutResponse] = await Promise.all([
        splitService.getActiveUserSplit(),
        getActiveWorkout().catch(() => null),
      ]);
      const days = orderWeekdays(splitData?.days);
      setActiveSplit(splitData ? { ...splitData, days } : null);
      setActiveWorkout(workoutResponse?.data?.data || null);
      setSelectedDayId((current) => chooseDay(days, current));
    } catch (requestError) {
      setError(requestError.message || 'Could not load your split.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSplit(); }, [loadSplit]);

  const retry = () => {
    setLoading(true);
    loadSplit();
  };

  const days = activeSplit?.days || [];
  const currentDay = days.find((day) => day.id === selectedDayId) || days[0] || null;
  const workoutDays = days.filter((day) => !day.isRestDay).length;
  const exercises = currentDay?.exercises || [];
  const plannedSets = exercises.reduce((total, item) => total + (Number(item.defaultSets) || 3), 0);
  const startPath = activeWorkout ? '/workout/log' : `/workout/log?splitDayId=${currentDay?.id}`;

  const removeExercise = async (item) => {
    const exerciseId = item.exerciseId || item.exercise?.id;
    if (!activeSplit || !currentDay || !exerciseId) return;
    try {
      setActionError('');
      setRemovingId(exerciseId);
      await splitService.removeExerciseFromSplitDay(activeSplit.id, currentDay.id, exerciseId);
      await loadSplit();
    } catch (requestError) {
      setActionError(requestError.message || 'Could not remove this exercise.');
    } finally {
      setRemovingId('');
    }
  };

  return <main className="training-page split-page">
    {loading && <div className="training-empty" role="status">Loading your plan…</div>}
    {!loading && error && <div className="training-empty" role="alert"><p>{error}</p><button type="button" onClick={retry} className="app-button app-button--secondary">Try again</button></div>}
    {!loading && !error && !activeSplit && <section className="training-empty"><Sparkles size={30} aria-hidden="true" /><h2>Your week. Your plan.</h2><p>Choose a starting point and make it yours.</p><button type="button" onClick={() => setShowChangeModal(true)} className="app-button app-button--primary">Browse templates<ArrowRight size={17} aria-hidden="true" /></button></section>}
    {!loading && !error && activeSplit && <>
      <section className="split-plan-header"><div><span className="split-active"><Check size={13} aria-hidden="true" /> Active Plan</span><h2>{activeSplit.name || 'Custom Split'}</h2><p>{workoutDays} training days · {days.length - workoutDays} rest days</p></div><button type="button" className="training-icon-button" onClick={() => setShowChangeModal(true)} aria-label="Change training split"><Repeat2 size={21} /></button></section>
      {days.length === 0 ? <div className="training-empty"><p>This plan has no days yet.</p><button type="button" onClick={() => setShowChangeModal(true)} className="app-button app-button--secondary">Choose a template</button></div> : <>
        <section className="training-section"><div className="training-section__heading"><h2>Your Week</h2><span className="training-caption">Choose a day</span></div>
          <div className="split-day-selector" aria-label="Choose training day">{days.map((day, index) => <button key={day.id || index} type="button" onClick={() => setSelectedDayId(day.id)} aria-pressed={day.id === currentDay?.id} aria-label={`${day.dayOfWeek}: ${trainingDayName(day)}`}><small>{day.dayOfWeek?.slice(0,1) + day.dayOfWeek?.slice(1).toLowerCase()}</small><span>{day.isRestDay ? <Moon size={17} aria-hidden="true" /> : index + 1}</span><strong>{trainingDayName(day)}</strong></button>)}</div>
        </section>
        {currentDay && <div className="split-workspace"><div>
          {currentDay.isRestDay ? <section className="training-surface training-rest"><Moon size={30} aria-hidden="true" /><h2>Rest & Recover</h2><p>Give your body time to recover.</p>{activeWorkout && <button type="button" onClick={() => navigate('/workout/log')} className="app-button app-button--secondary">Resume active workout</button>}</section> : <TrainingHero title={trainingDayName(currentDay)} planName={activeSplit.name} status={activeWorkout ? 'Workout in progress' : currentDay.dayOfWeek} detail={`${exercises.length} exercises · ${plannedSets} planned sets${currentDay.muscleGroups ? ` · ${currentDay.muscleGroups}` : ''}`} action={activeWorkout ? { path: startPath, label: 'Resume workout', kind: 'start' } : exercises.length ? { path: startPath, label: 'Start this workout', kind: 'start' } : { onClick: () => setShowAddExerciseModal(true), label: 'Add exercises to this day', kind: 'edit' }} emptyAction={!activeWorkout && !exercises.length ? { path: startPath, label: 'Start an empty session' } : undefined} />}
          {activeWorkout && activeWorkout.splitDayId !== currentDay.id && <p className="training-caption split-session-note">Another workout is in progress. Resume it before starting this day.</p>}
          <div className="training-rest-timer"><SplitRestTimer /></div>
        </div>
        {!currentDay.isRestDay && <section className="training-section split-exercises" aria-labelledby="split-exercises-title"><div className="training-section__heading"><h2 id="split-exercises-title">Exercises</h2><button type="button" className="training-icon-button" onClick={() => setShowAddExerciseModal(true)} aria-label="Add exercise to training day"><Plus size={21} /></button></div>
          {actionError && <p role="alert" className="training-error">{actionError}</p>}
          {exercises.length === 0 ? <div className="training-empty"><h3>Build this day</h3><p>Add your first exercise to get started.</p><button type="button" onClick={() => setShowAddExerciseModal(true)} className="app-button app-button--secondary"><Plus size={18} aria-hidden="true" />Add exercise</button></div> : <div className="training-grouped-list">{exercises.map((item, index) => <SplitExerciseCard key={item.id || `${item.exerciseId}-${index}`} exercise={item} index={index + 1} onPlay={() => navigate(activeWorkout ? `/workout/log?exerciseId=${item.exerciseId || item.exercise?.id}` : `/workout/log?splitDayId=${currentDay.id}&exerciseId=${item.exerciseId || item.exercise?.id}`)} onDelete={removeExercise} busy={Boolean(removingId)} />)}</div>}
        </section>}
        </div>}
      </>}
    </>}
    {showChangeModal && <ChangeSplitModal onClose={() => setShowChangeModal(false)} onSplitChanged={async () => { setSelectedDayId(''); await loadSplit(); }} currentSplitName={activeSplit?.name} />}
    {showAddExerciseModal && currentDay && <SelectExerciseModal onClose={() => setShowAddExerciseModal(false)} onExerciseAdded={loadSplit} splitId={activeSplit.id} dayId={currentDay.id} excludedExerciseIds={exercises.map((item) => item.exerciseId || item.exercise?.id)} />}
  </main>;
}
