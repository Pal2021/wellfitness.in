export function aiErrorMessage(error, fallback = 'The AI request could not be completed.') {
  const payload = error?.response?.data;
  const message = payload?.message || error?.message || fallback;
  if (payload?.error !== 'AI_DAILY_LIMIT' || !payload.data?.resetAt) return message;
  const reset = new Date(payload.data.resetAt);
  if (Number.isNaN(reset.getTime())) return message;
  const localReset = reset.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
  return `${message} Your allowance resets ${localReset}.`;
}
