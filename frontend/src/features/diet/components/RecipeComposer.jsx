import { useState } from 'react';
import { searchFoodComposition } from '../../../services/apiClient';
import { combineIngredients, scaleNutrients } from '../utils/nutrients';

export default function RecipeComposer({ recentMeals, onApply, disabled }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const search = async () => {
    setBusy(true); setError('');
    try { const response = await searchFoodComposition(query); setResults(response.data?.data?.foods || []); if (!response.data?.data?.available) setError('USDA lookup is not configured. Saved foods below remain available.'); }
    catch { setError('Food lookup unavailable. Use a saved ingredient or the optional AI estimate.'); }
    finally { setBusy(false); }
  };
  const add = item => { if (items.length < 6) setItems(current => [...current, { ...item, quantity: 1 }]); };
  const apply = () => {
    const scaled = items.map(item => ({ ...item, nutrients: scaleNutrients(item.nutrients, item.quantity) }));
    const total = key => items.some(item => item[key] == null) ? null : items.reduce((sum, item) => sum + Number(item[key]) * item.quantity, 0);
    if (total('calories') == null) { setError('Every ingredient needs calories.'); return; }
    onApply({ calories: Math.round(total('calories')), proteinGrams: total('proteinGrams'), carbsGrams: total('carbsGrams'), fatGrams: total('fatGrams'),
      nutrients: combineIngredients(scaled), remarks: items.map(item => `${item.quantity} × ${item.serving || '100 g'} ${item.foodName || item.name}`).join('; ') });
  };
  return <details className="nutrition-estimate"><summary>Build from ingredients <span>Optional</span></summary>
    <p className="nutrition-caption">Choose exact foods and cooking methods. Database portions below are 100 g. Saved portions use the original serving. Nutrients missing from any ingredient stay unknown; added cooking losses are not inferred.</p>
    <label className="nutrition-field">Find an ingredient<input className="nutrition-field-control" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} /></label>
    <button type="button" className="nutrition-secondary" onClick={search} disabled={disabled || busy || query.trim().length < 2}>{busy ? 'Searching…' : 'Search food composition'}</button>
    {error && <p role="status" className="nutrition-caption">{error}</p>}
    <div className="nutrient-ingredient-options">{recentMeals.filter(item => query.length > 1 && item.foodName?.toLowerCase().includes(query.toLowerCase())).slice(0, 4).map(item => <button key={item.id} type="button" disabled={disabled || items.length >= 6} onClick={() => add(item)}>{item.foodName} · {item.serving || 'saved serving'}</button>)}
      {results.map(item => <button key={item.id} type="button" disabled={disabled || items.length >= 6} onClick={() => add({ ...item, foodName: item.name, serving: '100 g' })}>{item.name} · 100 g</button>)}</div>
    {items.map((item, index) => <div key={index} className="nutrient-ingredient-row"><span>{item.foodName} · {item.serving || 'saved serving'}</span><label>Multiplier<input aria-label={`${item.foodName} multiplier`} type="number" min="0.1" max="10" step="0.1" value={item.quantity} onChange={event => setItems(current => current.map((value, i) => i === index ? { ...value, quantity: Math.max(.1, Math.min(10, Number(event.target.value) || 1)) } : value))} /></label><button type="button" onClick={() => setItems(current => current.filter((_, i) => i !== index))}>Remove</button></div>)}
    {items.length > 0 && <button type="button" className="nutrition-secondary" onClick={apply} disabled={disabled}>Use ingredient totals for this serving</button>}
  </details>;
}
