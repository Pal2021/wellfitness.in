import { createElement } from 'react';
import { ArrowUpRight } from 'lucide-react';

export default function QuickAction({ icon: Icon, label, detail, onClick }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-h-21 w-full items-center gap-3 rounded-xl border p-4 text-left transition hover:border-brand/40 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-brand" style={{ background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' }}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">{createElement(Icon, { size: 20, 'aria-hidden': true })}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold" style={{ color: 'var(--color-text-primary)' }}>{label}</span><span className="mt-0.5 block text-xs" style={{ color: 'var(--color-text-secondary)' }}>{detail}</span></span>
      <ArrowUpRight size={17} className="shrink-0 text-brand" aria-hidden="true" />
    </button>
  );
}
