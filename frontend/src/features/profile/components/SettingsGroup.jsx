import { useId } from 'react';
export default function SettingsGroup({ title, action, footer, children, className = '' }) {
  const id = useId();
  return <section className={`profile-group ${className}`} aria-labelledby={id}>
    <header className="profile-group-heading"><h2 id={id} className="type-headline">{title}</h2>{action}</header>
    <div className="profile-group-surface">{children}</div>
    {footer && <p className="profile-group-footer">{footer}</p>}
  </section>;
}
