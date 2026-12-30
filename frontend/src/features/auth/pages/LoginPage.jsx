import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowUpRight,
  LoaderCircle,
} from "lucide-react";
import { login as apiLogin, googleAuth } from "../../../services/apiClient";
import { useAuth } from "../../../common/context/AuthContext";
import { GoogleLogin } from "@react-oauth/google";
import "./LoginPage.css";
import { finishAuthentication } from "../../../common/guestIntent";
import BrandLogo from '../../../common/components/BrandLogo';

import AuthStory from '../components/AuthStory';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const requestPending = useRef(false);

  /* ── State ───────────────────────────────── */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /* ── Submit (Email Flow) ─────────────────── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || requestPending.current) return;
    setError("");

    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }

    requestPending.current = true;
    setLoading(true);
    try {
      const res = await apiLogin({ email, password });
      const payloadData = res.data?.data || res.data;
      const { token, ...user } = payloadData;
      login(token, user);

      finishAuthentication(navigate, user);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Invalid credentials. Please try again.";
      setError(msg);
    } finally {
      requestPending.current = false;
      setLoading(false);
    }
  };

  /* ── Google Flow (OAuth2.0) ─────────────── */
  const handleGoogleSuccess = async (credentialResponse) => {
    if (requestPending.current) return;
    requestPending.current = true;
    setLoading(true);
    setError("");
    document.body.style.cursor = "wait";
    try {
      const res = await googleAuth(credentialResponse.credential);
      const payloadData = res.data?.data || res.data;
      const { token, ...user } = payloadData;
      login(token, user);

      finishAuthentication(navigate, user);
    } catch (err) {
      console.error(err);
      setError("Google sign-in failed. Try again.");
    } finally {
      document.body.style.cursor = "default";
      requestPending.current = false;
      setLoading(false);
    }
  };

  const handleGoogleError = () => {
    setError("Google Sign-In cancelled.");
  };

  const googleContainer = useRef(null);
  const [googleWidth, setGoogleWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setGoogleWidth(Math.min(400, Math.floor(entry.contentRect.width)));
    });
    observer.observe(googleContainer.current);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="wf-login">
      <header className="wf-login__header">
        <Link to="/" className="wf-login__brand" aria-label="Wellfitness home">
          <BrandLogo />
        </Link>
        <Link to="/" className="wf-login__back">
          <ArrowLeft size={16} aria-hidden="true" /> Back to home
        </Link>
      </header>
      <div className="wf-login__layout">
        <AuthStory />
        <section className="wf-login__card" aria-labelledby="login-title">
          <div className="wf-login__card-heading">
            <h1 id="login-title">Welcome back.</h1>
            <p>Sign in to your Wellfitness account.</p>
          </div>
          <div className="wf-login__alternatives">
            <div className="wf-login__google" ref={googleContainer}>
              {googleWidth > 0 && (
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  theme="outline"
                  size="large"
                  width={googleWidth}
                  shape="rectangular"
                  text="continue_with_google"
                />
              )}
            </div>
          </div>
          <div className="wf-login__divider">
            <span />
            or log in with email
            <span />
          </div>
          <form
            onSubmit={handleSubmit}
            className="wf-login__form"
            aria-busy={loading}
          >
            <div className="wf-login__field">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>
            <div className="wf-login__field">
              <label htmlFor="login-password">Password</label>
              <div className="wf-login__password">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  aria-describedby={error ? "login-error" : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>
            {error && (
              <p id="login-error" role="alert" className="wf-login__error">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="wf-login__submit"
            >
              {loading ? (
                <>
                  <LoaderCircle
                    size={19}
                    className="wf-login__spinner"
                    aria-hidden="true"
                  />{" "}
                  Signing in...
                </>
              ) : (
                <>
                  Log in <ArrowUpRight size={19} aria-hidden="true" />
                </>
              )}
            </button>
          </form>
          <p className="wf-login__signup">
            New to Wellfitness?{" "}
            <Link to="/register">
              Create an account <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
