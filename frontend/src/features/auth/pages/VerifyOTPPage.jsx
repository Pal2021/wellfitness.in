import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../../../common/context/AuthContext";
import { finishAuthentication } from "../../../common/guestIntent";
import { verifyEmailOtp, sendEmailOtp } from "../../../services/apiClient";
import OTPInput from "../../../common/components/OTPInput";
import BrandLogo from '../../../common/components/BrandLogo';

import AuthStory from '../components/AuthStory';
import './LoginPage.css';

export default function VerifyOTPPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const pending = useRef(false);
  const [resending, setResending] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Resend state
  const [countdown, setCountdown] = useState(60);
  const [resendMsg, setResendMsg] = useState("");

  // Target identifier
  const [targetIdentifier, setTargetIdentifier] = useState("");
  const changeOtp = useCallback((value) => {
    setOtp(value);
    setError('');
  }, []);

  useEffect(() => {
    const pendingEmail = localStorage.getItem("pendingEmail");
    if (!pendingEmail) {
      navigate("/register", { replace: true });
      return;
    }
    setTargetIdentifier(pendingEmail);
  }, [navigate]);

  // Countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
      return () => clearInterval(timer);
    }
  }, [countdown]);

  const handleVerify = async (e) => {
    e?.preventDefault();
    if (pending.current) return;
    if (otp.length !== 6) {
      setError("Please enter all 6 digits.");
      return;
    }

    pending.current = true;
    setLoading(true);
    setError("");
    setResendMsg("");

    try {
      const res = await verifyEmailOtp({ email: targetIdentifier, otp });
      const payloadData = res.data?.data || res.data;
      const { token, ...user } = payloadData;
      localStorage.removeItem("pendingEmail");
      sessionStorage.removeItem("pendingToken");
      login(token, user);
      finishAuthentication(navigate, user);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || "Invalid OTP. Try again.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || pending.current) return;
    pending.current = true;
    setResending(true);

    setError("");
    setResendMsg("");

    try {
      await sendEmailOtp(targetIdentifier);
      setResendMsg("Code resent!");
      setCountdown(60);
    } catch {
      setError("Failed to resend. Try again later.");
    } finally {
      pending.current = false;
      setResending(false);
    }
  };

  return (
    <main className="wf-login">
      <header className="wf-login__header">
        <Link to="/" className="wf-login__brand" aria-label="WellFitness home"><BrandLogo /></Link>
        <Link to="/register" className="wf-login__back"><ArrowLeft size={16} aria-hidden="true" /> Back</Link>
      </header>
      <div className="wf-login__layout">
        <AuthStory />
        <section className="wf-login__card" aria-labelledby="verify-title">
          <div className="wf-login__card-heading">
            <h1 id="verify-title">Check your email.</h1>
            <p>Enter the 6-digit code sent to <strong>{targetIdentifier}</strong>.</p>
          </div>
          <form className="auth-verify-form" onSubmit={handleVerify} aria-busy={loading}>
            <OTPInput length={6} onChange={changeOtp} error={!!error} disabled={loading || resending} />
            {error && <p role="alert" className="wf-login__error">{error}</p>}
            {resendMsg && <p role="status" className="auth-success">{resendMsg}</p>}
            <button type="submit" disabled={loading || resending || otp.length !== 6} className="wf-login__submit">
              {loading ? "Verifying..." : "Verify email"}
            </button>
          </form>
          <div className="auth-resend">
            <span>Didn't receive the code?</span>
            <button type="button" onClick={handleResend} disabled={countdown > 0 || resending || loading}>
              {resending ? "Sending code..." : countdown > 0 ? `Resend in ${countdown}s` : "Resend code"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
