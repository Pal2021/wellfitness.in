import { useId } from 'react';

/** Decorative identity. Processing motion is tied exclusively to a pending request. */
export default function CoachPresence({ processing = false, compact = false }) {
  const id = useId();
  return <span className={`coach-presence${processing ? ' is-processing' : ''}${compact ? ' is-compact' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 160 160" fill="none">
      <defs>
        <radialGradient id={`${id}-sphere`} cx="0" cy="0" r="1" gradientTransform="translate(53 42) rotate(53) scale(122)">
          <stop stopColor="var(--color-protein)" stopOpacity=".45" />
          <stop offset=".45" stopColor="var(--color-accent-primary)" stopOpacity=".13" />
          <stop offset="1" stopColor="var(--color-surface)" />
        </radialGradient>
        <linearGradient id={`${id}-edge`} x1="37" y1="28" x2="125" y2="141" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--color-protein)" />
          <stop offset=".55" stopColor="var(--color-text-secondary)" stopOpacity=".2" />
          <stop offset="1" stopColor="var(--color-accent-primary)" stopOpacity=".7" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="80" r="64" fill={`url(#${id}-sphere)`} stroke={`url(#${id}-edge)`} />
      <g className="coach-presence__orbit" stroke={`url(#${id}-edge)`} strokeWidth="1.15">
        <ellipse cx="80" cy="80" rx="62" ry="25" transform="rotate(-32 80 80)" />
        <ellipse cx="80" cy="80" rx="32" ry="62" transform="rotate(-32 80 80)" />
        <ellipse cx="80" cy="80" rx="57" ry="46" transform="rotate(42 80 80)" opacity=".6" />
      </g>
      <path d="M43 55c12-17 34-23 52-18" stroke="var(--color-protein)" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
      <circle cx="80" cy="80" r="5" fill="var(--color-protein)" fillOpacity=".7" />
    </svg>
  </span>;
}
