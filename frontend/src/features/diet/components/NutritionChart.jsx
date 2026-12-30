import { useState } from 'react';
import { ChartNoAxesColumn } from 'lucide-react';
import { mealDistribution } from '../utils/nutritionPresentation';
import MetricValue from '../../../common/components/MetricValue';

const metrics = [['calories', 'Energy', 'kcal', 'energy'], ['proteinGrams', 'Protein', 'g', 'protein'], ['carbsGrams', 'Carbs', 'g', 'carbs'], ['fatGrams', 'Fat', 'g', 'fat']];
export default function NutritionChart({ entries }) {
  const [metric, setMetric] = useState('calories');
  const [, label, unit, tone] = metrics.find(([key]) => key === metric);
  const values = mealDistribution(entries, metric);
  const maximum = Math.max(1, ...values.map((item) => item.value));
  const missing = values.reduce((sum, item) => sum + item.missing, 0);
  return <section className={`nutrition-chart nutrition-surface nutrition-tone-${tone}`} aria-labelledby="nutrition-chart-title">
    <header className="nutrition-card-heading"><h2 id="nutrition-chart-title"><ChartNoAxesColumn size={18} aria-hidden="true" />Intake by meal</h2><span className="nutrition-caption">Selected day</span></header>
    <div className="nutrition-segmented" role="group" aria-label="Chart nutrient">{metrics.map(([key, name]) => <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{name}</button>)}</div>
    <figure><div className="nutrition-chart-plot" aria-label={`${label} by meal in ${unit}`} role="img"><div className="nutrition-chart-grid" aria-hidden="true"><span /><span /><span /></div>{values.map((item) => <div className="nutrition-chart-column" key={item.label}><span className="nutrition-chart-number"><MetricValue value={item.count && item.missing === item.count ? null : item.value} maximumFractionDigits={1} /></span><div className="nutrition-chart-track"><span style={{ height: `${item.value / maximum * 100}%` }} /></div><span className="nutrition-chart-label">{item.label}</span></div>)}</div>
      <figcaption className="nutrition-caption">{entries.length === 0 ? 'Log food to see how your intake adds up.' : `${label} logged in ${unit}.${missing ? ` ${missing} ${missing === 1 ? 'entry has' : 'entries have'} no value; totals include entered values only.` : ''}`}</figcaption>
      <div className="sr-only"><table><caption>{label} by meal</caption><thead><tr><th>Meal</th><th>Logged {unit}</th><th>Entries missing this value</th></tr></thead><tbody>{values.map((item) => <tr key={item.label}><th>{item.label}</th><td>{item.value}</td><td>{item.missing}</td></tr>)}</tbody></table></div>
    </figure>
  </section>;
}
