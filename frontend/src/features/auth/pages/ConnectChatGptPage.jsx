import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../common/context/AuthContext';
import api from '../../../services/api';
import { resolveOAuthOrigin } from '../../../services/oauthOrigin';

export default function ConnectChatGptPage() {
  const { isAuthenticated, isLoading, token } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function continueLink() {
    if (!isAuthenticated) {
      sessionStorage.setItem('wellfitness_oauth_resume', '1');
      navigate('/login'); return;
    }
    setBusy(true); setError('');
    try {
      // A separate request avoids app API interceptors logging the user out on a linking failure.
      const origin = resolveOAuthOrigin(import.meta.env.VITE_MCP_OAUTH_ORIGIN, api.defaults.baseURL, window.location.origin);
      const context = await fetch(`${origin}/oauth2/link/context`, { credentials: 'include', cache: 'no-store' });
      if (!context.ok) throw new Error('Start connecting again from ChatGPT.');
      const { csrf } = await context.json();
      const response = await fetch(`${origin}/oauth2/link/session`, {
        method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${token}`, 'X-CSRF-TOKEN': csrf },
      });
      if (!response.ok) throw new Error('Could not link. Sign in with a verified account and try again.');
      const { redirect } = await response.json();
      const destination = new URL(redirect);
      if (destination.origin !== origin || destination.pathname !== '/oauth2/authorize') throw new Error('Invalid authorization destination.');
      sessionStorage.removeItem('wellfitness_oauth_resume');
      window.location.assign(destination.href);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <main className="mx-auto max-w-md px-4 py-16">
    <ShieldCheck size={36} className="text-brand" aria-hidden="true" />
    <h1 className="mt-6 text-[34px] font-bold leading-tight">Connect ChatGPT</h1>
    <p className="mt-4 text-muted">Continue with your WellFitness account, then choose read permissions and optional nutrition or workout write access.</p>
    <p className="mt-3 text-sm text-muted">Write access lets ChatGPT log or correct records you request. Disconnect anytime in Profile → Connected Apps.</p>
    {error && <p role="alert" className="mt-4 text-negative">{error}</p>}
    <button type="button" disabled={busy || isLoading} onClick={continueLink} className="app-button app-button--primary mt-8 w-full">
      {busy ? 'Connecting…' : isAuthenticated ? 'Continue to permissions' : 'Sign in to WellFitness'}
    </button>
  </main>;
}
