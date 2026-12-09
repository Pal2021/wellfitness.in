import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  UserRound,
  Target,
  Settings2,
  Moon,
  Sun,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import useDialogFocus from "../hooks/useDialogFocus";
import BrandLogo from './BrandLogo';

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
function AccountMenu({ onClose }) {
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
        className="account-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
      >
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
  return (
    <header className="app-header">
      <Link to="/dashboard" className="app-header__brand">
        <BrandLogo />
      </Link>
      <div className="flex items-center gap-3">
        {!isAuthenticated && (
          <span className="text-xs text-muted">Demo preview</span>
        )}
        <button
          className="account-trigger"
          onClick={() => setOpen(true)}
          aria-label="Open profile and account menu"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <Avatar key={user?.profilePhotoUrl} user={user} />
        </button>
      </div>
      {open &&
        createPortal(
          <AccountMenu onClose={() => setOpen(false)} />,
          document.body,
        )}
    </header>
  );
}
