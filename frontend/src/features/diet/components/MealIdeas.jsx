import { useState } from 'react';
import { ArrowRight, ChevronDown, Sparkles } from 'lucide-react';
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

  if (!features.loading && !features.mealSuggestions) return <section className="nutrition-ideas nutrition-surface"><h2>Meal planning</h2><p className="nutrition-caption">AI meal ideas are off. Your diary and targets are ready to use.</p><button type="button" className="nutrition-text-action" onClick={() => onLogIdea('', mealType)}>Log manually<ArrowRight size={16} /></button></section>;
  return <details className="nutrition-ideas nutrition-surface">
    <summary><Sparkles size={20} aria-hidden="true" /><span><strong>Meal ideas</strong><small>Ideas for your day, when you need them</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
    <div className="nutrition-ideas-body">
      <label className="nutrition-field">Meal<select value={mealType} onChange={(event) => { setMealType(event.target.value); setIdeas([]); }} className="nutrition-field-control"><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option><option value="SNACK">Snacks</option></select></label>
      <label className="nutrition-field">Preferences or ingredients to avoid<textarea value={preferences} onChange={(event) => setPreferences(event.target.value)} maxLength={500} rows={2} placeholder="Vegetarian, no peanuts, quick meals" className="nutrition-field-control" /></label>
      <button type="button" onClick={suggest} disabled={loading || features.loading} className="nutrition-secondary"><Sparkles size={17} aria-hidden="true" />{loading ? 'Finding ideas...' : 'Suggest meals'}</button><AiUsageNotice />
      <p className="nutrition-caption">Uses your log, targets and preferences. Review ingredients for allergies.</p>
      {error && <div role="alert" className="nutrition-error">{error}<button type="button" className="nutrition-text-action" onClick={() => onLogIdea('', mealType)}>Log manually<ArrowRight size={16} /></button></div>}
      {ideas.length > 0 && <div role="status" className="nutrition-idea-results">{ideas.map((idea, index) => <article key={`${idea.title}-${index}`}><h3>{idea.title}</h3><p className="nutrition-caption">{idea.description}</p><button type="button" onClick={() => onLogIdea(idea.title, mealType)} className="nutrition-text-action">Log this meal<ArrowRight size={16} aria-hidden="true" /></button></article>)}<p className="nutrition-caption">Ideas are not verified nutrition values. Enter the amount you eat when logging.</p></div>}
    </div>
  </details>;
}
