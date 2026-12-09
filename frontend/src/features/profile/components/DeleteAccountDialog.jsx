import { useRef, useState } from 'react';
import useDialogFocus from '../../../common/hooks/useDialogFocus';
import { deleteProfile } from '../../../services/apiClient';

export default function DeleteAccountDialog({ onClose, onDeleted }) {
  const dialogRef = useRef(null);
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  useDialogFocus(dialogRef, onClose, deleting);

  const submit = async (event) => {
    event.preventDefault();
    if (deleting || confirmation !== 'DELETE') return;
    setDeleting(true);
    setError('');
    try {
      await deleteProfile(confirmation);
    } catch (failure) {
      setError(failure?.response?.data?.message || 'Could not delete your account. Please try again.');
      setDeleting(false);
      return;
    }
    // Remove workout drafts belonging to this account before the full-page sign-out.
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('workout_')) localStorage.removeItem(key);
    }
    onDeleted();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-description" aria-busy={deleting} className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[10px] border border-line bg-panel p-5 text-ink">
        <h2 id="delete-account-title" className="text-xl font-semibold">Delete account?</h2>
        <p id="delete-account-description" className="mt-3 text-sm text-muted">Permanently delete your profile, plans, workouts, custom exercises, nutrition diary, measurements and AI usage. This cannot be undone. You can register again to test onboarding.</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm" htmlFor="delete-confirmation">Type DELETE to confirm</label>
          <input id="delete-confirmation" autoComplete="off" spellCheck={false} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={deleting} className="h-12 w-full rounded-[10px] border border-control bg-elevated px-3 focus:outline-2 focus:outline-brand" />
          {error && <p role="alert" className="text-sm text-negative">{error}</p>}
          <div className="flex gap-3">
            <button type="button" disabled={deleting} onClick={onClose} className="min-h-12 flex-1 rounded-[10px] border border-control disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={deleting || confirmation !== 'DELETE'} className="min-h-12 flex-1 rounded-[10px] border border-negative/40 bg-negative/10 px-3 font-semibold text-negative disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete permanently'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
