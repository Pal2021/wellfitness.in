import { useRef, useState } from 'react';
import ProfileDialog from './ProfileDialog';
import AppButton from '../../../common/components/AppButton';
import AppInput from '../../../common/components/AppInput';
import { deleteProfile } from '../../../services/apiClient';

export default function DeleteAccountDialog({ onClose, onDeleted }) {
  const pending = useRef(false);
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (pending.current || confirmation !== 'DELETE') return;
    pending.current = true;
    setDeleting(true);
    setError('');
    try {
      await deleteProfile(confirmation);
    } catch (failure) {
      setError(failure?.response?.data?.message || 'Could not delete your account. Please try again.');
      setDeleting(false);
      pending.current = false;
      return;
    }
    // Remove workout drafts belonging to this account before the full-page sign-out.
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('workout_')) localStorage.removeItem(key);
    }
    onDeleted();
  };

  return (
    <ProfileDialog title="Delete account?" description="Permanently delete your profile, plans, workouts, custom exercises, nutrition diary, measurements and AI usage. ChatGPT account access is also removed. This cannot be undone." busy={deleting} onClose={onClose}>
      <form onSubmit={submit} className="profile-form">
        <AppInput name="delete-confirmation" label="Type DELETE to confirm" data-autofocus autoComplete="off" spellCheck={false} value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={deleting} />
        {error && <p role="alert" className="profile-error">{error}</p>}
        <footer className="profile-sheet-actions"><AppButton variant="secondary" disabled={deleting} onClick={onClose}>Cancel</AppButton>
          <AppButton variant="destructive" type="submit" loading={deleting} disabled={confirmation !== 'DELETE'}>Delete permanently</AppButton></footer>
      </form>
    </ProfileDialog>
  );
}
