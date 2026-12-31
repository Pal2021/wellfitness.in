import useDialogFocus from '../../../common/hooks/useDialogFocus';
import useMotionClose from '../../../common/hooks/useMotionClose';
import { useEffect, useRef, useState } from 'react';
import { Sparkles, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { estimateMealNutrition } from '../../../services/apiClient';
import { aiErrorMessage } from '../../../common/utils/aiError';
import AiUsageNotice from '../../../common/components/AiUsageNotice';
import useFeatures from '../../../common/hooks/useFeatures';
import NutrientFields from './NutrientFields';
import RecipeComposer from './RecipeComposer';
import { scaleNutrients } from '../utils/nutrients';

const fieldClass = 'nutrition-field-control';

function servingParts(value) {
  const match = String(value || '').match(/^\s*(\d+(?:\.\d+)?)\s*[×x]\s*(.*)$/i);
  return match ? { quantity: Math.max(0.25, Number(match[1]) || 1), serving: match[2] } : { quantity: 1, serving: value || '' };
}

export function NutritionDialog({ title, description, children, onClose, busy }) {
  const dialogRef = useRef(null);
  const { closing, close } = useMotionClose(onClose, busy);
  useDialogFocus(dialogRef, close, busy || closing);
  return createPortal(
    <div className={`nutrition-sheet-backdrop${closing ? ' motion-dismiss' : ''}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="diet-dialog-title" aria-describedby="diet-dialog-description" className="nutrition-sheet">
        <header className="nutrition-sheet-header"><div><h2 id="diet-dialog-title">{title}</h2><p id="diet-dialog-description">{description}</p></div><button type="button" disabled={busy || closing} onClick={close} aria-label="Close" className="nutrition-close"><X size={21} /></button></header>
        {children}
      </section>
    </div>, document.body);
}

function Field({ label, children }) {
  return <label className="nutrition-field">{label}{children}</label>;
}

function NumberField({ label, value, onChange, required = false, min = '0', max = 1000, step = '0.1' }) {
  return <Field label={label}><input type="number" inputMode="decimal" min={min} max={max} step={step} required={required} value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass} /></Field>;
}

export function MealEditor({ entry, template, recentMeals = [], mealType, initialName = '', date, busy, error, onSave, onDelete, onClose }) {
  const features = useFeatures();
  const initialServing = servingParts(entry?.serving || template?.serving);
  const [nutrients, setNutrients] = useState(entry?.nutrients || template?.nutrients || {});
  const nutrientBase = useRef(scaleNutrients(entry?.nutrients || template?.nutrients || {}, 1 / initialServing.quantity));
  const [form, setForm] = useState(() => ({
    mealType: entry?.mealType || template?.mealType || mealType,
    foodName: entry?.foodName || template?.foodName || initialName,
    serving: initialServing.serving,
    remarks: entry?.remarks || template?.remarks || '',
    calories: entry?.calories ?? template?.calories ?? '',
    proteinGrams: entry?.proteinGrams ?? template?.proteinGrams ?? '',
    carbsGrams: entry?.carbsGrams ?? template?.carbsGrams ?? '',
    fatGrams: entry?.fatGrams ?? template?.fatGrams ?? '',
  }));
  const [quantity, setQuantity] = useState(initialServing.quantity);
  const [quantityDraft, setQuantityDraft] = useState(String(initialServing.quantity));
  const [selectedTemplate, setSelectedTemplate] = useState(template);
  const [showFoodOptions, setShowFoodOptions] = useState(false);
  const templateBase = useRef(entry ? {
    calories: Number(entry.calories) / initialServing.quantity,
    proteinGrams: entry.proteinGrams == null ? null : Number(entry.proteinGrams) / initialServing.quantity,
    carbsGrams: entry.carbsGrams == null ? null : Number(entry.carbsGrams) / initialServing.quantity,
    fatGrams: entry.fatGrams == null ? null : Number(entry.fatGrams) / initialServing.quantity,
  } : template ? { calories: template.calories, proteinGrams: template.proteinGrams, carbsGrams: template.carbsGrams, fatGrams: template.fatGrams } : null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localError, setLocalError] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [estimateMessage, setEstimateMessage] = useState('');
  const [estimateError, setEstimateError] = useState('');
  const revision = useRef(0);
  const estimatePending = useRef(false);
  useEffect(() => () => { revision.current += 1; }, []);
  const set = (key, value) => {
    revision.current += 1;
    setLocalError('');
    setEstimateError('');
    setEstimateMessage('');
    if (key === 'foodName') {
      setNutrients({}); nutrientBase.current = {};
      setSelectedTemplate(null);
      templateBase.current = null;
      setQuantity(1);
      setQuantityDraft('1');
    }
    if (['calories', 'proteinGrams', 'carbsGrams', 'fatGrams'].includes(key)) {
      templateBase.current ||= {};
      templateBase.current[key] = value === '' ? null : Number(value) / quantity;
    }
    setForm((current) => ({ ...current, [key]: value }));
  };
  const optionalNumber = (value) => value === '' ? null : Number(Number(value).toFixed(1));

  const estimate = async () => {
    if (!features.nutritionEstimation) return;
    if (busy || estimatePending.current) return;
    setEstimateMessage('');
    setEstimateError('');
    if (!form.foodName.trim() || !form.serving.trim()) {
      setEstimateError('Enter a food name and the serving you ate before estimating. Manual entry does not require a serving.');
      return;
    }
    estimatePending.current = true;
    setEstimating(true);
    const requestRevision = revision.current;
    try {
      const response = await estimateMealNutrition({ foodName: form.foodName.trim(), serving: form.serving.trim(), remarks: form.remarks.trim() });
      if (revision.current !== requestRevision) {
        setEstimateMessage('Your edits were kept. Estimate again to use the updated food details.');
        return;
      }
      const values = response.data?.data;
      if (!values || !Number.isInteger(values.calories) || values.calories < 0 || values.calories > 10000 ||
          ['proteinGrams', 'carbsGrams', 'fatGrams'].some((key) => !Number.isFinite(values[key]) || values[key] < 0 || values[key] > 1000)) {
        throw new Error('AI returned invalid nutrition values. Enter them manually or try again.');
      }
      setForm((current) => ({ ...current, calories: values.calories,
        proteinGrams: Number(values.proteinGrams.toFixed(1)), carbsGrams: Number(values.carbsGrams.toFixed(1)), fatGrams: Number(values.fatGrams.toFixed(1)) }));
      setNutrients(scaleNutrients(values.nutrients || {}, Number(quantity) || 1));
      nutrientBase.current = values.nutrients || {};
      templateBase.current = { calories: values.calories, proteinGrams: values.proteinGrams, carbsGrams: values.carbsGrams, fatGrams: values.fatGrams };
      if (Number(quantity) !== 1) setForm(current => ({ ...current, calories: Math.round(values.calories * quantity), proteinGrams: Number((values.proteinGrams * quantity).toFixed(1)), carbsGrams: Number((values.carbsGrams * quantity).toFixed(1)), fatGrams: Number((values.fatGrams * quantity).toFixed(1)) }));
      setLocalError('');
      setEstimateMessage('AI estimate—not exact. Values are for the serving you ate. Review or edit every value, then Save food.');
    } catch (requestError) {
      if (revision.current === requestRevision) {
        setEstimateError(aiErrorMessage(requestError, 'Could not estimate nutrition.'));
      }
    } finally {
      estimatePending.current = false;
      setEstimating(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (busy || estimatePending.current) return;
    const calories = Number(form.calories);
    if (!form.foodName.trim() || form.calories === '' || !Number.isInteger(calories) || calories < 0 || calories > 10000) {
      setLocalError('Enter a food name and calories between 0 and 10,000.');
      return;
    }
    revision.current += 1;
    onSave({ loggedDate: date, mealType: form.mealType, foodName: form.foodName.trim(),
      serving: `${quantity} × ${form.serving.trim() || selectedTemplate?.serving || 'serving'}`.slice(0, 80), remarks: form.remarks.trim(), calories,
      proteinGrams: optionalNumber(form.proteinGrams),
      carbsGrams: optionalNumber(form.carbsGrams),
      fatGrams: optionalNumber(form.fatGrams), nutrients });
  };

  const close = () => { if (revision.current === 0 || window.confirm('Discard unsaved meal changes?')) onClose(); };
  const updateQuantity = (value) => {
    revision.current += 1;
    setQuantityDraft(value);
    const next = Number(value);
    if (value === '' || !Number.isFinite(next) || next < .25 || next > 10) return;
    if (!templateBase.current) {
      templateBase.current = Object.fromEntries(['calories', 'proteinGrams', 'carbsGrams', 'fatGrams'].map((key) => [key, form[key] === '' ? null : Number(form[key]) / quantity]));
    }
    setQuantity(next);
    setNutrients(scaleNutrients(nutrientBase.current, next));
    setForm((current) => ({ ...current,
      calories: templateBase.current.calories == null ? '' : Math.round(Number(templateBase.current.calories) * next),
      proteinGrams: templateBase.current.proteinGrams == null ? '' : Number((Number(templateBase.current.proteinGrams) * next).toFixed(1)),
      carbsGrams: templateBase.current.carbsGrams == null ? '' : Number((Number(templateBase.current.carbsGrams) * next).toFixed(1)),
      fatGrams: templateBase.current.fatGrams == null ? '' : Number((Number(templateBase.current.fatGrams) * next).toFixed(1)),
    }));
  };
  const matchingMeals = recentMeals.filter((meal) => meal.foodName?.toLowerCase().includes(form.foodName.trim().toLowerCase()));
  const chooseSavedMeal = (meal) => {
    revision.current += 1;
    templateBase.current = { calories: meal.calories, proteinGrams: meal.proteinGrams, carbsGrams: meal.carbsGrams, fatGrams: meal.fatGrams };
    setQuantity(1);
    setQuantityDraft('1');
    nutrientBase.current = meal.nutrients || {}; setNutrients(meal.nutrients || {});
    setSelectedTemplate(meal);
    setForm((current) => ({ ...current, foodName: meal.foodName, serving: meal.serving || '', remarks: meal.remarks || '', calories: meal.calories ?? '', proteinGrams: meal.proteinGrams ?? '', carbsGrams: meal.carbsGrams ?? '', fatGrams: meal.fatGrams ?? '' }));
    setShowFoodOptions(false);
    setEstimateError('');
    setEstimateMessage('');
  };
  return <NutritionDialog title={entry ? 'Edit food' : selectedTemplate ? 'Reuse meal' : 'Log food'} description="For the serving you ate. Macros are optional." busy={busy} onClose={close}>
    <form onSubmit={submit} className="nutrition-form">
      <div className="nutrition-form-group">
        <Field label="Meal"><select value={form.mealType} onChange={(event) => set('mealType', event.target.value)} className={fieldClass}>{['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'].map((type) => <option key={type} value={type}>{type === 'SNACK' ? 'Snacks' : type[0] + type.slice(1).toLowerCase()}</option>)}</select></Field>
        <Field label="Food name"><div className="nutrition-food-search"><input autoFocus required maxLength={120} placeholder="Search saved foods or enter a name" value={form.foodName} role="combobox" aria-autocomplete="list" aria-expanded={showFoodOptions && matchingMeals.length > 0} aria-controls="saved-food-options" onFocus={() => setShowFoodOptions(true)} onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setShowFoodOptions(false); }} onChange={(event) => { set('foodName', event.target.value); setShowFoodOptions(true); }} className={fieldClass} />{showFoodOptions && matchingMeals.length > 0 && <div id="saved-food-options" role="listbox" className="nutrition-food-options">{matchingMeals.map((meal) => <button key={meal.id} type="button" role="option" aria-selected="false" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseSavedMeal(meal)} className="nutrition-food-option"><strong>{meal.foodName}</strong><small>{meal.serving || 'Serving not specified'} · {meal.calories} kcal · P {meal.proteinGrams ?? '—'} / C {meal.carbsGrams ?? '—'} / F {meal.fatGrams ?? '—'} g</small></button>)}</div>}</div></Field>
        <Field label="Serving size"><input maxLength={80} placeholder="1 egg, 100 g, 1 bowl" value={form.serving} onChange={(event) => set('serving', event.target.value)} className={fieldClass} /></Field>
        <Field label="Quantity"><input type="number" inputMode="decimal" required min="0.25" max="10" step="0.25" value={quantityDraft} onChange={(event) => updateQuantity(event.target.value)} onBlur={() => setQuantityDraft(String(quantity))} className={fieldClass} /></Field>
      </div>
      <Field label="Ingredients / remarks (optional)"><textarea maxLength={1000} rows={2} placeholder="Include quantities and cooking method for a better estimate." value={form.remarks} onChange={(event) => set('remarks', event.target.value)} className={fieldClass} /></Field>
      <section className="nutrition-form-values" aria-label="Nutrition values">
        <NumberField label="Calories (kcal)" value={form.calories} onChange={(value) => set('calories', value)} required max={10000} step="1" />
        <div className="nutrition-form-macros"><NumberField label="Protein (g)" value={form.proteinGrams} onChange={(value) => set('proteinGrams', value)} /><NumberField label="Carbs (g)" value={form.carbsGrams} onChange={(value) => set('carbsGrams', value)} /><NumberField label="Fat (g)" value={form.fatGrams} onChange={(value) => set('fatGrams', value)} /></div>
      </section>
      {features.nutritionEstimation ? <details className="nutrition-estimate">
        <summary><Sparkles size={17} aria-hidden="true" /> Estimate with AI <span>Optional</span></summary>
        <div className="nutrition-estimate-body"><p className="nutrition-caption">Add the serving and ingredients above, then review every estimate before saving. Manual values are always available.</p>
          <button type="button" onClick={estimate} disabled={busy || estimating} className="nutrition-secondary"><Sparkles size={17} aria-hidden="true" />{estimating ? 'Estimating...' : 'Estimate nutrition'}</button><AiUsageNotice />
          {estimating && <p role="status" className="nutrition-caption">Your edits will not be overwritten.</p>}
          {estimateMessage && <p role="status" className="nutrition-caption">{estimateMessage}</p>}
          {estimateError && <p role="alert" className="nutrition-error">{estimateError} Your values are unchanged. You can enter and save them manually.</p>}
        </div>
      </details> : <p className="nutrition-caption">AI estimates are turned off. Use the food label or your own records.</p>}
      <p className="nutrition-caption">Daily macro totals include only values you enter.</p>
      <NutrientFields values={nutrients} disabled={busy || estimating} onChange={values => { revision.current += 1; setNutrients(values); nutrientBase.current = scaleNutrients(values, 1 / quantity); }} />
      <RecipeComposer recentMeals={recentMeals} disabled={busy || estimating} onApply={values => {
        revision.current += 1; setQuantity(1); setQuantityDraft('1');
        templateBase.current = { calories: values.calories, proteinGrams: values.proteinGrams, carbsGrams: values.carbsGrams, fatGrams: values.fatGrams };
        nutrientBase.current = values.nutrients; setNutrients(values.nutrients);
        setForm(current => ({ ...current, serving: '1 prepared serving', remarks: values.remarks.slice(0, 1000), calories: values.calories,
          proteinGrams: values.proteinGrams == null ? '' : Number(values.proteinGrams.toFixed(1)), carbsGrams: values.carbsGrams == null ? '' : Number(values.carbsGrams.toFixed(1)), fatGrams: values.fatGrams == null ? '' : Number(values.fatGrams.toFixed(1)) }));
      }} />
      {(localError || error) && <p role="alert" className="nutrition-error">{localError || error}</p>}
      {entry && <div>{confirmDelete ? <div className="nutrition-delete-confirm"><p>Delete this food entry?</p><button type="button" disabled={busy} onClick={onDelete} className="nutrition-destructive">Confirm delete</button><button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="nutrition-secondary">Keep food</button></div> : <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="nutrition-destructive"><Trash2 size={17} />Delete entry</button>}</div>}
      <footer className="nutrition-sheet-actions"><button type="button" disabled={busy} onClick={close} className="nutrition-secondary">Cancel</button><button type="submit" disabled={busy || estimating} aria-busy={busy || undefined} className="app-button app-button--primary">{busy ? 'Saving...' : 'Save food'}</button></footer>
    </form>
  </NutritionDialog>;
}

export function TargetEditor({ targets, busy, error, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    calories: targets?.calories ?? '',
    proteinGrams: targets?.proteinGrams ?? '',
    carbsGrams: targets?.carbsGrams ?? '',
    fatGrams: targets?.fatGrams ?? '',
  }));
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const toValue = (value) => value === '' ? null : Number(value);

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    onSave({ calories: toValue(form.calories), proteinGrams: toValue(form.proteinGrams),
      carbsGrams: toValue(form.carbsGrams), fatGrams: toValue(form.fatGrams) });
  };

  return <NutritionDialog title="Daily targets" description="Your current plan targets appear here when available. You can adjust them." busy={busy} onClose={onClose}>
    <form onSubmit={submit} className="nutrition-form">
      <section className="nutrition-form-values" aria-label="Daily nutrition targets">
        <NumberField label="Calories (kcal)" value={form.calories} onChange={(value) => set('calories', value)} min="1" max={10000} step="1" />
        <div className="nutrition-form-macros"><NumberField label="Protein (g)" value={form.proteinGrams} onChange={(value) => set('proteinGrams', value)} min="0.1" /><NumberField label="Carbs (g)" value={form.carbsGrams} onChange={(value) => set('carbsGrams', value)} min="0.1" /><NumberField label="Fat (g)" value={form.fatGrams} onChange={(value) => set('fatGrams', value)} min="0.1" /></div>
      </section>
      <p className="nutrition-caption">Leave a value empty if you do not track it. Clearing all fields removes your targets. These are tracking preferences, not a recommended diet.</p>
      {error && <p role="alert" className="nutrition-error">{error}</p>}
      <footer className="nutrition-sheet-actions"><button type="button" disabled={busy} onClick={onClose} className="nutrition-secondary">Cancel</button><button type="submit" disabled={busy} aria-busy={busy || undefined} className="app-button app-button--primary">{busy ? 'Saving...' : 'Save targets'}</button></footer>
    </form>
  </NutritionDialog>;
}
