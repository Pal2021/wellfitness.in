import { Apple, ChevronRight, Flame } from 'lucide-react';
import { progressPercent } from '../utils/nutritionPresentation';

const macros = [['proteinGrams', 'Protein', 'protein'], ['carbsGrams', 'Carbs', 'carbs'], ['fatGrams', 'Fat', 'fat']];
export default function DietOverview({ totals, targets, onEditTargets }) {
  const calories = Number(totals?.calories) || 0;
  const target = Number(targets?.calories) || 0;
  const difference = target - calories;
  return <section className="nutrition-overview" aria-label="Daily nutrition">
    <article className="nutrition-energy nutrition-surface">
      <header className="nutrition-card-heading"><h2><Flame size={18} aria-hidden="true" />Dietary energy</h2><button type="button" className="nutrition-text-action" onClick={onEditTargets} aria-label={target ? 'Edit nutrition targets' : 'Set nutrition targets'}>Targets<ChevronRight size={16} aria-hidden="true" /></button></header>
      <p className="nutrition-large-value">{calories.toLocaleString()}<span>kcal</span></p><p className="nutrition-caption">Consumed</p>
      <div className="nutrition-progress" role="progressbar" aria-label="Calorie intake" aria-valuemin={0} aria-valuemax={target || 100} aria-valuenow={target ? Math.min(calories, target) : 0} aria-valuetext={target ? `${calories} of ${target} kcal` : `${calories} kcal consumed; no target set`}><span style={{ width: `${progressPercent(calories, target)}%` }} /></div>
      <dl className="nutrition-energy-details"><div><dt>Daily target</dt><dd>{target ? target.toLocaleString() : 'Not set'}{target > 0 && <small> kcal</small>}</dd></div><div><dt>{difference < 0 && target ? 'Above target' : 'Remaining'}</dt><dd className={difference < 0 && target ? 'nutrition-over-target' : ''}>{target ? Math.abs(difference).toLocaleString() : '\u2014'}{target > 0 && <small> kcal</small>}</dd></div></dl>
      {!target && <p className="nutrition-caption nutrition-setup-note">Set a target when you are ready. You can log food anytime.</p>}
    </article>
    <div className="nutrition-macros">{macros.map(([key, label, color]) => {
      const value = Number(totals?.[key]) || 0;
      const goal = Number(targets?.[key]) || 0;
      return <article className={`nutrition-macro nutrition-surface nutrition-tone-${color}`} key={key}>
        <h3><Apple size={16} aria-hidden="true" />{label}</h3><p className="nutrition-macro-value">{value.toLocaleString(undefined, { maximumFractionDigits: 1 })}<span>g</span></p>
        <div className="nutrition-progress" role="progressbar" aria-label={`${label} intake`} aria-valuemin={0} aria-valuemax={goal || 100} aria-valuenow={goal ? Math.min(value, goal) : 0} aria-valuetext={goal ? `${value} of ${goal} grams` : `${value} grams logged; no target set`}><span style={{ width: `${progressPercent(value, goal)}%` }} /></div><p className="nutrition-caption">{goal ? `of ${goal.toLocaleString()} g` : 'No target'}</p>
      </article>;
    })}</div>
  </section>;
}
