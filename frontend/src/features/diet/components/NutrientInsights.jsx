import { useEffect, useState } from 'react';
import { Atom, ChevronRight, Droplets, Leaf, Settings2, ShieldCheck } from 'lucide-react';
import { getNutrientInsights, saveNutrientSettings } from '../../../services/apiClient';
import MetricValue from '../../../common/components/MetricValue';
import Skeleton from '../../../common/components/Skeleton';
import { NutritionDialog } from './DietDialogs';
import { NUTRIENTS, nutrientNumber } from '../utils/nutrients';
import '../styles/nutrients.css';

const groups = [['ALL', 'All nutrients'], ['VITAMINS', 'Vitamins'], ['MINERALS', 'Minerals'], ['OTHER', 'Other']];
function offsetDate(date, amount) {
  const value = new Date(`${date}T12:00:00`); value.setDate(value.getDate() + amount);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}
function NutrientIcon({ nutrient, size = 19 }) {
  const Icon = nutrient.key === 'SODIUM' ? Droplets : nutrient.group === 'VITAMINS' ? Atom : nutrient.group === 'MINERALS' ? ShieldCheck : Leaf;
  return <Icon size={size} aria-hidden="true" />;
}
function TargetSettings({ settings, onClose, onSaved }) {
  const [form, setForm] = useState(settings || { age: '', referenceSex: 'UNSPECIFIED', referenceStandard: 'UNSPECIFIED', lifeStage: 'UNSPECIFIED', overrides: {} });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const save = async event => {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    try { await saveNutrientSettings({ age: form.age === '' || form.age == null ? null : Number(form.age), referenceSex: form.referenceSex, referenceStandard: form.referenceStandard, lifeStage: form.lifeStage, overrides: form.overrides || {}, foodSuggestionsEnabled: !!form.foodSuggestionsEnabled }); onSaved(); }
    catch (failure) { setError(failure.response?.data?.message || 'Could not save nutrient references. Your entries are unchanged.'); }
    finally { setBusy(false); }
  };
  return <NutritionDialog title="Nutrient references" description="Tracking references, not a prescribed diet. Existing calorie and macro targets are unchanged." busy={busy} onClose={onClose}>
    <form className="nutrition-form" onSubmit={save}>
      <div className="nutrient-editor-grid">
        <label className="nutrition-field">Current age<input type="number" min="1" max="100" className="nutrition-field-control" value={form.age ?? ''} onChange={event => set('age', event.target.value)} /></label>
        <label className="nutrition-field">Reference sex<select className="nutrition-field-control" value={form.referenceSex} onChange={event => set('referenceSex', event.target.value)}><option value="UNSPECIFIED">Not specified</option><option value="MALE">Male reference</option><option value="FEMALE">Female reference</option></select></label>
        <label className="nutrition-field">Dietary reference<select className="nutrition-field-control" value={form.referenceStandard} onChange={event => set('referenceStandard', event.target.value)}><option value="UNSPECIFIED">Choose a reference</option><option value="ICMR_IN">India · ICMR-NIN</option><option value="NASEM_US">US · NASEM</option></select></label>
        <label className="nutrition-field">Life stage<select className="nutrition-field-control" value={form.lifeStage} onChange={event => { set('lifeStage', event.target.value); if (event.target.value !== 'NONE_REPORTED') set('overrides', {}); }}><option value="UNSPECIFIED">Not specified</option><option value="NONE_REPORTED">Adult · no specialist context reported</option><option value="PREGNANT_OR_BREASTFEEDING">Pregnant or breastfeeding</option><option value="MEDICAL_GUIDANCE">Medical / specialist guidance</option></select></label>
      </div>
      <p className="nutrition-caption">India references cover ages 19–59; US references cover adults 19+. Other ages or specialist contexts can track intake without automatic targets. Sodium is a ceiling. Upper limits are never goals.</p>
      <label className="nutrient-suggestion-optin"><input type="checkbox" checked={!!form.foodSuggestionsEnabled} onChange={event => set('foodSuggestionsEnabled', event.target.checked)} /><span>Suggest portions from my saved foods. I confirm I have no food allergies or dietary exclusions. Existing planning restrictions still take precedence.</span></label>
      <details className="nutrition-estimate"><summary>Manual tracking overrides</summary><p className="nutrition-caption">Optional. Clear to use the reference. Requires a supported adult reference. Existing planning safety restrictions still apply.</p><div className="nutrient-editor-grid">{NUTRIENTS.map(([key, name, unit]) => <label className="nutrition-field" key={key}>{name} ({unit})<input type="number" min="0.001" max="1000000" step="any" className="nutrition-field-control" value={form.overrides?.[key]?.amount ?? ''} onChange={event => set('overrides', { ...form.overrides, [key]: { amount: event.target.value === '' ? null : Number(event.target.value), unit, source: 'USER_PROVIDED' } })} /></label>)}</div></details>
      {error && <p role="alert" className="nutrition-error">{error}</p>}
      <footer className="nutrition-sheet-actions"><button type="button" className="nutrition-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="app-button app-button--primary" disabled={busy}>{busy ? 'Saving…' : 'Save references'}</button></footer>
    </form>
  </NutritionDialog>;
}
function NutrientDetails({ nutrient, days, recommendations = [], onClose }) {
  const [selected, setSelected] = useState(nutrient.history.at(-1)?.date);
  const current = nutrient.history.find(point => point.date === selected);
  const target = nutrient.target;
  const maximum = Math.max(1, ...nutrient.history.map(point => point.amount || 0), target?.amount || 0);
  const remaining = current?.amount == null || !target ? null : Math.max(0, Number(target.amount) - current.amount);
  return <NutritionDialog title={nutrient.name} description={nutrient.description} onClose={onClose}>
    <div className="nutrition-form nutrient-details">
      <section className="nutrient-detail-hero"><span className={`nutrient-symbol nutrient-${nutrient.group.toLowerCase()}`}><NutrientIcon nutrient={nutrient} size={28} /></span><p className="nutrition-eyebrow">RECORDED {days === 1 ? 'INTAKE' : `${days}-DAY TOTAL`}</p><p className="nutrient-detail-number"><MetricValue value={nutrient.recordedTotal} maximumFractionDigits={3} /><span>{nutrient.unit}</span></p>
        <p className="nutrition-caption">{target ? `${target.manual ? 'Manual' : target.kind} daily ${target.kind === 'LIMIT' ? 'limit: less than' : 'reference:'} ${nutrientNumber(target.amount)} ${nutrient.unit}` : 'No applicable target. Set reference details to see supported adult tracking references.'}</p>
      </section>
      <section aria-label={`${nutrient.name} recorded history`} className="nutrient-history">
        <h3>Recorded history</h3><p className="nutrition-caption">Select a day. Gaps mean unknown, not zero.</p>
        <label className="nutrition-field">History date<select aria-label="History date" className="nutrition-field-control" value={selected || ''} onChange={event => setSelected(event.target.value)}>{nutrient.history.map(point => <option value={point.date} key={point.date}>{point.date}</option>)}</select></label>
        <div className="nutrient-history-chart">{nutrient.history.map((point, index) => <button type="button" key={point.date} aria-pressed={selected === point.date} onClick={() => setSelected(point.date)} aria-label={`${point.date}: ${point.amount == null ? 'not available' : `${nutrientNumber(point.amount)} ${nutrient.unit}`}`}>
          <span className={`nutrient-history-bar${point.amount == null ? ' is-unknown' : ''}`} style={{ height: point.amount == null ? '3px' : `${Math.max(point.amount > 0 ? 2 : 0, point.amount / maximum * 100)}%` }} /><small>{nutrient.history.length <= 10 || index % 7 === 0 || index === nutrient.history.length - 1 ? new Date(`${point.date}T12:00:00`).getDate() : ''}</small>
        </button>)}</div>
        <p role="status" className="nutrient-history-readout"><time>{selected}</time><strong>{nutrientNumber(current?.amount)} {nutrient.unit}</strong><span>{current?.knownEntries || 0}/{current?.mealCount || 0} logged entries have this nutrient{current?.estimated ? ' · includes estimates' : ''}</span></p>
        {remaining != null && <p className="nutrition-caption">{target.kind === 'LIMIT' ? 'Remaining before the daily limit' : 'Below the daily reference by'}: {nutrientNumber(remaining)} {nutrient.unit}. Other unlogged foods may change this.</p>}
        <details><summary className="nutrition-caption">History as a table</summary><div className="nutrient-table-wrap"><table><thead><tr><th>Date</th><th>{nutrient.unit}</th><th>Entry coverage</th></tr></thead><tbody>{nutrient.history.map(point => <tr key={point.date}><th>{point.date}</th><td>{nutrientNumber(point.amount)}</td><td>{point.knownEntries}/{point.mealCount}</td></tr>)}</tbody></table></div></details>
      </section>
      <section><h3>Main contributors</h3>{nutrient.contributors.length ? <ul className="nutrient-contributors">{nutrient.contributors.map(item => <li key={item.entryId}><div><strong>{item.food}</strong><small>{item.date} · {item.serving || 'Saved serving'} · {item.source === 'AI_ESTIMATED' ? 'AI estimate' : item.source?.replaceAll('_', ' ') || 'Unknown source'}</small>{item.reference && <small>{item.reference}</small>}</div><span>{nutrientNumber(item.amount)} {nutrient.unit}</span></li>)}</ul> : <p className="nutrition-caption">No logged foods report this nutrient yet. Add a food with a label, database value or reviewed estimate.</p>}</section>
      {recommendations.length > 0 && <section><h3>From your saved foods</h3>{recommendations.map(item => <div className="nutrient-recommendation" key={item.entryId}><strong>{item.food}</strong><p>{item.serving} · {item.calories} kcal · {item.proteinGrams} g protein</p><p>{nutrientNumber(item.nutrients?.[nutrient.key]?.amount)} {nutrient.unit} {nutrient.name.toLowerCase()} · {item.reason}</p></div>)}</section>}
      <p className="nutrition-caption">{nutrient.knownEntries}/{nutrient.mealCount} logged entries report this nutrient. {nutrient.estimatedEntries > 0 ? `${nutrient.estimatedEntries} are AI-estimated. ` : ''}Missing data can understate intake. Low recorded intake does not establish a deficiency.</p>
      {days > 1 && <p className="nutrition-caption">{nutrient.belowReferenceDays} covered logged days below the current reference; {nutrient.overLimitDays} recorded days exceeded an applicable limit. These counts do not establish complete daily intake.</p>}
      {target && <p className="nutrition-caption">{target.source}{target.upperLimit ? ` · Upper limit ${nutrientNumber(target.upperLimit)} ${nutrient.unit} (${target.upperLimitSource})` : ''}</p>}
    </div>
  </NutritionDialog>;
}
export default function NutrientInsights({ date, reloadKey }) {
  const [range, setRange] = useState(1);
  const [group, setGroup] = useState('ALL');
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    let active = true;
    getNutrientInsights(offsetDate(date, 1 - range), date).then(response => {
      if (active) setState({ loading: false, data: response.data?.data || null, error: '' });
    }).catch(() => { if (active) setState({ loading: false, data: null, error: 'Nutrient insights could not load. Your food diary is still available.' }); });
    return () => { active = false; };
  }, [date, range, reloadKey, revision]);
  const data = state.data;
  const changeRange = value => { setState(current => ({ ...current, loading: true, error: '' })); setSelected(null); setRange(value); };
  const selectedNutrient = data?.nutrients.find(item => item.key === selected);
  return <section className="nutrient-insights" aria-labelledby="nutrient-insights-title">
    <header className="nutrition-section-heading"><div><p className="nutrition-eyebrow">BEYOND MACROS</p><h2 id="nutrient-insights-title">Nutrient Insights</h2></div><button type="button" className="nutrition-text-action" aria-label="Edit nutrient reference settings" disabled={!data || state.loading} onClick={() => setSettingsOpen(true)}><Settings2 size={20} /></button></header>
    <div className="nutrition-segmented nutrient-ranges" role="group" aria-label="Nutrient date range">{[[1, date === new Date().toLocaleDateString('en-CA') ? 'Today' : 'Selected day'], [7, 'Last 7 days'], [30, 'Last 30 days']].map(([value, label]) => <button type="button" key={value} aria-pressed={range === value} onClick={() => changeRange(value)}>{label}</button>)}</div>
    <div className="nutrient-filters" role="group" aria-label="Nutrient category">{groups.map(([key, name]) => <button type="button" key={key} aria-pressed={group === key} onClick={() => setGroup(key)}>{name}</button>)}</div>
    {state.loading ? <Skeleton label="Loading nutrient insights" /> : state.error ? <div role="alert" className="nutrition-error">{state.error}<button type="button" className="nutrition-secondary" onClick={() => { setState(current => ({ ...current, loading: true })); setRevision(value => value + 1); }}>Retry</button></div> : data && <>
      <p className="nutrition-caption">{data.startDate} – {data.endDate} · Food logged on {data.loggedDays}/{data.calendarDays} days. {range > 1 ? 'Cards show average intake on days with nutrient data.' : 'Only recorded nutrients are counted.'}</p>
      {!data.nutrients.some(item => item.target) && <p className="nutrient-setup">Tracking is ready. <button type="button" onClick={() => setSettingsOpen(true)}>Review reference settings</button> for supported adult daily references.</p>}
      <div className="nutrient-grid">{data.nutrients.filter(item => group === 'ALL' || item.group === group).map(item => {
        const value = range === 1 ? item.recordedTotal : item.averageRecorded;
        const limit = item.key === 'SODIUM';
        const progress = value == null || !item.target ? null : Math.min(100, Number(value) / Number(item.target.amount) * 100);
        const over = limit && value != null && item.target && value >= item.target.amount;
        return <button type="button" key={item.key} className={`nutrition-surface nutrient-card nutrient-${item.group.toLowerCase()}${over ? ' nutrient-over-limit' : ''}`} onClick={() => setSelected(item.key)}>
          <span className="nutrient-card-heading"><span><NutrientIcon nutrient={item} />{item.name}</span><ChevronRight size={15} aria-hidden="true" /></span>
          <span className="nutrient-card-number"><MetricValue value={value} maximumFractionDigits={2} /><small>{item.unit}</small></span>
          <span className="nutrient-target-label">{item.target ? `${limit ? 'Limit < ' : item.target.manual ? 'Manual ' : `${item.target.kind} `}${nutrientNumber(item.target.amount)} ${item.unit}${range > 1 ? '/day' : ''}` : 'Reference not set'}</span>
          {progress != null && <span className="nutrient-track" role="progressbar" aria-label={`${item.name} ${limit ? 'recorded toward limit' : 'recorded reference progress'}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={`${nutrientNumber(value)} of ${nutrientNumber(item.target.amount)} ${item.unit}; ${limit ? 'limit, not a goal' : 'recorded intake only'}`}><i style={{ width: `${progress}%` }} /></span>}
          <span className="nutrient-coverage">{item.knownEntries}/{item.mealCount} entries · {item.estimatedEntries ? 'includes estimates' : value == null ? 'not available' : 'reported values'}</span>
          {over && <span className="nutrient-status">Recorded limit reached</span>}
          {!limit && progress === 100 && <span className="nutrient-status">Logged reference reached</span>}
        </button>;
      })}</div>
      <p className="nutrition-caption">Missing entries are unknown, not zero. Entry coverage does not prove a complete food diary. No deficiency diagnosis or combined health score.</p>
      <section className="nutrition-surface nutrient-guidance"><h3>Food ideas</h3><p className="nutrition-caption">{data.recommendationNote || 'Open a nutrient for its food contributors. Suggestions use saved nutrition only.'}</p>{data.recommendations?.map(item => <div className="nutrient-recommendation" key={item.entryId}><strong>{item.food}</strong><p>{item.serving} · {item.calories} kcal · {item.proteinGrams} g protein</p><p>{item.reason}</p><p>{Object.entries(item.nutrients || {}).filter(([, value]) => value.amount != null && value.amount > 0).slice(0, 3).map(([key, value]) => `${NUTRIENTS.find(item => item[0] === key)?.[1] || key}: ${nutrientNumber(value.amount)} ${value.unit}`).join(' ? ')}</p><small className="nutrition-caption">{Object.values(item.nutrients || {}).some(value => value.source === 'AI_ESTIMATED') ? 'Includes saved AI estimates · review' : 'Uses saved nutrition values · review'}</small></div>)}</section>
    </>}
    {selectedNutrient && <NutrientDetails key={selected} nutrient={selectedNutrient} days={range} recommendations={data.recommendations?.filter(item => item.nutrients?.[selected]?.amount != null) || []} onClose={() => setSelected(null)} />}
    {settingsOpen && <TargetSettings settings={data?.preferences} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); setRevision(value => value + 1); }} />}
  </section>;
}
