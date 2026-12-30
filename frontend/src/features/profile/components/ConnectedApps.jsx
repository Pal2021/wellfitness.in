import { useEffect, useState } from 'react';
import { Unplug } from 'lucide-react';
import api from '../../../services/api';

export default function ConnectedApps() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.get('/profile/connected-apps').then(({ data }) => { if (active) setData(data); })
      .catch(() => { if (active) setError('Connected apps could not be loaded.'); });
    return () => { active = false; };
  }, []);
  async function disconnect() {
    if (!window.confirm('Disconnect ChatGPT? It will lose access immediately.')) return;
    setBusy(true); setError('');
    try {
      await api.delete('/profile/connected-apps/chatgpt');
      setData({ enabled: true, apps: [] });
    } catch { setError('Could not disconnect. Please try again.'); }
    finally { setBusy(false); }
  }
  if (!data?.enabled && !error) return null;
  return <section className="mt-6 rounded-[20px] border border-line bg-panel p-5" aria-labelledby="connected-apps-title">
    <h2 id="connected-apps-title" className="text-lg font-semibold">Connected Apps</h2>
    {error && <p className="mt-3 text-sm text-negative" role="alert">{error}</p>}
    {data?.apps?.length ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold">ChatGPT</h3><p className="text-sm text-muted">Only the read and optional write permissions you approved</p></div>
      <button type="button" className="app-button app-button--secondary" disabled={busy} onClick={disconnect}>
        <Unplug size={16} aria-hidden="true" />{busy ? 'Disconnecting…' : 'Disconnect'}
      </button>
    </div> : data && <p className="mt-3 text-sm text-muted">No connected apps.</p>}
  </section>;
}
