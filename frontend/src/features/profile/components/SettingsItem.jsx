import { createElement } from 'react';
import { ChevronRight } from 'lucide-react';

export default function SettingsItem({ icon, label, value, detail, onClick, disabled = false, destructive = false, ariaLabel }) {
  const content = <>{icon && <span className="profile-row-icon">{createElement(icon, { size: 19, 'aria-hidden': true })}</span>}
    <span className="profile-row-content"><span className="profile-row-label">{label}</span>{detail && <span className="profile-row-detail">{detail}</span>}</span>
    {value && <span className="profile-row-value">{value}</span>}
    {onClick && <ChevronRight size={17} aria-hidden="true" className="profile-row-chevron" />}</>;
  const className = `profile-setting-row${destructive ? ' is-destructive' : ''}`;
  return onClick ? <button type="button" className={className} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>{content}</button>
    : <div className={className}>{content}</div>;
}
