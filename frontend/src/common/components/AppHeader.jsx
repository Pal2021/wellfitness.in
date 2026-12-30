import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  UserRound,
  Target,
  Settings2,
  Moon,
  Sun,
  LogOut,
  Download,
  X,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import useDialogFocus from "../hooks/useDialogFocus";

const pageTitles = {
  "/dashboard": "Summary",
  "/workout": "Workout",
  "/diet": "Nutrition",
  "/diet/add": "Nutrition",
  "/ai-coach": "AI Coach",
  "/exercises": "Exercise library",
  "/splits": "Training plan",
  "/workout/history": "Workout history",
  "/progress": "Progress",
  "/weight": "Body weight",
  "/profile": "Profile",
};
const primaryPages = new Set(["/dashboard", "/workout", "/diet", "/ai-coach"]);

function Avatar({ user }) {
  const [failed, setFailed] = useState(false);
  const initials = user?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <span className="account-avatar">
      {user?.profilePhotoUrl && !failed ? (
        <img
          src={user.profilePhotoUrl}
          alt=""
          onError={() => setFailed(true)}
        />
      ) : (
        initials || <UserRound size={20} aria-hidden="true" />
      )}
    </span>
  );
}
function AccountMenu({ onClose, closing, installPrompt, installed, onInstallPromptConsumed }) {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const ref = useRef(null);
  useDialogFocus(ref, onClose);
  const signOut = () => {
    if (
      window.confirm(
        "Log out? You can resume saved active workouts after signing in.",
      )
    )
      logout();
  };
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(navigator.userAgent);
  const canOfferInstall = isIos || isAndroid;
  const install = async () => {
    if (!installPrompt) {
      setShowInstallHelp(true);
      return;
    }
    await installPrompt.prompt();
    onInstallPromptConsumed();
  };
  return (
    <div
      className="account-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        tabIndex={-1}
        className={`account-menu${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
      >
        <span className="account-menu__handle" aria-hidden="true" />
        <div className="account-menu__identity">
          <Avatar key={user?.profilePhotoUrl} user={user} />
          <div>
            <h2 id="account-title">{user?.name || "Explore WellFitness"}</h2>
            <p>{user?.email || "Demo preview"}</p>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close account menu"
          >
            <X size={20} />
          </button>
        </div>
        {isAuthenticated ? (
          <>
            <Link onClick={onClose} to="/profile">
              <UserRound size={18} /> My profile
            </Link>
            <Link onClick={onClose} to="/profile#profile-goal-title">
              <Target size={18} /> Fitness goals
            </Link>
            <Link onClick={onClose} to="/profile#profile-settings-title">
              <Settings2 size={18} /> Training preferences & settings
            </Link>
          </>
        ) : (
          <>
            <Link onClick={onClose} to="/register">
              <UserRound size={18} /> Create account
            </Link>
            <Link onClick={onClose} to="/login">
              Log in
            </Link>
          </>
        )}
        <button onClick={toggleTheme}>
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}{" "}
          Appearance: {theme === "dark" ? "Dark" : "Light"}
        </button>
        {canOfferInstall && !installed && <button type="button" onClick={install}><Download size={18} /> Install WellFitness</button>}
        {showInstallHelp && <p className="account-install-help" role="status">{isIos ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu and choose Install app or Add to Home screen.'}</p>}
        {isAuthenticated && (
          <button onClick={signOut} className="account-menu__logout">
            <LogOut size={18} /> Log out
          </button>
        )}
      </section>
    </div>
  );
}
export default function AppHeader() {
  const { user, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [compact, setCompact] = useState(() => window.scrollY > 64);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const closeTimer = useRef(null);
  const isPrimary = primaryPages.has(pathname);
  const title = pathname.startsWith("/exercises/") ? "Exercise" : pageTitles[pathname] || "WellFitness";
  const TitleTag = !isAuthenticated || pathname === '/diet/add' || pathname === '/workout/log' || pathname.startsWith('/exercises/') ? 'p' : 'h1';
  const close = () => {
    if (closing) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250);
  };
  useEffect(() => {
    const update = () => setCompact(window.scrollY > 64);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.clearTimeout(closeTimer.current);
    };
  }, []);
  useEffect(() => {
    const rememberPrompt = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const markInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener('beforeinstallprompt', rememberPrompt);
    window.addEventListener('appinstalled', markInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', rememberPrompt); window.removeEventListener('appinstalled', markInstalled); };
  }, []);
  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(pathname.startsWith("/exercises") || pathname.startsWith("/workout") || pathname === "/progress" || pathname === "/splits" ? "/workout" : "/dashboard");
  };
  return (
    <header className={`app-header${isPrimary ? " app-header--primary" : " app-header--nested"}${compact ? " is-compact" : ""}`}>
      <div className="app-header__title-group">
        {!isPrimary && <button type="button" className="app-header__back icon-button" onClick={goBack} aria-label={`Back from ${title}`}><ArrowLeft size={22} aria-hidden="true" /></button>}
        <div className="app-header__titles">
          <TitleTag className="app-header__large-title">{title}</TitleTag>
          <span className="app-header__compact-title" aria-hidden="true">{title}</span>
        </div>
      </div>
      <div className="app-header__trailing">
        {!isAuthenticated && (
          <span className="text-xs text-muted">Demo preview</span>
        )}
        <button
          className="account-trigger"
          onClick={() => { setClosing(false); setOpen(true); }}
          aria-label="Open profile and account menu"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <Avatar key={user?.profilePhotoUrl} user={user} />
        </button>
      </div>
      {open &&
        createPortal(
          <AccountMenu onClose={close} closing={closing} installPrompt={installPrompt} installed={installed} onInstallPromptConsumed={() => setInstallPrompt(null)} />,
          document.body,
        )}
    </header>
  );
}
