import { NUTRIENTS } from '../utils/nutrients';
import '../styles/nutrients.css';

export default function NutrientFields({ values = {}, onChange, disabled = false }) {
  return <details className="nutrition-estimate nutrient-editor">
    <summary>Vitamins, minerals &amp; fiber <span>Optional</span></summary>
    <p className="nutrition-caption">For the consumed serving. Leave unknown values blank; enter 0 only when confirmed. Estimates are labeled per nutrient.</p>
    <div className="nutrient-editor-grid">{NUTRIENTS.map(([key, name, unit]) => {
      const value = values?.[key];
      return <label key={key} className="nutrition-field">{name} ({unit})
        <input aria-label={`${name} (${unit})`} type="number" min="0" max="1000000" step="any" inputMode="decimal" disabled={disabled} value={value?.amount ?? ''}
          onChange={event => onChange({ ...values, [key]: { amount: event.target.value === '' ? null : Number(event.target.value), unit, source: event.target.value === '' ? 'UNKNOWN' : 'USER_PROVIDED', reference: null } })}
          className="nutrition-field-control" />
        <small className="nutrition-caption">{value?.amount == null ? 'Not available' : value.source === 'AI_ESTIMATED' ? 'AI estimate · review' : value.source === 'DATABASE' ? 'Food database · may be incomplete' : value.source === 'PRODUCT_LABEL' ? 'Product label' : 'User provided'}</small>
        {value?.amount != null && <select aria-label={`${name} source`} className="nutrition-field-control" disabled={disabled} value={value.source || 'UNKNOWN'} onChange={event => onChange({ ...values, [key]: { ...value, source: event.target.value, reference: null } })}>
          {['DATABASE', 'AI_ESTIMATED'].includes(value.source) && <option value={value.source}>{value.source === 'DATABASE' ? 'Food database' : 'AI estimate'}</option>}
          <option value="USER_PROVIDED">User provided</option><option value="PRODUCT_LABEL">Label entered by you</option><option value="UNKNOWN">Unknown source</option>
        </select>}
      </label>;
    })}</div>
  </details>;
}
