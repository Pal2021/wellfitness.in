import { Minus, Plus, Timer } from 'lucide-react';
import { formatClock } from '../utils/sessionMetrics';

export default function SessionRestTimer({ remaining, duration, preference, onPreferenceChange, onAdjust, onSkip, finished }) {
  const running = remaining > 0;
  const progress = running ? Math.min(1, remaining / Math.max(1, duration)) : 0;
  return <section className={`session-rest${running ? ' is-running' : ''}${running && remaining <= 10 ? ' is-ending' : ''}`} aria-label="Rest between sets">
    <div className="session-rest__heading"><h2><Timer size={18} aria-hidden="true" />Rest</h2><label><span className="sr-only">Rest duration for the next saved set</span><select aria-label="Rest duration" value={preference} onChange={(event) => onPreferenceChange(Number(event.target.value))}>{[60, 90, 105, 120, 180].map((seconds) => <option key={seconds} value={seconds}>{formatClock(seconds)}</option>)}</select></label></div>
    <div className="session-rest__body"><div className="session-rest__dial">
      <svg viewBox="0 0 160 160" aria-hidden="true"><circle className="session-rest__track" cx="80" cy="80" r="70" /><circle className="session-rest__arc" style={{ opacity: progress > 0 ? 1 : 0 }} cx="80" cy="80" r="70" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} transform="rotate(-90 80 80)" /></svg>
      <div><strong role="timer" aria-live="off" aria-label="Rest time remaining">{formatClock(running ? remaining : 0)}</strong><span>{running ? 'Remaining' : finished ? 'Ready for your next set' : 'Starts after a saved set'}</span></div>
    </div><div className="session-rest__adjust"><button type="button" className="session-icon-button" aria-label="Subtract 15 seconds of rest" onClick={() => onAdjust(-15)} disabled={!running}><Minus size={17} /><span>15s</span></button><button type="button" className="session-icon-button" aria-label="Add 15 seconds of rest" onClick={() => onAdjust(15)} disabled={!running}><Plus size={17} /><span>15s</span></button></div></div>
    {running && <button type="button" className="session-secondary session-rest__skip" onClick={onSkip}>Skip rest</button>}
    {!running && <p className="session-rest__idle">{finished ? 'Ready for your next set.' : 'Starts automatically after a saved set.'}</p>}
    <span className="sr-only" role="status">{finished ? 'Rest complete. Ready for your next set.' : ''}</span>
  </section>;
}
