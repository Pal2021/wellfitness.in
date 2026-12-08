export const AI_USAGE_CHANGED = 'wellfitness:ai-usage-changed';

export function secondsUntilReset(resetAt, now) {
  const remaining = new Date(resetAt).getTime() - now;
  return Number.isFinite(remaining) ? Math.max(0, Math.ceil(remaining / 1000)) : 0;
}

export function formatCountdown(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return [hours, minutes, safe % 60].map((part) => String(part).padStart(2, '0')).join(':');
}
