import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, RotateCcw, X } from "lucide-react";
import useDialogFocus from "../../../common/hooks/useDialogFocus";
import { moveSummaryCard, normalizeSummaryLayout } from "../utils/dashboardMetrics";

const labels = {
  nutrition: "Nutrition overview",
  weekly: "Weekly training activity",
  progress: "Records and body weight",
  recent: "Recent activity",
  coach: "AI Coach shortcut",
};

export default function CustomizeSummary({ layout, onChange, onClose, coachAvailable }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const [closing, setClosing] = useState(false);
  const dismiss = () => {
    if (closing) return;
    setClosing(true);
    timer.current = window.setTimeout(onClose, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250);
  };
  useDialogFocus(ref, dismiss);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const available = layout.filter((item) => item.id !== "coach" || coachAvailable);
  return createPortal(
    <div className="summary-customize-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
      <section ref={ref} role="dialog" aria-modal="true" aria-labelledby="summary-customize-title" tabIndex={-1}
        className={`summary-customize${closing ? " is-closing" : ""}`}>
        <span className="summary-customize__handle" aria-hidden="true" />
        <div className="summary-customize__header">
          <div><h2 id="summary-customize-title">Customize Summary</h2><p>Choose and order the cards you want to see.</p></div>
          <button type="button" className="icon-button" onClick={dismiss} aria-label="Close customization"><X size={20} /></button>
        </div>
        <p className="summary-customize__note">Daily Goals and Today’s Workout stay visible.</p>
        <ul className="summary-customize__list">
          {available.map(({ id, visible }, index) => (
            <li key={id}>
              <label><input type="checkbox" checked={visible} onChange={() => onChange(layout.map((item) => item.id === id ? { ...item, visible: !visible } : item))} />
                <span>{labels[id]}</span></label>
              <div className="summary-customize__move">
                <button type="button" disabled={index === 0} onClick={() => onChange(moveSummaryCard(layout, id, -1, available.map((item) => item.id)))} aria-label={`Move ${labels[id]} up`}><ArrowUp size={18} /></button>
                <button type="button" disabled={index === available.length - 1} onClick={() => onChange(moveSummaryCard(layout, id, 1, available.map((item) => item.id)))} aria-label={`Move ${labels[id]} down`}><ArrowDown size={18} /></button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="app-button app-button--secondary summary-customize__reset" onClick={() => onChange(normalizeSummaryLayout(null))}>
          <RotateCcw size={18} aria-hidden="true" /> Restore default layout
        </button>
      </section>
    </div>, document.body,
  );
}
