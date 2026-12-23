import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getAiUsage } from "../../services/apiClient";
import { AI_USAGE_CHANGED } from "../utils/aiUsage";

export default function useAiUsage() {
  const { token, isAuthenticated } = useAuth();
  const [state, setState] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    let alive = true;
    let pending = false;
    let queued = false;
    let current = null;
    let rolloverRequested = "";

    const refresh = async () => {
      if (!alive || document.visibilityState === "hidden") return;
      if (pending) {
        queued = true;
        return;
      }
      pending = true;
      try {
        const response = await getAiUsage();
        const usage = response.data?.data;
        if (
          !usage ||
          !Number.isInteger(usage.dailyActions) ||
          usage.dailyActions < 1 ||
          !Number.isInteger(usage.remainingActions) ||
          usage.remainingActions < 0 ||
          usage.remainingActions > usage.dailyActions ||
          !Number.isFinite(usage.remainingTokens) ||
          usage.remainingTokens < 0 ||
          (usage.unlimited !== undefined &&
            typeof usage.unlimited !== "boolean") ||
          !Number.isFinite(new Date(usage.resetAt).getTime()) ||
          !Number.isFinite(new Date(usage.serverNow).getTime())
        )
          throw new Error("Invalid allowance response");
        if (!alive) return;
        current = {
          usage,
          offset: new Date(usage.serverNow).getTime() - Date.now(),
        };
        setNow(Date.now());
        setState({ token, ...current, error: false });
      } catch {
        if (alive) setState({ token, error: true });
      } finally {
        pending = false;
        if (queued && alive) {
          queued = false;
          refresh();
        }
      }
    };

    refresh();
    const tick = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      const localNow = Date.now();
      setNow(localNow);
      if (
        current &&
        localNow + current.offset >=
          new Date(current.usage.resetAt).getTime() &&
        rolloverRequested !== current.usage.resetAt
      ) {
        rolloverRequested = current.usage.resetAt;
        refresh();
      }
    }, 1000);
    const poll = window.setInterval(refresh, 30000);
    window.addEventListener(AI_USAGE_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      window.clearInterval(tick);
      window.clearInterval(poll);
      window.removeEventListener(AI_USAGE_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, isAuthenticated]);

  const current = state?.token === token ? state : null;
  return { ...current, loading: !current, now: now + (current?.offset || 0) };
}
