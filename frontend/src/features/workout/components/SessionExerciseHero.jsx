import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Dumbbell } from 'lucide-react';
import { getExerciseImage } from '../../exercise/utils/exerciseImage';
import { readable } from '../../exercise/utils/exerciseCategories';

export default function SessionExerciseHero({ exercise, index, total }) {
  const [failed, setFailed] = useState(false);
  const image = getExerciseImage(exercise);
  return <section className={`session-exercise${image && !failed ? '' : ' session-exercise--compact'}`}>
    {image && !failed ? <img src={image} alt={`${exercise.name} demonstration`} width="800" height="600" decoding="async" onError={() => setFailed(true)} /> : <Dumbbell className="session-exercise__fallback" size={32} aria-hidden="true" />}
    <div className="session-exercise__caption"><span>Exercise {index + 1} of {total}</span><div><div><h2>{exercise.name}</h2><p>{[exercise.muscleGroup, exercise.equipment].filter(Boolean).map(readable).join(' · ') || 'Strength training'}</p></div><Link to={`/exercises/${exercise.id}`} className="session-icon-button" aria-label={`View ${exercise.name} instructions and details`}><ChevronRight size={22} /></Link></div></div>
  </section>;
}
