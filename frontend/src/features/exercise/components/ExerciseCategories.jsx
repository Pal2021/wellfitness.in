import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import ExercisePhoto from './ExercisePhoto';
import { exerciseCategories } from '../utils/exerciseCategories';

export default function ExerciseCategories({ exercises, onSelect, compact = false }) {
  const categories = exerciseCategories(exercises);
  return <div className={`training-categories${compact ? ' training-categories--compact' : ''}`}>
    {(compact ? categories.slice(0, 4) : categories).map(({ key, name, exercises: items }) => {
      const content = <><ExercisePhoto exercise={items[0]} className="training-category__image" /><span className="training-category__caption"><strong>{name}</strong><small>{items.length} {items.length === 1 ? 'exercise' : 'exercises'}</small></span><ChevronRight size={17} aria-hidden="true" /></>;
      return onSelect ? <button type="button" className="training-category" key={key} onClick={() => onSelect(key)} aria-label={`Browse ${name}`}>{content}</button>
        : <Link className="training-category" key={key} to={`/exercises?muscleGroup=${encodeURIComponent(key)}`}>{content}</Link>;
    })}
  </div>;
}
