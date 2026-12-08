// CSS is the single source of truth, including light-mode overrides.
const token = (name) => `var(--color-${name})`;
export const colors = {
  primary: { DEFAULT: token('primary'), light: token('primary-light'), dark: token('primary-dark') },
  secondary: { DEFAULT: token('secondary'), light: token('secondary-light'), dark: token('secondary-dark') },
  accent: { DEFAULT: token('ai'), light: token('ai'), dark: token('ai') },
  bg: { primary: token('bg-primary'), secondary: token('bg-secondary'), tertiary: token('bg-tertiary'), card: token('bg-card'), elevated: token('bg-elevated') },
  surface: token('surface'), border: { DEFAULT: token('border'), light: token('border-light') },
  text: { primary: token('text-primary'), secondary: token('text-secondary'), muted: token('text-muted'), inverse: token('on-primary') },
  semantic: { success: token('success'), warning: token('warning'), error: token('error'), info: token('primary') },
};
export const gradients = { primary: token('primary'), accent: token('ai'), dark: token('bg-primary') };
