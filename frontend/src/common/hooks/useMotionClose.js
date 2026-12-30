import { useCallback, useEffect, useRef, useState } from 'react';

/** Keep an existing sheet mounted briefly for dismissal; reduced motion closes immediately. */
export default function useMotionClose(onClose, busy = false) {
  const [closing, setClosing] = useState(false);
  const callback = useRef(onClose);
  useEffect(() => { callback.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!closing || busy) return;
    const timer = window.setTimeout(() => callback.current(), 180);
    return () => window.clearTimeout(timer);
  }, [closing, busy]);
  const close = useCallback(() => {
    if (busy || closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) callback.current();
    else setClosing(true);
  }, [busy, closing]);
  return { closing, close };
}
