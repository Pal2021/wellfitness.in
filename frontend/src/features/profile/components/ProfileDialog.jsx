import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useDialogFocus from '../../../common/hooks/useDialogFocus';

export default function ProfileDialog({ title, description, children, onClose, busy = false }) {
  const ref = useRef(null);
  const id = useId();
  useDialogFocus(ref, onClose, busy);
  useEffect(() => { ref.current?.querySelector('[data-autofocus]')?.focus(); }, []);
  return createPortal(<div className="profile-sheet-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined} aria-busy={busy || undefined} className="profile-sheet app-dialog-surface">
      <header className="profile-sheet-header"><div><h2 id={`${id}-title`} className="type-card-title">{title}</h2>{description && <p id={`${id}-description`}>{description}</p>}</div>
        <button type="button" className="profile-icon-button" onClick={onClose} disabled={busy} aria-label="Close dialog"><X size={21} aria-hidden="true" /></button></header>
      {children}
    </section>
  </div>, document.body);
}
