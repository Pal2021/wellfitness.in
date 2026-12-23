/**
 * AppCard — Reusable card container component
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {'default'|'elevated'|'glass'|'featured'} [props.variant='default']
 * @param {string} [props.className]
 */
export default function AppCard({
  children,
  variant = 'default',
  className = '',
  onClick,
  onKeyDown,
  ...rest
}) {
  const variantClass = {
    default: 'card',
    elevated: 'card-elevated',
    glass: 'card',
    featured: 'card card-featured',
  }[variant] || 'card';
  const actionable = typeof onClick === 'function';

  return (
    <div
      {...rest}
      role={actionable ? rest.role || 'button' : rest.role}
      tabIndex={actionable ? rest.tabIndex ?? 0 : rest.tabIndex}
      onClick={onClick}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (actionable && !event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick(event);
        }
      }}
      className={`${variantClass} ${actionable ? 'card-interactive' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
