import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  addMealEntry,
  deleteMealEntry,
  getDietDay,
  getRecentMeals,
  saveNutritionTargets,
  updateMealEntry,
} from "../../../services/apiClient";
import Skeleton from "../../../common/components/Skeleton";
import DietOverview from "../components/DietOverview";
import NutritionChart from "../components/NutritionChart";
import "../styles/nutrition.css";
import { MealEditor, TargetEditor } from "../components/DietDialogs";
import MealGroup from "../components/MealGroup";
import MealIdeas from "../components/MealIdeas";

const mealTypes = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromString(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function offsetDate(value, days) {
  const date = dateFromString(value);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

function requestMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

export default function DietScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const [date, setDate] = useState(() => localDate());
  const [reloadKey, setReloadKey] = useState(0);
  const [day, setDay] = useState(null);
  const [recentMeals, setRecentMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeMeal, setActiveMeal] = useState(null);
  const [showTargets, setShowTargets] = useState(false);
  const mutationPending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const today = localDate();

  useEffect(() => {
    if (location.state?.guestAction !== "food") return;
    setActiveMeal({ mealType: "SNACK", entry: null, initialName: "" });
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    let active = true;
    getDietDay(date)
      .then((response) => {
        if (active) setDay(response.data?.data || null);
      })
      .catch((error) => {
        if (active) setLoadError(requestMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, reloadKey]);

  useEffect(() => {
    let active = true;
    getRecentMeals().then((response) => {
      if (active) setRecentMeals(response.data?.data || []);
    }).catch(() => {
      if (active) setRecentMeals([]);
    });
    return () => { active = false; };
  }, [reloadKey]);

  const changeDate = (nextDate) => {
    setDate(nextDate);
    setDay(null);
    setLoading(true);
    setLoadError("");
    setFeedback("");
  };

  const refresh = () => {
    setLoading(true);
    setLoadError("");
    setReloadKey((value) => value + 1);
  };

  const openMeal = (mealType, entry = null, initialName = "", template = null) => {
    setActionError("");
    setActiveMeal({ mealType, entry, initialName, template });
  };

  const saveMeal = async (payload) => {
    if (busy || mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setActionError("");
    try {
      if (activeMeal.entry) await updateMealEntry(activeMeal.entry.id, payload);
      else await addMealEntry(payload);
      setActiveMeal(null);
      setFeedback("Food saved.");
      refresh();
    } catch (error) {
      setActionError(requestMessage(error));
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  };

  const removeMeal = async () => {
    if (!activeMeal?.entry) return;
    if (busy || mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setActionError("");
    try {
      await deleteMealEntry(activeMeal.entry.id);
      setActiveMeal(null);
      setFeedback("Food deleted.");
      refresh();
    } catch (error) {
      setActionError(requestMessage(error));
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  };

  const saveTargets = async (payload) => {
    if (busy || mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setActionError("");
    try {
      await saveNutritionTargets(payload);
      setShowTargets(false);
      setFeedback("Targets saved.");
      refresh();
    } catch (error) {
      setActionError(requestMessage(error));
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  };

  const displayDate = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(dateFromString(date));
  const entries = day?.entries || [];

  return (
    <div className="nutrition-page">
      <main className="nutrition-content">
        <nav className="nutrition-date" aria-label="Food diary date">
          <button type="button" onClick={() => changeDate(offsetDate(date, -1))} aria-label="Previous day"><ChevronLeft size={21} /></button>
          <div><strong>{date === today ? 'Today' : 'Food diary'}</strong><time dateTime={date}>{displayDate}</time></div>
          <button type="button" onClick={() => changeDate(offsetDate(date, 1))} disabled={date >= today} aria-label="Next day"><ChevronRight size={21} /></button>
          {date !== today && <button type="button" className="nutrition-today" onClick={() => changeDate(today)}>Today</button>}
        </nav>
        {feedback && (
          <p
            role="status"
            className="nutrition-feedback"
          >
            {feedback}
          </p>
        )}
        {loadError && (
          <div
            role="alert"
            className="nutrition-error nutrition-load-error"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={refresh}
              className="nutrition-text-action"
            >
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        )}

        {loading ? (
          <Skeleton label="Loading your diary" />
        ) : (
          day && (
            <>
              <DietOverview
                totals={day.totals}
                targets={day.targets}
                onEditTargets={() => {
                  setActionError("");
                  setShowTargets(true);
                }}
              />
              <div className="nutrition-diary-layout">
                <section aria-labelledby="meals-title" className="nutrition-diary">
                  <header className="nutrition-section-heading"><h2 id="meals-title">Food diary</h2><span>{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span></header>
                  {entries.length === 0 && <p className="nutrition-empty">Start with one meal. Tap + beside a meal to log what you ate.</p>}
                  <div className="nutrition-meal-groups">{mealTypes.map((type) => <MealGroup key={type} type={type} entries={entries.filter((entry) => entry.mealType === type)} onAdd={() => openMeal(type)} onEdit={(entry) => openMeal(type, entry)} />)}</div>
                  {recentMeals.length > 0 && <section className="nutrition-recent-meals" aria-labelledby="recent-meals-title"><header><div><h3 id="recent-meals-title">Recently logged</h3><p className="nutrition-caption">Reuse saved nutrition values without an AI estimate.</p></div></header><ul>{recentMeals.map((meal) => <li key={meal.id}><div><strong>{meal.foodName}</strong><small>{meal.serving || 'Serving not specified'} · {meal.calories} kcal</small><small>{[['proteinGrams', 'P'], ['carbsGrams', 'C'], ['fatGrams', 'F']].filter(([key]) => meal[key] != null).map(([key, name]) => `${name} ${meal[key]} g`).join(' / ') || 'Macros not entered'}</small></div><button type="button" className="nutrition-text-action" onClick={() => openMeal(meal.mealType, null, '', meal)}>Reuse</button></li>)}</ul></section>}
                </section>
                <div className="nutrition-insights"><NutritionChart entries={entries} /><MealIdeas key={`${date}-${reloadKey}`} date={date} onLogIdea={(title, type) => openMeal(type, null, title)} /></div>
              </div>
            </>
          )
        )}
      </main>
      {activeMeal && (
        <MealEditor
          key={`${activeMeal.entry?.id || activeMeal.mealType}-${activeMeal.initialName}-${date}`}
          entry={activeMeal.entry}
          template={activeMeal.template}
          mealType={activeMeal.mealType}
          initialName={activeMeal.initialName}
          date={date}
          busy={busy}
          error={actionError}
          onSave={saveMeal}
          onDelete={removeMeal}
          onClose={() => setActiveMeal(null)}
        />
      )}
      {showTargets && (
        <TargetEditor
          targets={day?.targets}
          busy={busy}
          error={actionError}
          onSave={saveTargets}
          onClose={() => setShowTargets(false)}
        />
      )}
    </div>
  );
}
