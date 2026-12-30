/** Animate the real value's reveal; never count through invented fitness readings. */
export default function MetricValue({ value, maximumFractionDigits = 0 }) {
  const available = value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
  const text = available ? Number(value).toLocaleString(undefined, { maximumFractionDigits }) : '\u2014';
  return <span className="metric-value" key={text}>{text}</span>;
}
