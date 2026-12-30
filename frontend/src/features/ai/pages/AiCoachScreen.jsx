import NavSymbol from '../../../common/components/NavSymbol';
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowUp,
  Dumbbell,
  HeartPulse,
  LoaderCircle,
  RotateCw,
  Sparkles,
  Utensils,
} from "lucide-react";
import { askCoach } from "../../../services/apiClient";
import { aiErrorMessage } from "../../../common/utils/aiError";
import AiUsageNotice from "../../../common/components/AiUsageNotice";
import useFeatures from "../../../common/hooks/useFeatures";
import "./AiCoachScreen.css";

const suggestions = [
  {
    icon: <Dumbbell size={19} className="mt-0.5 shrink-0 text-coach" />,
    text: "How has my strength changed recently?",
  },
  {
    icon: <Utensils size={19} className="mt-0.5 shrink-0 text-coach" />,
    text: "How has my diet looked this week?",
  },
  {
    icon: <HeartPulse size={19} className="mt-0.5 shrink-0 text-coach" />,
    text: "What should I focus on for my goal?",
  },
];

export default function AiCoachScreen() {
  const features = useFeatures();
  const location = useLocation();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(() =>
    location.state?.guestAction === "coach"
      ? location.state.question || ""
      : "",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const resumedQuestion = useRef(false);

  useEffect(() => {
    if (!messages.length && !loading) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches
      ? "auto"
      : "smooth";
    endRef.current?.scrollIntoView({ behavior, block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 144)}px`;
  }, [draft]);

  const send = async (text = draft) => {
    const question = text.trim();
    if (!features.coach) return;
    if (!question || loading || question.length > 1000) return;
    const history = messages
      .slice(-8)
      .map(({ role, content }) => ({ role, content: content.slice(0, 1500) }));
    setMessages((current) => [...current, { role: "user", content: question }]);
    setDraft("");
    setError("");
    setLoading(true);
    try {
      const response = await askCoach(question, history);
      const answer = response.data?.data?.answer;
      if (!answer) throw new Error("The coach returned an empty answer.");
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer },
      ]);
    } catch (requestError) {
      setMessages((current) => current.slice(0, -1));
      setDraft(question);
      setError(
        aiErrorMessage(
          requestError,
          "Could not reach your coach. Please try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      features.loading ||
      !features.coach ||
      resumedQuestion.current ||
      location.state?.guestAction !== "coach" ||
      !location.state.question?.trim()
    )
      return;
    resumedQuestion.current = true;
    const question = location.state.question;
    navigate(location.pathname, { replace: true, state: null });
    send(question);
    // The saved question is handled once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    location.state,
    location.pathname,
    navigate,
    features.loading,
    features.coach,
  ]);

  const onSubmit = (event) => {
    event.preventDefault();
    send();
  };

  if (features.loading)
    return (
      <main className="ai-coach-screen ai-coach-screen--loading">
        <p role="status">
          <LoaderCircle size={18} aria-hidden="true" /> Loading coach
          availability…
        </p>
      </main>
    );
  if (!features.coach)
    return (
      <main className="ai-coach-screen ai-coach-screen--unavailable">
        <section>
          <span className="ai-coach-mark">
            <NavSymbol name="ai" size={24} />
          </span>
          <h2>AI Coach is unavailable</h2>
          <p>
            Your Smart Plan, workouts, nutrition diary, and progress remain
            available.
          </p>
          <button
            type="button"
            onClick={() => navigate("/progress")}
            className="app-button app-button--primary"
          >
            View progress
          </button>
        </section>
      </main>
    );

  return (
    <main className="ai-coach-screen">
      <div className="ai-coach-thread">
        {messages.length === 0 && (
          <section className="ai-coach-empty" aria-label="Suggested questions">
            <div className="ai-coach-empty-title">
              <span className="ai-coach-mark">
                <NavSymbol name="ai" size={24} />
              </span>
              <h2>What would you like to focus on?</h2>
            </div>
            <div className="ai-coach-suggestions">
              {suggestions.map(({ icon, text }) => (
                <button
                  key={text}
                  type="button"
                  disabled={loading}
                  onClick={() => send(text)}
                  className="ai-coach-suggestion"
                >
                  {icon}
                  <span>{text}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section
          className="ai-coach-messages"
          aria-label="Conversation"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.map((message, index) => (
            <article
              key={index}
              className={`ai-coach-message ai-coach-message--${message.role}`}
            >
              {message.role === "assistant" && (
                <span className="ai-coach-message-mark">
                  <Sparkles size={15} aria-hidden="true" />
                </span>
              )}
              <div className="ai-coach-bubble">
                <p>{message.content}</p>
              </div>
            </article>
          ))}
          {loading && (
            <div className="ai-coach-message ai-coach-message--assistant">
              <span className="ai-coach-message-mark">
                <Sparkles size={15} aria-hidden="true" />
              </span>
              <div
                className="ai-coach-bubble ai-coach-bubble--loading"
                role="status"
              >
                <span className="ai-coach-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>Reviewing your activity…</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </section>

        <div className="coach-composer ai-coach-composer">
          {error && (
            <div className="ai-coach-error" role="alert">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => send(draft)}
                disabled={!draft.trim() || loading}
              >
                <RotateCw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          )}
          <AiUsageNotice className="ai-coach-usage" />
          <form onSubmit={onSubmit} className="ai-coach-input-shell">
            <label htmlFor="coach-question" className="sr-only">
              Ask your AI Coach
            </label>
            <textarea
              ref={inputRef}
              id="coach-question"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              maxLength={1000}
              rows={1}
              placeholder="Message your coach"
              className="ai-coach-input"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={!draft.trim() || loading}
              aria-label="Send message"
              className="ai-coach-send"
            >
              <ArrowUp size={19} strokeWidth={2.5} />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
