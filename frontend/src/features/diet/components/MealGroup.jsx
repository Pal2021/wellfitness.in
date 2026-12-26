import { useState } from 'react';
import { ChevronDown, ChevronRight, Coffee, Moon, Plus, Sun, Sunrise } from 'lucide-react';

const groups = { BREAKFAST: { label: 'Breakfast', icon: Sunrise }, LUNCH: { label: 'Lunch', icon: Sun }, DINNER: { label: 'Dinner', icon: Moon }, SNACK: { label: 'Snacks', icon: Coffee } };

export default function MealGroup({ type, entries, onAdd, onEdit }) {
  const { label, icon: Icon } = groups[type];
  const [openState, setOpenState] = useState({ entryCount: entries.length, open: false });
  const expanded = openState.entryCount === entries.length && openState.open;
  const total = entries.reduce((sum, entry) => sum + (Number(entry.calories) || 0), 0);

  return <section className="nutrition-meal nutrition-surface" aria-label={label}>
    <header>
      <Icon size={20} aria-hidden="true" />
      <button type="button" className="nutrition-meal-toggle" aria-expanded={expanded} onClick={() => setOpenState({ entryCount: entries.length, open: !expanded })}>
        <span><strong>{label}</strong><small className="nutrition-caption">{entries.length ? `${total.toLocaleString()} kcal` : 'No food logged'}</small></span>
        {expanded ? <ChevronDown size={17} aria-hidden="true" /> : <ChevronRight size={17} aria-hidden="true" />}
      </button>
      <button type="button" onClick={onAdd} aria-label={`Add ${label.toLowerCase()} food`} className="nutrition-add"><Plus size={21} aria-hidden="true" /></button>
    </header>
    {expanded && (entries.length ? <ul>{entries.map((entry) => <li key={entry.id}><button type="button" onClick={() => onEdit(entry)} className="nutrition-food-row" aria-label={`Edit ${entry.foodName}, ${entry.calories} kcal`}><span className="nutrition-food-description"><strong>{entry.foodName}</strong><span>{entry.serving || 'Serving not specified'}</span><small>{[['proteinGrams', 'P'], ['carbsGrams', 'C'], ['fatGrams', 'F']].filter(([key]) => entry[key] != null).map(([key, short]) => `${short} ${entry[key]} g`).join(' / ') || 'Macros not entered'}</small></span><span className="nutrition-food-energy">{entry.calories}<small>kcal</small></span></button></li>)}</ul> : <p className="nutrition-meal-empty">No food logged for {label.toLowerCase()} yet.</p>)}
  </section>;
}
