import { Pencil } from "lucide-react";
const macros = [
  ["proteinGrams", "Protein", "bg-sky-400"],
  ["carbsGrams", "Carbs", "bg-violet-400"],
  ["fatGrams", "Fat", "bg-rose-400"],
];
const percent = (value, target) =>
  target > 0
    ? Math.max(0, Math.min(100, (Number(value) / Number(target)) * 100))
    : 0;
export default function DietOverview({ totals, targets, onEditTargets }) {
  const calories = Number(totals?.calories) || 0;
  const target = Number(targets?.calories) || 0;
  return (
    <section
      aria-labelledby="diet-overview-title"
      className="rounded-xl border border-line bg-panel p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="diet-overview-title" className="text-lg font-semibold">
            Daily overview
          </h2>
          <p className="metric mt-4 text-3xl font-semibold">
            {calories.toLocaleString()}
            <span className="text-sm text-muted"> kcal logged</span>
          </p>
        </div>
        <button
          onClick={onEditTargets}
          className="app-button app-button--outline app-button--sm"
        >
          <Pencil size={14} />
          {target ? "Edit targets" : "Set nutrition targets"}
        </button>
      </div>
      {target > 0 ? (
        <>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-elevated"
            role="progressbar"
            aria-label="Calories logged against target"
            aria-valuemin={0}
            aria-valuemax={target}
            aria-valuenow={Math.min(calories, target)}
            aria-valuetext={`${calories} of ${target} kcal`}
          >
            <div
              className="h-full bg-brand"
              style={{ width: `${percent(calories, target)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {calories > target
              ? `${(calories - target).toLocaleString()} kcal above target`
              : `${(target - calories).toLocaleString()} kcal remaining`}{" "}
            · {target.toLocaleString()} kcal target
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Set daily targets to track your progress. You can log food anytime.
        </p>
      )}
      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-4">
        {macros.map(([key, label, color]) => {
          const value = Number(totals?.[key]) || 0;
          const target = Number(targets?.[key]) || 0;
          return (
            <div key={key}>
              <p className="text-xs text-muted">{label}</p>
              <strong className="numeric mt-2 block text-base font-semibold">
                {value.toFixed(1)} g
              </strong>
              {target > 0 && (
                <>
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-elevated">
                    <div
                      className={`h-full ${color}`}
                      style={{ width: `${percent(value, target)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted">of {target} g</p>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
