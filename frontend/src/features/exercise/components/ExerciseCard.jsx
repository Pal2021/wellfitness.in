import { ChevronRight } from "lucide-react";
import ExercisePhoto from "./ExercisePhoto";
export default function ExerciseCard({ exercise, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(exercise)}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel p-3 text-left hover:border-brand"
      aria-label={`View ${exercise.name} details`}
    >
      <ExercisePhoto
        exercise={exercise}
        thumbnail
        className="h-16 w-16 shrink-0 overflow-hidden rounded-lg"
      />
      <span className="min-w-0 flex-1">
        <strong className="block text-sm font-semibold text-ink">
          {exercise.name}
        </strong>
        <span className="mt-1 block text-xs text-muted">
          {[exercise.muscleGroup, exercise.equipment, exercise.difficulty]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}
