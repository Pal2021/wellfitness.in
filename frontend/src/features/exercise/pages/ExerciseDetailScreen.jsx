import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BarChart3, Heart, Share2 } from 'lucide-react';
import ExercisePhoto from '../components/ExercisePhoto';
import { readable } from '../utils/exerciseCategories';
import * as exerciseService from '../services/exerciseService';
import '../../workout/styles/training.css';

export default function ExerciseDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const cachedExercise = location.state?.exercise;
  const [exercise, setExercise] = useState(cachedExercise?.id === id ? cachedExercise : null);
  const [loading, setLoading] = useState(!exercise);
  const [error, setError] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const loadExerciseDetail = useCallback(async () => {
    try {
      setLoading(true); setError('');
      setExercise(cachedExercise?.id === id ? cachedExercise : await exerciseService.fetchExerciseById(id));
    } catch (requestError) { setError(requestError.message || 'Failed to load exercise details'); }
    finally { setLoading(false); }
  }, [cachedExercise, id]);
  useEffect(() => { loadExerciseDetail(); }, [loadExerciseDetail]);
  const handleShare = async () => {
    try {
      if (navigator.share) await navigator.share({ title: exercise.name, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setShareMessage('Link copied to clipboard'); }
    } catch (shareError) { if (shareError.name !== 'AbortError') setShareMessage('Could not share this exercise'); }
  };
  return <main className="training-page exercise-detail">
    {loading && <div className="training-empty" role="status">Loading exercise…</div>}
    {!loading && error && <div className="training-empty" role="alert"><p>{error}</p><button type="button" onClick={loadExerciseDetail} className="app-button app-button--secondary">Try again</button></div>}
    {!loading && !error && !exercise && <div className="training-empty"><h2>Exercise unavailable</h2><button type="button" className="app-button app-button--secondary" onClick={() => navigate('/exercises')}>Back to library</button></div>}
    {!loading && !error && exercise && <>
      <section className="exercise-detail__hero"><ExercisePhoto exercise={exercise} loading="eager" className="exercise-detail__image" />
        <div className="exercise-detail__overview"><p className="training-caption">{exercise.userId ? 'Custom exercise' : 'Exercise library'}</p><h1 className="type-large-title">{exercise.name}</h1><p className="exercise-detail__muscle">{readable(exercise.muscleGroup || 'Muscle group not specified')}</p>
          <div className="exercise-detail__tags">{[exercise.equipment, exercise.difficulty, exercise.isCompound ? 'Compound' : null].filter(Boolean).map((tag) => <span key={tag}>{readable(tag)}</span>)}</div>
          <div className="exercise-detail__actions"><button type="button" onClick={() => navigate(`/workout/log?exerciseId=${exercise.id}`)} className="app-button app-button--primary">Add to workout<ArrowRight size={17} aria-hidden="true" /></button><button type="button" onClick={() => navigate(`/progress?exerciseId=${exercise.id}`)} className="training-icon-button" aria-label="View exercise progress"><BarChart3 size={21} /></button><button type="button" onClick={() => setIsFavorite((value) => !value)} aria-label={isFavorite ? 'Remove favorite' : 'Mark favorite'} aria-pressed={isFavorite} className="training-icon-button"><Heart size={21} fill={isFavorite ? 'currentColor' : 'none'} /></button><button type="button" onClick={handleShare} aria-label="Share exercise" className="training-icon-button"><Share2 size={20} /></button></div>
          {shareMessage && <p role="status" className="training-caption">{shareMessage}</p>}
        </div>
      </section>
      <div className="exercise-detail__sections"><section className="training-section"><div className="training-section__heading"><h2>About This Exercise</h2></div><dl className="training-facts"><div><dt>Primary muscle</dt><dd>{readable(exercise.muscleGroup || 'Not specified')}</dd></div>{exercise.secondaryMuscles && <div><dt>Also works</dt><dd>{exercise.secondaryMuscles}</dd></div>}{exercise.equipment && <div><dt>Equipment</dt><dd>{readable(exercise.equipment)}</dd></div>}</dl></section>
        <section className="training-section"><div className="training-section__heading"><h2>How to Perform</h2></div><div className="training-surface exercise-detail__instructions"><p>{exercise.instructions || 'No instructions have been added for this exercise yet.'}</p></div></section></div>
      {exercise.videoUrl && <section className="training-section"><div className="training-section__heading"><h2>Demonstration</h2></div><video src={exercise.videoUrl} controls className="exercise-detail__video" controlsList="nodownload" /></section>}
    </>}
  </main>;
}
