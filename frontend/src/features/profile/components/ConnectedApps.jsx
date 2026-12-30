import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Unplug } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../../services/api';
import AppButton from '../../../common/components/AppButton';
import ProfileDialog from './ProfileDialog';
import SettingsGroup from './SettingsGroup';

export default function ConnectedApps() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [disconnectError, setDisconnectError] = useState('');
  const [feedback, setFeedback] = useState('');
  const pending = useRef(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await api.get('/profile/connected-apps');
      if (typeof response.data?.enabled !== 'boolean' || !Array.isArray(response.data?.apps)) throw new Error('Connection status unavailable');
      setData(response.data);
    }
    catch { setError('Connected applications could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const disconnect = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setDisconnectError('');
    try {
      await api.delete('/profile/connected-apps/chatgpt');
      setData({ enabled: true, apps: [] }); setConfirm(false); setFeedback('ChatGPT disconnected.');
    } catch { setDisconnectError('Could not disconnect. Please try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const connected = Boolean(data?.apps?.length);
  return <SettingsGroup title="Connected applications">
    {loading ? <div role="status" aria-label="Loading connected applications" className="profile-section-padding"><span className="skeleton profile-skeleton-line" /></div>
      : error ? <div className="profile-section-padding"><p role="alert" className="profile-error">{error}</p><AppButton variant="text" onClick={load}>Retry connected apps</AppButton></div>
      : !data?.enabled ? <div className="profile-section-padding"><p className="profile-help">ChatGPT account linking is not available on this server.</p></div>
      : <div className="profile-connection">
        <div className="profile-connection-heading"><span className="profile-connection-icon"><Link size={23} aria-hidden="true" /></span><div><h3>ChatGPT</h3><p>{connected ? 'Connected to your WellFitness account' : 'Not connected'}</p></div>
          <span className={`profile-connection-status${connected ? ' is-connected' : ''}`}>{connected ? 'Connected' : 'Not connected'}</span></div>
        <details className="profile-permissions"><summary>Permissions & privacy</summary><p>ChatGPT can read saved fitness data you approve. Optional write permissions allow meals, nutrition goals, private exercises and workout sets to be added or corrected when you request it.</p>
          <p>Only the permissions you approved apply. To change access, disconnect and reconnect in ChatGPT. Disconnecting stops future access; it does not remove information already shared with ChatGPT.</p></details>
        {connected ? <AppButton variant="secondary" onClick={() => { setDisconnectError(''); setConfirm(true); }}><Unplug size={16} aria-hidden="true" />Disconnect</AppButton>
          : <AppButton variant="secondary" onClick={() => navigate('/chatgpt')}>Connection guide</AppButton>}
      </div>}
    {feedback && <p role="status" className="profile-section-feedback">{feedback}</p>}
    {confirm && <ProfileDialog title="Disconnect ChatGPT?" description="ChatGPT will lose access to your WellFitness account. You can reconnect and choose permissions again later." busy={busy} onClose={() => setConfirm(false)}>
      {disconnectError && <p role="alert" className="profile-error">{disconnectError}</p>}
      <div className="profile-sheet-actions"><AppButton variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</AppButton>
        <AppButton variant="destructive" loading={busy} onClick={disconnect}>Disconnect ChatGPT</AppButton></div>
    </ProfileDialog>}
  </SettingsGroup>;
}
