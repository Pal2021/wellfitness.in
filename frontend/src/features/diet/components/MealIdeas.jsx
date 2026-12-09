import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { getMealSuggestions } from '../../../services/apiClient';
import { aiErrorMessage } from '../../../common/utils/aiError';
import AiUsageNotice from '../../../common/components/AiUsageNotice';
import useFeatures from '../../../common/hooks/useFeatures';

export default function MealIdeas({ date, onLogIdea }) {
  const features = useFeatures();
  const [mealType, setMealType] = useState('LUNCH');
  const [preferences, setPreferences] = useState('');
  const [ideas, setIdeas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const suggest = async () => {
    if (!features.mealSuggestions) return;
    if (loading) return;
    setLoading(true);
    setError('');
    setIdeas([]);
    try {
      const response = await getMealSuggestions({ date, mealType, preferences: preferences.trim() });
      setIdeas(response.data?.data || []);
    } catch (requestError) {
      setError(aiErrorMessage(requestError, 'Could not get meal ideas.'));
    } finally {
      setLoading(false);
    }
  };

  if (!features.loading && !features.mealSuggestions) return <section className="rounded-xl border border-line p-4"><h2 className="font-semibold">Plan your meals</h2><p className="mt-2 text-sm text-muted">AI meal ideas are turned off. Your nutrition targets and manual food diary remain available.</p><button type="button" className="app-button app-button--secondary mt-3" onClick={() => onLogIdea('', mealType)}>Log a meal manually</button></section>;
  return <section aria-labelledby="meal-ideas-title" className="rounded-xl border p-5 sm:p-6" style={{ background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' }}>
    <div className="mb-5 flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-coach"><Sparkles size={22} aria-hidden="true" /></span><div><p className="text-[11px] font-semibold uppercase tracking-widest text-coach">AI meal suggestions</p><h2 id="meal-ideas-title" className="mt-1 text-xl font-semibold">Meal ideas for you</h2><p className="mt-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>Get ideas using this day’s log and your targets.</p></div></div>
    <div className="space-y-4">
      <label className="block text-sm font-bold">Which meal?<select value={mealType} onChange={(event) => { setMealType(event.target.value); setIdeas([]); }} className="mt-2 min-h-12 w-full rounded-xl border px-4 text-sm outline-none focus:border-violet-400" style={{ background: 'var(--color-bg-input)', borderColor: 'var(--color-border)', color: 'var(--color-text-primary)' }}><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option><option value="SNACK">Snack</option></select></label>
      <label className="block text-sm font-bold">Preferences or ingredients to avoid<textarea value={preferences} onChange={(event) => setPreferences(event.target.value)} maxLength={500} rows={3} placeholder="e.g. vegetarian, no peanuts, quick meals" className="mt-2 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-violet-400" style={{ background: 'var(--color-bg-input)', borderColor: 'var(--color-border)', color: 'var(--color-text-primary)' }} /></label>
      <button type="button" onClick={suggest} disabled={loading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-coach-panel px-5 text-sm font-semibold text-ink transition hover:bg-elevated disabled:opacity-60"><Sparkles size={17} aria-hidden="true" />{loading ? 'Thinking of ideas…' : 'Suggest meals'}</button>
      <AiUsageNotice className="-mt-2" />
      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>Suggestions use your food log, targets, and preferences. Review ingredients for allergies.</p>
      {error && <p role="alert" className="rounded-xl bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p>}
      {ideas.length > 0 && <div role="status" className="space-y-3 pt-2">{ideas.map((idea, index) => <article key={`${idea.title}-${index}`} className="rounded-xl border p-4" style={{ borderColor: 'var(--color-border)', background: 'var(--color-bg-tertiary)' }}><p className="text-[11px] font-bold uppercase tracking-wide text-coach">Idea {index + 1}</p><h3 className="mt-1 text-base font-semibold">{idea.title}</h3><p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>{idea.description}</p><button type="button" onClick={() => onLogIdea(idea.title, mealType)} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand">Log this meal <ArrowRight size={15} aria-hidden="true" /></button></article>)}<p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>Ideas are suggestions, not verified nutrition values. Enter the amounts you eat when logging.</p></div>}
    </div>
  </section>;
}
