import useDialogFocus from '../../../common/hooks/useDialogFocus';
import { useRef, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import AssetImage from '../../../common/components/AssetImage';
import { trainingImage } from '../../../common/visualAssets';
import * as splitService from '../services/splitService';

export default function ChangeSplitModal({ onClose, onSplitChanged, currentSplitName }) {
  const [templates, setTemplates] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, onClose, applying);
  useEffect(() => {
    let cancelled = false;
    splitService.getAllTemplates()
      .then((items) => { if (!cancelled) setTemplates(items); })
      .catch((requestError) => { if (!cancelled) setError(requestError.message || 'Could not load split templates.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  useEffect(() => {
    const handleKeyDown = (event) => { if (event.key === 'Escape' && !applying) onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applying, onClose]);

  const applyTemplate = async () => {
    if (!selectedId) return;
    try {
      setApplying(true);
      setError('');
      await splitService.changeSplitFromTemplate(selectedId);
      await onSplitChanged();
      onClose();
    } catch (requestError) {
      setError(requestError.message || 'Could not change your split.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[210] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" onClick={onClose} disabled={applying} aria-label="Close split templates" className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="change-split-title" className="relative flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-xl border border-line bg-panel text-ink  sm:rounded-xl">
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-elevated sm:hidden" aria-hidden="true" />
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">Choose your plan</p>
            <h2 id="change-split-title" className="text-xl font-semibold">Split templates</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">{currentSplitName ? 'Applying a template replaces your current split.' : 'Pick a starting point. You can adjust exercises later.'}</p>
          </div>
          <button type="button" onClick={onClose} disabled={applying} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-elevated text-muted"><X size={20} /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5 sm:px-6">
          {loading && <p role="status" className="py-10 text-center text-sm text-muted">Loading templates…</p>}
          {error && <div role="alert" className="rounded-xl bg-negative/10 p-3 text-sm text-negative">{error}{templates.length === 0 && <button type="button" onClick={() => { setError(''); setLoading(true); setReloadKey((value) => value + 1); }} className="ml-2 font-bold underline">Try again</button>}</div>}
          {!loading && !error && templates.length === 0 && <p className="py-10 text-center text-sm text-muted">No templates are available right now.</p>}
          {!loading && templates.map((template) => {
            const selected = selectedId === template.id;
            return <button type="button" key={template.id} onClick={() => setSelectedId(template.id)} disabled={applying} aria-pressed={selected} className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition ${selected ? 'border-brand bg-brand/10' : 'border-line bg-elevated hover:border-control'}`}>
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-brand bg-brand text-onbrand' : 'border-control'}`}>{selected && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
              <AssetImage src={trainingImage(template.name)} width={56} height={56} className="h-14 w-14 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{template.name}</span>
                {template.description && <span className="mt-1 block text-xs leading-relaxed text-muted">{template.description}</span>}
                <span className="mt-2 block text-[11px] font-bold uppercase tracking-wider text-brand">{[template.frequencyDays ? `${template.frequencyDays} days / week` : null, template.difficulty].filter(Boolean).join(' · ')}</span>
              </span>
            </button>;
          })}
        </div>

        <footer className="border-t border-line bg-panel px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
          <button type="button" onClick={applyTemplate} disabled={!selectedId || applying} className="min-h-12 w-full rounded-xl bg-brand px-5 text-sm font-semibold text-onbrand transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-45">{applying ? 'Applying split…' : 'Use selected split'}</button>
        </footer>
      </section>
    </div>
  );
}
