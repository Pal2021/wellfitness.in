/**
 * SectionLabel — Section heading with optional action
 *
 * @param {Object} props
 * @param {string} props.label
 * @param {React.ReactNode} [props.action]
 * @param {string} [props.className]
 */
export default function SectionLabel({ label, action, className = '' }) {
  return (
    <div className={`section-label flex items-center justify-between ${className}`}>
      <h2 className="type-headline">
        {label}
      </h2>
      {action && <div>{action}</div>}
    </div>
  );
}
