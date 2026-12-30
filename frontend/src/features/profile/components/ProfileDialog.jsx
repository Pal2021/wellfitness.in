import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useDialogFocus from '../../../common/hooks/useDialogFocus';
import useMotionClose from '../../../common/hooks/useMotionClose';

export default function ProfileDialog({ title, description, children, onClose, busy = false }) {
  const ref = useRef(null);
  const id = useId();
  const { closing, close } = useMotionClose(onClose, busy);
  useDialogFocus(ref, close, busy || closing);
  useEffect(() => { ref.current?.querySelector('[data-autofocus]')?.focus(); }, []);
  return createPortal(<div className={`profile-sheet-backdrop${closing ? ' motion-dismiss' : ''}`} onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined} aria-busy={busy || undefined} className="profile-sheet app-dialog-surface">
      <header className="profile-sheet-header"><div><h2 id={`${id}-title`} className="type-card-title">{title}</h2>{description && <p id={`${id}-description`}>{description}</p>}</div>
        <button type="button" className="profile-icon-button" onClick={close} disabled={busy || closing} aria-label="Close dialog"><X size={21} aria-hidden="true" /></button></header>
      {children}
    </section>
  </div>, document.body);
}
