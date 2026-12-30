import { useState } from 'react';
import { ChevronRight, Coffee, Moon, Plus, Sun, Sunrise } from 'lucide-react';
import AssetImage from '../../../common/components/AssetImage';

const groups = {
  BREAKFAST: { label: 'Breakfast', icon: Sunrise, photo: 'breakfast', tone: 'var(--color-warning)' },
  LUNCH: { label: 'Lunch', icon: Sun, photo: 'balanced-meal', tone: 'var(--color-training)' },
  DINNER: { label: 'Dinner', icon: Moon, photo: 'balanced-meal', tone: 'var(--color-protein)' },
  SNACK: { label: 'Snacks', icon: Coffee, photo: 'fruit', tone: 'var(--color-energy)' },
};

export default function MealGroup({ type, entries, onAdd, onEdit }) {
  const { label, icon: Icon, photo, tone } = groups[type];
  const [openState, setOpenState] = useState({ entryCount: entries.length, open: false });
  const expanded = openState.entryCount === entries.length && openState.open;
  const total = entries.reduce((sum, entry) => sum + (Number(entry.calories) || 0), 0);

  return <section className="nutrition-meal nutrition-surface" aria-label={label} style={{ '--meal-tone': tone }}>
    <header>
      <span className="nutrition-meal-visual" aria-hidden="true"><AssetImage src={`/assets/photos/${photo}.webp`} alt="" width={44} height={44} loading="lazy" /><Icon size={16} /></span>
      <button type="button" className="nutrition-meal-toggle" aria-expanded={expanded} onClick={() => setOpenState({ entryCount: entries.length, open: !expanded })}>
        <span><strong>{label}</strong><small className="nutrition-caption">{entries.length ? `${total.toLocaleString()} kcal` : 'No food logged'}</small></span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
      <button type="button" onClick={onAdd} aria-label={`Add ${label.toLowerCase()} food`} className="nutrition-add"><Plus size={21} aria-hidden="true" /></button>
    </header>
    <div className={`nutrition-meal-reveal${expanded ? ' is-open' : ''}`} aria-hidden={!expanded} inert={!expanded}><div>
      {entries.length ? <ul>{entries.map((entry) => <li key={entry.id}><button type="button" onClick={() => onEdit(entry)} className="nutrition-food-row" aria-label={`Edit ${entry.foodName}, ${entry.calories} kcal`}><span className="nutrition-food-description"><strong>{entry.foodName}</strong><span>{entry.serving || 'Serving not specified'}</span><small>{[['proteinGrams', 'P'], ['carbsGrams', 'C'], ['fatGrams', 'F']].filter(([key]) => entry[key] != null).map(([key, short]) => `${short} ${entry[key]} g`).join(' / ') || 'Macros not entered'}</small></span><span className="nutrition-food-energy">{entry.calories}<small>kcal</small></span></button></li>)}</ul> : <p className="nutrition-meal-empty">No food logged for {label.toLowerCase()} yet.</p>}
    </div></div>
  </section>;
}
