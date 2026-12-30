// Normalize paste and platform one-time-code autofill without accepting non-digits.
export function applyOtpDigits(current, text, start = 0) {
  const digits = String(text).replace(/\D/g, '').slice(0, current.length - start);
  const next = [...current];
  if (!text) next[start] = '';
  for (let i = 0; i < digits.length; i++) next[start + i] = digits[i];
  return { digits: next, focus: Math.min(current.length - 1, start + digits.length) };
}
