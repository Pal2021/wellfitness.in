import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Trash2, Trophy } from 'lucide-react';
import { getExerciseHistory } from '../../../services/apiClient';
import { readStored, store, validateSetDraft } from '../utils/sessionMetrics';

export default function SessionSetEditor({ sessionId, exercise, loggedSets, onLog, onRemove, saving, suggestion, measurements, onDraftChange }) {
  const draftKey = `workout_draft_${sessionId}_${exercise.id}${measurements.unit === 'lb' ? '_lb' : ''}`;
  const [initial] = useState(() => readStored(draftKey, {}));
  const [weight, setWeight] = useState(initial.weight ?? '');
  const [reps, setReps] = useState(initial.reps ?? String(exercise.defaultReps || 10));
  const [rpe, setRpe] = useState(initial.rpe ?? '');
  const [showDraft, setShowDraft] = useState(true);
  const [validationError, setValidationError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [previousSets, setPreviousSets] = useState([]);
  const pending = useRef(false);
  const weightRef = useRef(null);
  const nextSetNumber = Math.max(0, ...loggedSets.map((set) => set.setNumber)) + 1;
  const previous = previousSets.find((set) => set.setNumber === nextSetNumber);
  useEffect(() => { store(draftKey, { weight, reps, rpe }); onDraftChange(exercise.id, weight !== '' || rpe !== ''); }, [draftKey, exercise.id, weight, reps, rpe, onDraftChange]);
  useEffect(() => {
    let cancelled = false;
    getExerciseHistory(exercise.id).then((response) => { if (!cancelled) setPreviousSets(response.data?.data || []); })
      .catch(() => { if (!cancelled) setPreviousSets([]); });
    return () => { cancelled = true; };
  }, [exercise.id]);
  const applyPrevious = (source) => {
    setWeight(String(Number(measurements.weight(source.suggestedWeight ?? source.weightKg ?? 0).toFixed(2))));
    setReps(String(source.suggestedReps ?? source.reps ?? ''));
    setShowDraft(true);
    weightRef.current?.focus();
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || pending.current) return;
    const validated = validateSetDraft(weight, reps, rpe);
    if (validated.error) { setValidationError(validated.error); return; }
    pending.current = true;
    setValidationError('');
    try {
      const saved = await onLog(exercise.id, nextSetNumber, Number(Number(measurements.kg(validated.weight)).toFixed(2)), validated.reps, validated.rpe);
      if (saved) { setWeight(''); setRpe(''); setSaveMessage(`Set ${nextSetNumber} saved.`); }
      else setValidationError('Set not saved. Your values are kept; review the error and tap the checkmark to retry.');
    } finally { pending.current = false; }
  };
  const previousLabel = (setNumber) => {
    const set = previousSets.find((item) => item.setNumber === setNumber);
    return set ? `${Number(measurements.weight(set.weightKg).toFixed(2))} × ${set.reps}` : '—';
  };
  return <section className="session-sets" aria-label={`${exercise.name} set logging`}>
    <div className="session-sets__heading"><h2>Sets</h2><span>{exercise.defaultSets ? `${loggedSets.length} saved / ${exercise.defaultSets} planned` : 'Add sets as you go'}</span></div>
    <p className="sr-only" role="status">{saveMessage}</p>
    <div className="session-set-columns" aria-hidden="true"><span>Set</span><span>Previous</span><span>{measurements.unit}</span><span>Reps</span><span>Done</span></div>
    <ol className="session-saved-sets" aria-label="Saved sets">{loggedSets.map((set) => <li key={set.id} className="session-set-row is-complete" aria-label={`Set ${set.setNumber}: ${measurements.format(set.weightKg)}, ${set.reps} repetitions, saved${set.isPr ? ', personal record' : ''}`}>
      <span className="session-set-number">{set.setNumber}</span><span className="session-set-previous">{previousLabel(set.setNumber)}</span><strong>{Number(measurements.weight(set.weightKg).toFixed(2))}</strong><strong>{set.reps}</strong><span className="session-set-saved" aria-hidden="true">{set.isPr && <Trophy size={12} />}<Check size={20} /></span>
    </li>)}</ol>
    {showDraft && <form onSubmit={handleSubmit} className="session-set-form" aria-label={`Log set ${nextSetNumber}`}>
      <div className="session-set-row"><span className="session-set-number">{nextSetNumber}</span><span className="session-set-previous">{previousLabel(nextSetNumber)}</span>
        <label><span className="sr-only">Set {nextSetNumber} weight in {measurements.unit}</span><input ref={weightRef} type="number" inputMode="decimal" min="0" step="0.01" required value={weight} onChange={(event) => setWeight(event.target.value)} readOnly={saving} placeholder="—" aria-invalid={validationError ? true : undefined} /></label>
        <label><span className="sr-only">Set {nextSetNumber} repetitions</span><input type="number" inputMode="numeric" min="1" step="1" required value={reps} onChange={(event) => setReps(event.target.value)} readOnly={saving} /></label>
        <button type="submit" className="session-set-complete" disabled={saving} aria-label={saving ? `Saving set ${nextSetNumber}` : `Complete set ${nextSetNumber}`} aria-busy={saving || undefined}>{saving ? <span className="button-spinner" /> : <Check size={21} />}</button>
      </div>
      {validationError && <p className="session-error" role="alert">{validationError}</p>}
      <div className="session-set-options">{previous && <button type="button" onClick={() => applyPrevious(previous)} disabled={saving}>Use previous <strong>{measurements.format(previous.weightKg)} × {previous.reps}</strong></button>}{suggestion && <button type="button" onClick={() => applyPrevious(suggestion)} disabled={saving}>Suggested <strong>{measurements.format(suggestion.suggestedWeight)} × {suggestion.suggestedReps}</strong></button>}</div>
      <details className="session-set-effort"><summary>Effort <span>{rpe ? `RPE ${rpe}` : 'Optional RPE'}</span></summary><label>Rate this set, 1–10<input aria-label={`Set ${nextSetNumber} RPE, optional`} type="number" inputMode="numeric" min="1" max="10" step="1" placeholder="—" value={rpe} onChange={(event) => setRpe(event.target.value)} readOnly={saving} /></label></details>
      <div className="session-set-footer"><span>Check to save this set</span><button type="button" className="session-icon-button" disabled={saving} aria-label="Remove unsaved set draft" onClick={() => { setWeight(''); setRpe(''); setShowDraft(false); setValidationError(''); }}><Trash2 size={18} /></button></div>
    </form>}
    {!showDraft && <button type="button" className="session-add-set" onClick={() => setShowDraft(true)}><Plus size={18} />Add set</button>}
    {loggedSets.length === 0 && !exercise.defaultSets && <button type="button" className="session-remove-exercise" disabled={saving} onClick={() => onRemove(exercise.id)}>Remove exercise</button>}
  </section>;
}
