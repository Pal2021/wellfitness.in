import { RefreshCw } from "lucide-react";
import useAiUsage from "../hooks/useAiUsage";
import {
  AI_USAGE_CHANGED,
  formatCountdown,
  secondsUntilReset,
} from "../utils/aiUsage";

export default function AiUsageNotice({ className = "" }) {
  const { usage, loading, error, now } = useAiUsage();
  const seconds = usage ? secondsUntilReset(usage.resetAt, now) : 0;
  const retry = () => window.dispatchEvent(new Event(AI_USAGE_CHANGED));
  return (
    <aside
      aria-label="Daily AI allowance"
      className={`text-xs leading-5 text-muted ${className}`}
    >
      {loading ? (
        <p role="status" className="text-muted">
          Loading AI allowance…
        </p>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-muted">AI allowance is temporarily unavailable.</p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex min-h-11 items-center gap-1.5 text-brand"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : usage?.unlimited ? (
        <p role="status" aria-live="polite">
          Unlimited AI access · usage is monitored.
        </p>
      ) : seconds === 0 ? (
        <p role="status" className="text-muted">
          Refreshing today's AI allowance…
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
            <p
              aria-live="polite"
              aria-atomic="true"
              title="Daily calls are shared across Coach, nutrition estimates, and meal ideas."
            >
              <span className="font-medium tabular-nums text-ink">
                {usage.remainingActions} / {usage.dailyActions}
              </span>{" "}
              AI calls left today
            </p>
            <p className="flex items-center gap-1.5">
              Resets in
              <span
                role="timer"
                aria-label="Time until daily AI allowance resets"
                aria-live="off"
                className="tabular-nums"
              >
                {formatCountdown(seconds)}
              </span>
            </p>
          </div>
          {(usage.remainingActions === 0 || usage.remainingTokens === 0) && (
            <p className="mt-1 text-attention">
              Daily AI allowance reached. Renews when the countdown ends.
            </p>
          )}
        </>
      )}
    </aside>
  );
}
