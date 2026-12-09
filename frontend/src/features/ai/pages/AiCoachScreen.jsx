import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUp, Dumbbell, HeartPulse, Sparkles, Utensils } from 'lucide-react';
import { askCoach } from '../../../services/apiClient';
import { aiErrorMessage } from '../../../common/utils/aiError';
import AiUsageNotice from '../../../common/components/AiUsageNotice';
import useFeatures from '../../../common/hooks/useFeatures';

const suggestions = [
  { icon: <Dumbbell size={19} className="mt-0.5 shrink-0 text-coach" />, text: 'How has my strength changed recently?' },
  { icon: <Utensils size={19} className="mt-0.5 shrink-0 text-coach" />, text: 'How has my diet looked this week?' },
  { icon: <HeartPulse size={19} className="mt-0.5 shrink-0 text-coach" />, text: 'What should I focus on for my goal?' },
];

export default function AiCoachScreen() {
  const features = useFeatures();
  const location = useLocation();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(() => location.state?.guestAction === 'coach' ? location.state.question || '' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);
  const resumedQuestion = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const send = async (text = draft) => {
    const question = text.trim();
    if (!features.coach) return;
    if (!question || loading || question.length > 1000) return;
    const history = messages.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 1500) }));
    setMessages((current) => [...current, { role: 'user', content: question }]);
    setDraft('');
    setError('');
    setLoading(true);
    try {
      const response = await askCoach(question, history);
      const answer = response.data?.data?.answer;
      if (!answer) throw new Error('The coach returned an empty answer.');
      setMessages((current) => [...current, { role: 'assistant', content: answer }]);
    } catch (requestError) {
      setMessages((current) => current.slice(0, -1));
      setDraft(question);
      setError(aiErrorMessage(requestError, 'Could not reach your coach. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (features.loading || !features.coach || resumedQuestion.current || location.state?.guestAction !== 'coach' || !location.state.question?.trim()) return;
    resumedQuestion.current = true;
    const question = location.state.question;
    navigate(location.pathname, { replace: true, state: null });
    send(question);
  // The saved question is handled once when the screen opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, location.pathname, navigate, features.loading, features.coach]);

  const onSubmit = (event) => {
    event.preventDefault();
    send();
  };

  if (features.loading) return <main className="p-4"><p role="status" className="text-muted">Loading feature availability…</p></main>;
  if (!features.coach) return <main className="mx-auto max-w-3xl p-4 py-8"><h1 className="text-2xl font-semibold">AI Coach is turned off</h1><p className="mt-3 text-sm text-muted">Your Smart Plan, workouts, nutrition diary, and progress remain available.</p><button type="button" onClick={() => navigate('/progress')} className="app-button app-button--primary mt-6">View progress</button></main>;

  return (
    <main className="min-h-[calc(100dvh-6rem)] px-4 pb-28 pt-6 sm:px-6 md:pb-8 md:pt-10" style={{ background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)' }}>
      <div className="mx-auto flex max-w-4xl flex-col">
        <header className="mb-6 flex items-start gap-4 sm:mb-8">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-coach-panel text-ink  "><Sparkles size={23} strokeWidth={2.4} /></span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-coach">Wellfitness AI</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">AI Coach</h1>
            <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>Ask about your training, meals, or goals. Answers can use your saved activity.</p>
          </div>
        </header>

        {messages.length === 0 && (
          <section className="rounded-xl border p-5 sm:p-7" style={{ background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' }} aria-label="Suggested questions">
            <div className="flex items-center gap-2 text-sm font-bold"><Sparkles size={16} className="text-coach" /> How can I help you today?</div>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>Ask about your workouts, nutrition or fitness progress.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              {suggestions.map(({ icon, text }) => (
                <button key={text} type="button" disabled={loading} onClick={() => send(text)} className="flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left text-sm font-semibold transition hover:border-brand/60 hover:bg-brand/5 disabled:opacity-60" style={{ borderColor: 'var(--color-border)' }}>
                  {icon}{text}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-5" aria-label="Conversation" aria-live="polite">
          {messages.map((message, index) => (
            <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[92%] rounded-xl px-4 py-3 text-sm leading-7 sm:max-w-[80%] sm:px-5 ${message.role === 'user' ? 'rounded-br-md bg-[var(--color-selected)] text-ink' : 'rounded-bl-md border'}`} style={message.role === 'assistant' ? { background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' } : undefined}>
                {message.role === 'assistant' && <span className="mb-1 block text-[10px] font-semibold uppercase tracking-widest text-coach">AI Coach</span>}
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
              </div>
            </div>
          ))}
          {loading && <div className="flex justify-start"><div role="status" className="rounded-xl border px-4 py-3 text-sm" style={{ background: 'var(--color-bg-card)', borderColor: 'var(--color-border)', color: 'var(--color-text-secondary)' }}>Checking your activity…</div></div>}
          <div ref={endRef} />
        </section>

        <div className="coach-composer mt-6 md:mt-8">
          {error && <p role="alert" className="mb-3 rounded-xl border border-negative/25 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p>}
          <AiUsageNotice className="mb-2 px-1" />
          <form onSubmit={onSubmit} className="flex items-end gap-2 rounded-xl border p-2 shadow-sm focus-within:border-brand" style={{ background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' }}>
            <label htmlFor="coach-question" className="sr-only">Ask your AI Coach</label>
            <textarea id="coach-question" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} maxLength={1000} rows={2} placeholder="Ask about your training or diet…" className="min-h-12 max-h-36 flex-1 resize-y bg-transparent px-3 py-2 text-base outline-none placeholder:opacity-50" disabled={loading} />
            <button type="submit" disabled={!draft.trim() || loading} aria-label="Send question" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coach-panel text-ink transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"><ArrowUp size={20} strokeWidth={2.6} /></button>
          </form>
        </div>
      </div>
    </main>
  );
}
