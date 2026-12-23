import { ChevronRight, Coffee, Moon, Plus, Sun, Sunrise } from 'lucide-react';
const groups = { BREAKFAST: { label: 'Breakfast', icon: Sunrise }, LUNCH: { label: 'Lunch', icon: Sun }, DINNER: { label: 'Dinner', icon: Moon }, SNACK: { label: 'Snacks', icon: Coffee } };
export default function MealGroup({ type, entries, onAdd, onEdit }) {
  const { label, icon: Icon } = groups[type];
  const total = entries.reduce((sum, entry) => sum + (Number(entry.calories) || 0), 0);
  return <section className="nutrition-meal nutrition-surface" aria-label={label}>
    <header><Icon size={20} aria-hidden="true" /><div><h3>{label}</h3><p className="nutrition-caption">{entries.length ? `${total.toLocaleString()} kcal` : 'No food logged'}</p></div><button type="button" onClick={onAdd} aria-label={`Add ${label.toLowerCase()} food`} className="nutrition-add"><Plus size={21} aria-hidden="true" /></button></header>
    {entries.length > 0 && <ul>{entries.map((entry) => <li key={entry.id}><button type="button" onClick={() => onEdit(entry)} className="nutrition-food-row" aria-label={`Edit ${entry.foodName}, ${entry.calories} kcal`}><span className="nutrition-food-description"><strong>{entry.foodName}</strong><span>{entry.serving || 'Serving not specified'}</span><small>{[['proteinGrams', 'P'], ['carbsGrams', 'C'], ['fatGrams', 'F']].filter(([key]) => entry[key] != null).map(([key, short]) => `${short} ${entry[key]} g`).join(' / ') || 'Macros not entered'}</small></span><span className="nutrition-food-energy">{entry.calories}<small>kcal</small></span><ChevronRight size={16} aria-hidden="true" /></button></li>)}</ul>}
  </section>;
}
