import { ChevronRight } from "lucide-react";
import ExercisePhoto from "./ExercisePhoto";
import { readable } from '../utils/exerciseCategories';
export default function ExerciseCard({ exercise, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(exercise)}
      className="exercise-result"
      aria-label={`View ${exercise.name} details`}
    >
      <ExercisePhoto
        exercise={exercise}
        thumbnail
        className="exercise-result__image"
      />
      <span className="min-w-0 flex-1">
        <strong className="block text-sm font-semibold text-ink">
          {exercise.name}
        </strong>
        <span className="mt-1 block text-xs text-muted">
          {[exercise.muscleGroup, exercise.equipment, exercise.difficulty]
            .filter(Boolean)
            .map(readable)
            .join(" · ")}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}
