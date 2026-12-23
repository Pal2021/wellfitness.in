import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../src/common/context/AuthContext";
import { FeatureContext } from "../src/common/context/FeatureContext";
import { ThemeProvider } from "../src/common/context/ThemeContext";
import AppHeader from "../src/common/components/AppHeader";
import BottomNav from "../src/common/components/BottomNav";
import SideNav from "../src/common/components/SideNav";
import AiCoachScreen from "../src/features/ai/pages/AiCoachScreen";
import api from "../src/services/api";
import "../src/index.css";

const params = new URLSearchParams(window.location.search);
const scenario = params.get("state") || "empty";
const profile = {
  id: "phase8-preview",
  name: "Coach Preview",
  email: "preview@example.test",
};
const now = Date.now();
let failNext = scenario === "error";

if (import.meta.env.DEV) {
  if (window.location.host !== "127.0.0.1:5175")
    throw new Error("Use the isolated origin http://127.0.0.1:5175");
  localStorage.setItem("authToken", "isolated-phase8-preview");
  localStorage.setItem(
    "wellfitness-theme",
    params.get("theme") === "light" ? "light" : "dark",
  );
  api.defaults.adapter = async (config) => {
    const path = config.url;
    if (config.method === "get" && path === "/profile")
      return response(config, profile);
    if (config.method === "get" && path === "/ai/usage")
      return response(config, {
        dailyActions: 50,
        usedActions: 9,
        remainingActions: 41,
        dailyTokens: 50000,
        remainingTokens: 42000,
        resetAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
        serverNow: new Date(now).toISOString(),
      });
    if (config.method === "post" && path === "/coach/ask") {
      if (failNext) {
        failNext = false;
        const error = new Error("The preview request failed. Try again.");
        error.response = {
          status: 503,
          data: { message: error.message, error: "FIXTURE_ERROR" },
        };
        throw error;
      }
      if (scenario === "loading")
        await new Promise((resolve) => setTimeout(resolve, 30000));
      else await new Promise((resolve) => setTimeout(resolve, 500));
      return response(config, {
        answer:
          "Your recent training looks consistent. Keep your next step practical: focus on one movement or meal habit at a time, and compare it with your own saved activity.",
      });
    }
    throw new Error(
      `Preview blocked unexpected API request: ${config.method} ${path}`,
    );
  };
}

function response(config, data) {
  return { data: { data }, status: 200, statusText: "OK", headers: {}, config };
}

export default function PreviewApp() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <SideNav
        isCollapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <div className="app-workspace">
        <AppHeader />
        <div className="app-content">
          <div className="route-view">
            <AiCoachScreen />
          </div>
        </div>
      </div>
      <BottomNav />
    </div>
  );
}

if (import.meta.env.DEV) {
  window.__aiCoachPreviewRoot ??= createRoot(document.getElementById("root"));
  window.__aiCoachPreviewRoot.render(
    <AuthProvider>
      <ThemeProvider>
        <FeatureContext.Provider
          value={{
            loading: false,
            enabled: true,
            coach: scenario !== "unavailable",
          }}
        >
          <MemoryRouter initialEntries={[initialEntryFor(scenario)]}>
            <PreviewApp />
          </MemoryRouter>
        </FeatureContext.Provider>
      </ThemeProvider>
    </AuthProvider>,
  );
}

function initialEntryFor(state) {
  if (state === "conversation" || state === "error" || state === "loading") {
    return {
      pathname: "/ai-coach",
      state: {
        guestAction: "coach",
        question: "What should I focus on this week?",
      },
    };
  }
  return "/ai-coach";
}
