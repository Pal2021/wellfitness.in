import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate, useLocation, useNavigationType } from "react-router-dom";
import { AuthProvider, useAuth } from "./common/context/AuthContext";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { ThemeProvider } from "./common/context/ThemeContext";
import BottomNav from "./common/components/BottomNav";
import FeatureProvider from "./common/context/FeatureProvider";
import SideNav from "./common/components/SideNav";
import { getPrimarySection } from "./common/navigation";

// ── Feature page imports ───────────────────────────────
import GuestPreview from "./features/guest/GuestPreview";
import LandingPage from "./features/landing/pages/LandingPage";
import PublicInfoPage from "./features/public/PublicInfoPage";
import { saveGuestAction } from "./common/guestIntent";
import LoginPage from "./features/auth/pages/LoginPage";
import ConnectChatGptPage from "./features/auth/pages/ConnectChatGptPage";
import RegisterPage from "./features/auth/pages/RegisterPage";
import VerifyOTPPage from "./features/auth/pages/VerifyOTPPage";
const OnboardingScreen = lazy(() => import("./features/onboarding/pages/OnboardingScreen"));
import DashboardScreen from "./features/dashboard/pages/DashboardScreen";
import WorkoutScreen from "./features/workout/pages/WorkoutScreen";
const WorkoutLogScreen = lazy(() => import("./features/workout/pages/WorkoutLogScreen"));
import HistoryScreen from "./features/workout/pages/HistoryScreen";
import ExercisesScreen from "./features/exercise/pages/ExercisesScreen";
import ExerciseDetailScreen from "./features/exercise/pages/ExerciseDetailScreen";
import SplitScreen from "./features/split/pages/SplitScreen";
import ProfileScreen from "./features/profile/pages/ProfileScreen";
import ProgressScreen from "./features/progress/pages/ProgressScreen";
import BodyWeightScreen from "./features/progress/pages/BodyWeightScreen";
import AiCoachScreen from "./features/ai/pages/AiCoachScreen";
import DietScreen from "./features/diet/pages/DietScreen";
const AddFoodScreen = lazy(() => import("./features/diet/pages/AddFoodScreen"));

// ──────────────────────────────────────────────
// ProtectedRoute — redirects to /login if unauthenticated
// ──────────────────────────────────────────────
function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-4 border-[var(--color-primary)] border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

import AppHeader from "./common/components/AppHeader";

// ──────────────────────────────────────────────
// ProtectedLayout — responsive shell:
//   Mobile/tablet (<1024px): floating BottomNav
//   Desktop (1024px and above): SideNav and content workspace
// ──────────────────────────────────────────────
const savedScroll = new Map();
function ProtectedLayout() {
  const { isLoading } = useAuth();
  const { pathname, search, hash } = useLocation();
  const navigationType = useNavigationType();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => localStorage.getItem("sidebar_collapsed") === "true");
  const toggle = () => setIsSidebarCollapsed((previous) => {
    localStorage.setItem("sidebar_collapsed", String(!previous));
    return !previous;
  });
  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = previous; };
  }, []);
  useLayoutEffect(() => {
    const route = `${pathname}${search}`;
    const frame = requestAnimationFrame(() => {
      if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, (getPrimarySection(pathname) || navigationType === 'POP') ? savedScroll.get(route) || 0 : 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      savedScroll.set(route, window.scrollY);
    };
  }, [pathname, search, hash, navigationType]);
  if (isLoading) return <div role="status" className="p-6 text-muted">Loading your account…</div>;
  return <div className={`app-shell${isSidebarCollapsed ? ' sidebar-collapsed' : ''}${pathname === '/workout/log' ? ' workout-focus' : ''}`}>
    <a href="#app-content" className="skip-link">Skip to content</a>
    <SideNav isCollapsed={isSidebarCollapsed} onToggle={toggle} />
    <div className="app-workspace"><AppHeader /><div id="app-content" tabIndex={-1} className="app-content"><div key={pathname} className={`route-view${navigationType === 'POP' ? ' route-view--back' : ''}`}><Outlet /></div></div></div>
    {pathname !== '/workout/log' && <BottomNav />}
  </div>;
}

function FeaturePage({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <GuestPreview />;
}

function GuestWorkoutRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    saveGuestAction('workout');
    navigate('/register', { replace: true });
  }, [navigate]);
  return null;
}

function WorkoutLogRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (!isAuthenticated) return <GuestWorkoutRedirect />;
  return <Suspense fallback={<div role="status" className="p-6 text-muted">Loading your workout...</div>}><WorkoutLogScreen /></Suspense>;
}

// Root route (Landing vs Dashboard)
// ──────────────────────────────────────────────

// ──────────────────────────────────────────────
// App
// ──────────────────────────────────────────────
function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/chatgpt" element={<PublicInfoPage page="chatgpt" />} />
      <Route path="/privacy" element={<PublicInfoPage page="privacy" />} />
      <Route path="/terms" element={<PublicInfoPage page="terms" />} />
      <Route path="/support" element={<PublicInfoPage page="support" />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/connect/chatgpt" element={<ConnectChatGptPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-otp" element={<VerifyOTPPage />} />

      {/* Onboarding — no bottom nav */}
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <Suspense fallback={<div role="status" className="p-4 text-muted">Loading your plan setup…</div>}><OnboardingScreen /></Suspense>
          </ProtectedRoute>
        }
      />

      {/* Feature routes share the persistent application shell. */}
      <Route element={<ProtectedLayout />}>
      <Route
        path="/dashboard"
        element={
          <FeaturePage>
            <DashboardScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/workout"
        element={
          <FeaturePage>
            <WorkoutScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/workout/log"
        element={
          <WorkoutLogRoute />
        }
      />
      <Route
        path="/workout/history"
        element={
          <FeaturePage>
            <HistoryScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/exercises"
        element={
          <FeaturePage>
            <ExercisesScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/exercises/:id"
        element={
          <FeaturePage>
            <ExerciseDetailScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/splits"
        element={
          <FeaturePage>
            <SplitScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/profile"
        element={
          <FeaturePage>
            <ProfileScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/progress"
        element={
          <FeaturePage>
            <ProgressScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/ai-coach"
        element={
          <FeaturePage>
            <AiCoachScreen />
          </FeaturePage>
        }
      />
      <Route path="/weight" element={<ProtectedRoute><BodyWeightScreen /></ProtectedRoute>} />
      <Route
        path="/diet"
        element={
          <FeaturePage>
            <DietScreen />
          </FeaturePage>
        }
      />
      <Route
        path="/diet/add"
        element={
          <FeaturePage>
            <Suspense fallback={<div role="status" className="p-6 text-muted">Loading food logging...</div>}><AddFoodScreen /></Suspense>
          </FeaturePage>
        }
      />

      </Route>
      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

class AppErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Application render failed:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-panel px-6 text-center text-ink">
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="max-w-md text-sm text-muted">The page could not be displayed. Reload it to try again.</p>
          <button onClick={() => window.location.reload()} className="rounded-xl bg-brand px-5 py-3 font-bold text-onbrand">Reload page</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const googleClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    "473083426303-lo1u95qd7ptter1pshqe3eaqqutbqgkl.apps.googleusercontent.com";
  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <ThemeProvider>
        <BrowserRouter>
          <AppErrorBoundary>
            <AuthProvider>
              <FeatureProvider><AppRoutes /></FeatureProvider>
            </AuthProvider>
          </AppErrorBoundary>
        </BrowserRouter>
      </ThemeProvider>
    </GoogleOAuthProvider>
  );
}
