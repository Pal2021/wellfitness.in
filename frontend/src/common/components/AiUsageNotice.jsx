import { Clock3, RefreshCw, Sparkles } from 'lucide-react';
import useAiUsage from '../hooks/useAiUsage';
import { AI_USAGE_CHANGED, formatCountdown, secondsUntilReset } from '../utils/aiUsage';

export default function AiUsageNotice({ className = '' }) {
  const { usage, loading, error, now } = useAiUsage();
  const seconds = usage ? secondsUntilReset(usage.resetAt, now) : 0;
  const retry = () => window.dispatchEvent(new Event(AI_USAGE_CHANGED));
  return <aside aria-label="Daily AI allowance" className={`rounded-xl border border-line bg-panel p-4 text-sm ${className}`}>
    {loading ? <p role="status" className="text-muted">Loading AI allowance…</p>
      : error ? <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">AI allowance is temporarily unavailable.</p>
        <button type="button" onClick={retry} className="inline-flex min-h-11 items-center gap-2 text-brand"><RefreshCw size={15} aria-hidden="true" />Retry</button>
      </div>
      : seconds === 0 ? <p role="status" className="text-muted">Refreshing today's AI allowance…</p>
        : <>
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <p className="flex items-center gap-2 text-ink"><Sparkles size={16} className="text-coach" aria-hidden="true" />
              <span><strong className="tabular-nums">{usage.remainingActions} / {usage.dailyActions}</strong> AI calls remaining today</span>
            </p>
            <p className="flex items-center gap-2 text-muted"><Clock3 size={15} aria-hidden="true" />Resets in
              <span role="timer" aria-label="Time until daily AI allowance resets" aria-live="off" className="font-medium tabular-nums text-ink">{formatCountdown(seconds)}</span>
            </p>
          </div>
          <p className="mt-2 text-xs text-muted">{usage.remainingTokens.toLocaleString()} tokens remaining · Shared across Coach, nutrition estimates, and meal ideas.</p>
          {(usage.remainingActions === 0 || usage.remainingTokens === 0) && <p className="mt-2 text-xs text-attention">Daily AI allowance reached. Your allowance renews when the countdown ends.</p>}
        </>}
  </aside>;
}
