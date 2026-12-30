import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import {
  register as apiRegister,
  googleAuth,
} from "../../../services/apiClient";
import { GoogleLogin } from "@react-oauth/google";
import BrandLogo from '../../../common/components/BrandLogo';
import { useAuth } from "../../../common/context/AuthContext";
import { finishAuthentication } from "../../../common/guestIntent";
import "./RegisterPage.css";
import "./LoginPage.css";

import AuthStory from '../components/AuthStory';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const requestPending = useRef(false);

  /* ── Form state ──────────────────────────── */
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  /* ── UI state ────────────────────────────── */
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const googleContainer = useRef(null);
  const [googleWidth, setGoogleWidth] = useState(0);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setGoogleWidth(Math.min(400, Math.floor(entry.contentRect.width)));
    });
    observer.observe(googleContainer.current);
    return () => observer.disconnect();
  }, []);

  /* ── Validation ──────────────────────────── */
  const validate = () => {
    const errs = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!email.trim()) {
      errs.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = "Enter a valid email";
    }
    if (!password) {
      errs.password = "Password is required";
    } else if (password.length < 8) {
      errs.password = "Minimum 8 characters";
    }
    if (password !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /* ── Submit ──────────────────────────────── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || requestPending.current) return;
    setFormError("");
    if (!validate()) {
      requestAnimationFrame(() => e.target.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    requestPending.current = true;
    setLoading(true);
    try {
      // Step 1: Register via Spring Boot (sends verification email behind the scenes)
      const res = await apiRegister({ name, email, password });
      const payloadData = res.data?.data || res.data;
      const { token } = payloadData;

      // Step 2: Store pending details and navigate to OTP Verification
      sessionStorage.setItem("pendingToken", token);
      localStorage.setItem("pendingEmail", email);

      navigate("/verify-otp?type=email");
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Registration failed. Please try again.";
      setFormError(msg);
    } finally {
      requestPending.current = false;
      setLoading(false);
    }
  };

  /* ── Google (OAuth2.0) ───────────────────── */
  const handleGoogleSuccess = async (credentialResponse) => {
    if (requestPending.current) return;
    requestPending.current = true;
    setLoading(true);
    setFormError("");
    document.body.style.cursor = "wait";
    try {
      const res = await googleAuth(credentialResponse.credential);
      const payloadData = res.data?.data || res.data;
      const { token, ...user } = payloadData;
      login(token, user);

      finishAuthentication(navigate, user);
    } catch (err) {
      console.error(err);
      setFormError("Google sign-in failed. Try again.");
    } finally {
      document.body.style.cursor = "default";
      requestPending.current = false;
      setLoading(false);
    }
  };

  const handleGoogleError = () => {
    setFormError("Google Sign-In cancelled.");
  };

  return (
    <main className="wf-login">
      <header className="wf-login__header">
        <Link to="/" className="wf-login__brand">
          <BrandLogo />
        </Link>
        <Link to="/login" className="wf-login__back">
          <ArrowLeft size={16} /> Log in
        </Link>
      </header>
      <div className="wf-login__layout">
        <AuthStory />
        <section className="wf-login__card" aria-labelledby="register-title">
          <div className="wf-login__card-heading">
            <h1 id="register-title">Create your account.</h1>
            <p>A place for your training, nutrition, and progress.</p>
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
            or sign up with email
            <span />
          </div>
          <form
            onSubmit={handleSubmit}
            className="wf-login__form"
            aria-busy={loading}
            noValidate
          >
            <div className="wf-login__field">
              <label htmlFor="reg-name">Full name</label>
              <input
                id="reg-name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "reg-name-error" : undefined}
              />
              {errors.name && (
                <p id="reg-name-error" className="wf-login__error">
                  {errors.name}
                </p>
              )}
            </div>
            <div className="wf-login__field">
              <label htmlFor="reg-email">Email address</label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "reg-email-error" : undefined}
              />
              {errors.email && (
                <p id="reg-email-error" className="wf-login__error">
                  {errors.email}
                </p>
              )}
            </div>
            <div className="wf-login__field">
              <label htmlFor="reg-password">Password</label>
              <div className="wf-login__password">
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!errors.password}
                  aria-describedby="reg-password-help"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <p
                id="reg-password-help"
                className={
                  errors.password
                    ? "wf-login__error"
                    : "text-xs text-muted mt-2"
                }
              >
                {errors.password || "Use at least 8 characters."}
              </p>
            </div>
            <div className="wf-login__field">
              <label htmlFor="reg-confirm">Confirm password</label>
              <div className="wf-login__password">
                <input
                  id="reg-confirm"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={!!errors.confirmPassword}
                  aria-describedby={
                    errors.confirmPassword ? "reg-confirm-error" : undefined
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  aria-label={
                    showConfirm
                      ? "Hide confirmation password"
                      : "Show confirmation password"
                  }
                  aria-pressed={showConfirm}
                >
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p id="reg-confirm-error" className="wf-login__error">
                  {errors.confirmPassword}
                </p>
              )}
            </div>
            {formError && (
              <p role="alert" className="wf-login__error">
                {formError}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="wf-login__submit"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>
          <p className="wf-login__signup">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
