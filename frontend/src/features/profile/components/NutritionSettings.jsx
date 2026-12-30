import { useCallback, useEffect, useRef, useState } from 'react';
import { Utensils } from 'lucide-react';
import { getDietDay, saveNutritionTargets } from '../../../services/apiClient';
import AppButton from '../../../common/components/AppButton';
import { TargetEditor } from '../../diet/components/DietDialogs';
import SettingsGroup from './SettingsGroup';
import '../../diet/styles/nutrition.css';

export default function NutritionSettings() {
  const [targets, setTargets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [feedback, setFeedback] = useState('');
  const pending = useRef(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const date = new Date();
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    try { const response = await getDietDay(key); setTargets(response.data?.data?.targets || null); }
    catch { setError('Your nutrition targets could not load.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async values => {
    if (pending.current) return;
    pending.current = true; setSaving(true); setSaveError('');
    try {
      const response = await saveNutritionTargets(values);
      setTargets(response.data?.data || null); setEditor(false); setFeedback('Nutrition targets saved.');
    } catch (failure) { setSaveError(failure?.response?.data?.message || 'Targets could not save. Please retry.'); }
    finally { pending.current = false; setSaving(false); }
  };
  return <SettingsGroup title="Nutrition" action={!loading && !error && <AppButton variant="text" onClick={() => { setSaveError(''); setEditor(true); }}>Edit targets</AppButton>}
    footer="Daily tracking goals. Changing your profile does not automatically replace these targets.">
    {loading ? <div role="status" aria-label="Loading nutrition targets" className="profile-section-padding"><span className="skeleton profile-skeleton-line" /><span className="skeleton profile-skeleton-line" /></div>
      : error ? <div className="profile-section-padding"><p role="alert" className="profile-error">{error}</p><AppButton variant="text" onClick={load}>Retry targets</AppButton></div>
      : targets ? <dl className="profile-targets">{[['Calories', targets.calories, 'kcal'], ['Protein', targets.proteinGrams, 'g'], ['Carbs', targets.carbsGrams, 'g'], ['Fat', targets.fatGrams, 'g']].map(([label, value, unit]) =>
        <div key={label}><dt>{label}</dt><dd><span className="tabular-numerals">{value ?? '—'}</span>{value != null && <small>{unit}</small>}</dd></div>)}</dl>
      : <div className="profile-empty"><Utensils size={24} aria-hidden="true" /><h3>No daily targets yet</h3><p>Set your own goals or review your personal plan.</p><AppButton variant="secondary" onClick={() => setEditor(true)}>Set daily targets</AppButton></div>}
    {feedback && <p role="status" className="profile-section-feedback">{feedback}</p>}
    {editor && <TargetEditor targets={targets} busy={saving} error={saveError} onSave={save} onClose={() => setEditor(false)} />}
  </SettingsGroup>;
}
