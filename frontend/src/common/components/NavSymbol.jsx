// Original WellFitness symbols. One 24px grid and stroke across phone and desktop.
export default function NavSymbol({ name, size = 24, className = '' }) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size}
    fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" className={`nav-symbol ${className}`} data-symbol={name}>
    {name === 'summary' && <><path d="M12 2a10 10 0 1 0 10 10" /><path d="M12 6a6 6 0 1 0 6 6" /><path d="M12 10a2 2 0 1 0 2 2" /><path d="M12 2v3m6-1 2 2" /></>}
    {name === 'workout' && <><path d="M8 12h8M3 9v6m18-6v6" /><rect x="5" y="6" width="3" height="12" rx="1" /><rect x="16" y="6" width="3" height="12" rx="1" /></>}
    {name === 'nutrition' && <><path d="M3 12h18c0 5-3.5 8-9 8s-9-3-9-8Zm4 8v1m10-1v1" /><path d="M12 10V7c0-3 2-4 5-4 0 3-2 5-5 5M9 9C6 9 5 7 5 4c3 0 5 2 5 5" /></>}
    {name === 'ai' && <><rect x="3" y="3" width="18" height="18" rx="6" /><path d="m12 7 1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5L12 7Z" /></>}
  </svg>;
}
