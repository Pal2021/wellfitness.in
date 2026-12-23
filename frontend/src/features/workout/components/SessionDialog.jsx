import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useDialogFocus from '../../../common/hooks/useDialogFocus';

export default function SessionDialog({ title, id, onClose, busy = false, children }) {
  const ref = useRef(null);
  useDialogFocus(ref, onClose, busy);
  return createPortal(<div className="session-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className="session-dialog">
      <header><h2 id={id}>{title}</h2><button type="button" className="session-icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={21} /></button></header>
      {children}
    </section>
  </div>, document.body);
}
