import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentPlan } from "../../../services/apiClient";
import { label } from "../../onboarding/planningForm";

export default function PersonalPlanSummary() {
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    getCurrentPlan()
      .then((response) => {
        if (alive) {
          setPlan(response.data?.data);
          setFailed(false);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [retry]);
  const preferences = plan?.preferences;
  return (
    <section
      className="mt-6 rounded-xl border border-line bg-panel p-4 sm:p-6"
      aria-labelledby="personal-plan-title"
    >
      <h2 id="personal-plan-title" className="text-lg font-semibold">
        Personal plan
      </h2>
      {loading ? (
        <p role="status" className="mt-2 text-sm text-muted">
          Loading your plan…
        </p>
      ) : failed ? (
        <>
          <p className="mt-2 text-sm text-muted">
            Your plan details could not load.
          </p>
          <button
            className="app-button app-button--ghost mt-2"
            onClick={() => setRetry(retry + 1)}
          >
            Retry plan details
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            {preferences
              ? `${preferences.sessionMinutes} min · ${preferences.weekdays.join(", ")} · ${label(preferences.activityLevel)}`
              : "Build a Smart Plan or enter your own training and nutrition targets."}
          </p>
          {preferences?.dietaryPreferences && (
            <p className="mt-2 text-sm text-muted">
              Food preferences: {preferences.dietaryPreferences}
            </p>
          )}
          {preferences?.physicalLimitations && (
            <p className="mt-2 text-sm text-muted">
              Physical limitations: {preferences.physicalLimitations}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="app-button app-button--secondary"
              onClick={() => navigate("/onboarding")}
            >
              {preferences ? "Edit personal plan" : "Create personal plan"}
            </button>
            {preferences && (
              <button
                className="app-button app-button--ghost"
                onClick={() => navigate("/onboarding?recalculate=true")}
              >
                Recalculate recommended targets
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">
            Recalculation is a preview. Your targets stay unchanged until you
            approve and activate.
          </p>
        </>
      )}
    </section>
  );
}
