import {
  cloneElement,
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, Sparkles } from "lucide-react";
import {
  activatePlan,
  enhancePlan,
  getCurrentPlan,
  getProfile,
  previewPlan,
  recalculatePlan,
} from "../../../services/apiClient";
import { useAuth } from "../../../common/context/AuthContext";
import useFeatures from "../../../common/hooks/useFeatures";
import Skeleton from "../../../common/components/Skeleton";
import DraftNumber from "../../../common/components/DraftNumber";
import {
  CM_PER_INCH,
  displayWeight,
  heightParts,
  metricWeight,
} from "../../../common/utils/measurements";
import { takeGuestAction } from "../../../common/guestIntent";
import {
  LOCATION_EQUIPMENT,
  GOALS,
  WEEK,
  initialPreferences,
  label,
  macroCalories,
  planPayload,
  stepError,
} from "../planningForm";

const STEPS = [
  "Personal information",
  "Fitness goals",
  "Training preferences",
  "Schedule and equipment",
  "Lifestyle and nutrition",
  "Choose your planning method",
  "Review your plan",
];
const fieldClass =
  "mt-2 min-h-12 w-full rounded-xl border border-control bg-panel px-3 py-2 text-base text-ink focus:border-brand";
const message = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Could not complete this request. Your selections are preserved.";
const ValidationContext = createContext({});
function RequiredMark() {
  return (
    <span className="text-negative" aria-hidden="true">
      {" "}
      *
    </span>
  );
}
function Field({ title, hint, children, compactTitle, className }) {
  const id = useId();
  const errors = useContext(ValidationContext);
  const error = errors[title];
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {compactTitle || title}
        {children.props.required && <RequiredMark />}
      </label>
      {cloneElement(children, {
        id,
        name: title,
        "aria-label": children.props["aria-label"] || title,
        "aria-invalid": Boolean(error),
        "aria-describedby":
          [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
            .filter(Boolean)
            .join(" ") || undefined,
      })}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-xs text-negative"
        >
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
function Select({ title, value, onChange, options, hint, disabled = false }) {
  return (
    <Field title={title} hint={hint}>
      <select
        disabled={disabled}
        required={!title.includes("optional")}
        className={fieldClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

export default function IntelligentOnboarding() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const recalculate = search.get("recalculate") === "true";
  const features = useFeatures();
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState(() => initialPreferences(user));
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [heightDraft, setHeightDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [current, setCurrent] = useState(null);
  const [schedule, setSchedule] = useState([]);
  const [targets, setTargets] = useState({
    calories: "",
    proteinGrams: "",
    carbsGrams: "",
    fatGrams: "",
  });
  const [enableTargets, setEnableTargets] = useState(false);
  const [keepTargets, setKeepTargets] = useState(false);
  const [keepTraining, setKeepTraining] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [aiError, setAiError] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const pending = useRef(false);
  const activation = useRef(null);
  const previewInput = useRef("");
  const titleRef = useRef(null);
  const aiAvailable =
    !features.loading && features.enabled && features.planEnhancement;
  const system = form.measurementSystem;
  const imperialHeight =
    heightDraft ||
    (form.heightCm === ""
      ? { feet: "", inches: "" }
      : heightParts(form.heightCm));
  const setImperialHeight = (key, value) => {
    const parts = { ...imperialHeight, [key]: value };
    setHeightDraft(parts);
    set(
      "heightCm",
      parts.feet === "" || parts.inches === ""
        ? ""
        : (Number(parts.feet) * 12 + Number(parts.inches)) * CM_PER_INCH,
    );
  };

  useEffect(() => {
    let alive = true;
    Promise.all([getProfile(), getCurrentPlan()])
      .then(([profile, plan]) => {
        if (!alive) return;
        const saved = plan.data?.data;
        setCurrent(saved);
        setForm(
          initialPreferences(profile.data?.data, saved?.preferences || {}),
        );
        setKeepTargets(Boolean(saved?.currentTargets) && !recalculate);
        setKeepTraining(Boolean(saved?.currentSplit) && recalculate);
        setLoading(false);
        setLoadError("");
      })
      .catch((requestError) => {
        if (alive) {
          setLoading(false);
          setLoadError(message(requestError));
        }
      });
    return () => {
      alive = false;
    };
  }, [reload, recalculate]);
  useEffect(() => {
    titleRef.current?.focus();
  }, [step]);

  const set = (key, value) => {
    setError("");
    setForm((previous) => ({ ...previous, [key]: value }));
  };
  const toggle = (key, value) =>
    set(
      key,
      form[key].includes(value)
        ? form[key].filter((item) => item !== value)
        : [...form[key], value],
    );
  const generate = async (nextForm = form) => {
    if (pending.current) return;
    if (nextForm.mode === "AI_ENHANCED" && !aiAvailable) {
      setStep(5);
      setAiError(
        "AI-powered planning is unavailable. Choose Smart Plan or Manual Setup to continue; your answers are preserved.",
      );
      return;
    }
    for (let index = 0; index < 5; index++) {
      const invalid = stepError(index, nextForm);
      if (invalid) {
        setStep(index);
        setError(invalid);
        return;
      }
    }
    const fingerprint = JSON.stringify(planPayload(nextForm));
    if (preview && previewInput.current === fingerprint) {
      setStep(6);
      setError("");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    setAiError("");
    try {
      const response = await (recalculate ? recalculatePlan : previewPlan)(
        planPayload(nextForm),
      );
      const result = response.data?.data;
      const retainManualTargets =
        nextForm.mode === "MANUAL" &&
        preview &&
        JSON.parse(previewInput.current || "{}").mode === "MANUAL";
      const retainCustomization =
        preview &&
        JSON.parse(previewInput.current || "{}").mode === nextForm.mode;
      let guidance = "";
      if (nextForm.mode === "AI_ENHANCED") {
        try {
          const enhanced = await enhancePlan(planPayload(nextForm));
          if (
            !enhanced.data?.data?.enhanced ||
            !enhanced.data?.data?.explanation?.trim()
          )
            throw new Error("AI did not complete this request.");
          guidance = enhanced.data.data.explanation;
        } catch {
          setStep(5);
          setAiError(
            "AI could not complete your plan. It may be unavailable, timed out, or out of daily credits. Your answers are saved in this flow. Retry AI or choose Smart Plan or Manual Setup below.",
          );
          return;
        }
      }
      previewInput.current = fingerprint;
      setPreview(result);
      setSchedule(result.training.schedule);
      const proposed = result.nutrition || current?.currentTargets;
      if (!retainManualTargets)
        setTargets(
          proposed || {
            calories: "",
            proteinGrams: "",
            carbsGrams: "",
            fatGrams: "",
          },
        );
      if (!retainManualTargets) setEnableTargets(Boolean(proposed));
      setExplanation(guidance);
      setCustomizing(
        (previous) =>
          nextForm.mode === "MANUAL" || (retainCustomization && previous),
      );
      setStep(6);
    } catch (requestError) {
      setError(message(requestError));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const next = async (event) => {
    event.preventDefault();
    const invalidFields = [...event.currentTarget.elements].filter(
      (element) => element.willValidate && !element.checkValidity(),
    );
    if (invalidFields.length) {
      setFieldErrors(
        Object.fromEntries(
          invalidFields.map((element) => [
            element.name,
            element.validity.valueMissing
              ? "Required."
              : element.validity.rangeUnderflow ||
                  element.validity.rangeOverflow
                ? `Enter ${element.min}–${element.max}.`
                : "Enter a valid value.",
          ]),
        ),
      );
      invalidFields[0].focus();
      return;
    }
    setFieldErrors({});
    if (
      step === 0 &&
      system === "US" &&
      (Math.round(Number(form.heightCm)) < 80 ||
        Math.round(Number(form.heightCm)) > 250)
    ) {
      setFieldErrors({
        "Height (ft)": "Use a height from 2 ft 7.5 in to 8 ft 2.4 in.",
      });
      return;
    }
    const invalid = stepError(step, form);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError("");
    if (step === 5) await generate();
    else if (step < 6) setStep(step + 1);
    else await activate();
  };
  const activate = async () => {
    if (pending.current || !preview || suggesting) return;
    if (
      form.mode === "AI_ENHANCED" &&
      (!aiAvailable || !explanation || aiError)
    ) {
      setStep(5);
      setAiError(
        "AI-powered planning is unavailable. Choose a planning method before continuing. Your answers and edits are preserved.",
      );
      return;
    }
    const nutrition =
      enableTargets && !keepTargets
        ? Object.fromEntries(
            Object.entries(targets).map(([key, value]) => [key, Number(value)]),
          )
        : null;
    if (
      nutrition &&
      (Object.values(nutrition).some(
        (value) => !Number.isFinite(value) || value <= 0,
      ) ||
        Math.abs(macroCalories(nutrition) - nutrition.calories) > 10)
    ) {
      setCustomizing(true);
      setError(
        "Enter all targets. Calories must match 4 × protein + 4 × carbs + 9 × fat within 10 kcal.",
      );
      return;
    }
    const payload = {
      approved: true,
      preferences: planPayload(form),
      nutrition,
      keepCurrentTargets: keepTargets,
      keepCurrentTraining: keepTraining,
      schedule,
    };
    const fingerprint = JSON.stringify(payload);
    if (activation.current?.fingerprint !== fingerprint)
      activation.current = { fingerprint, id: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await activatePlan({ activationId: activation.current.id, ...payload });
      const profile = await getProfile();
      updateUser(profile.data?.data || {});
      const destination = takeGuestAction();
      navigate(current?.activationId ? "/dashboard" : destination.path, {
        replace: true,
        state: destination.state,
      });
    } catch (requestError) {
      setError(message(requestError));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const suggest = async () => {
    if (suggesting || pending.current) return;
    setSuggesting(true);
    setError("");
    try {
      const response = await previewPlan(
        planPayload({ ...form, mode: "SMART" }),
      );
      const suggestions = response.data?.data;
      setPreview((previous) => ({ ...previous, suggestions }));
    } catch (requestError) {
      setError(message(requestError));
    } finally {
      setSuggesting(false);
    }
  };
  const chooseMode = (mode) => {
    set("mode", mode);
    setAiError("");
  };
  const editDay = (index, changes) =>
    setSchedule((days) =>
      days.map((day, position) =>
        position === index ? { ...day, ...changes } : day,
      ),
    );
  const updateExercise = (dayIndex, exerciseIndex, changes) =>
    editDay(dayIndex, {
      exercises: schedule[dayIndex].exercises.map((exercise, index) =>
        index === exerciseIndex ? { ...exercise, ...changes } : exercise,
      ),
    });
  const numberField = (
    key,
    title,
    min,
    max,
    optional = false,
    increment = "1",
  ) => (
    <Field title={title}>
      <input
        className={fieldClass}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={increment}
        required={!optional}
        value={form[key]}
        onChange={(event) => set(key, event.target.value)}
      />
    </Field>
  );
  const weightField = (key, optional = false) => (
    <Field
      title={`${key === "targetWeightKg" ? "Target weight" : "Weight"} (${system === "US" ? "lb" : "kg"}${optional ? ", optional" : ""})`}
    >
      <DraftNumber
        className={fieldClass}
        min={system === "US" ? 44 : 20}
        max={system === "US" ? 1103 : 500}
        step="any"
        required={!optional}
        value={
          form[key] === ""
            ? ""
            : Number(displayWeight(form[key], system).toFixed(2))
        }
        onChange={(value) => set(key, metricWeight(value, system))}
      />
    </Field>
  );
  const renderedTargets = keepTargets
    ? current?.currentTargets || targets
    : targets;

  return (
    <main className="min-h-dvh bg-canvas text-ink">
      <div className="mx-auto max-w-4xl px-4 pt-5">
        <Link to="/dashboard" className="text-base font-semibold">
          WellFitness<span className="text-brand">.</span>
        </Link>
        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Step {step + 1} of {STEPS.length}
          </p>
          <span className="text-xs text-muted">
            {form.mode === "MANUAL"
              ? "Manual Setup"
              : form.mode === "AI_ENHANCED"
                ? "AI-powered Plan"
                : "Smart Plan"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Onboarding progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          className="mt-2 grid grid-cols-7 gap-1.5"
        >
          {STEPS.map((title, index) => (
            <span
              key={title}
              className={`h-1 rounded-full ${index <= step ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </div>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="mt-6 text-2xl font-semibold outline-none"
        >
          {STEPS[step]}
        </h1>
        {step === 6 && (
          <p className="mt-2 text-sm text-muted">
            Review and approve before saving.
          </p>
        )}
        {step === 6 && preview && (
          <button
            type="button"
            disabled={busy || suggesting}
            onClick={() => setCustomizing(!customizing)}
            className="app-button app-button--secondary mt-4"
          >
            {customizing ? "Finish customizing" : "Customize plan"}
          </button>
        )}
        {loading ? (
          <Skeleton label="Loading your preferences" />
        ) : loadError ? (
          <div role="alert" className="my-6 rounded-xl border border-line p-4">
            <p>{loadError}</p>
            <button
              className="app-button app-button--secondary mt-3"
              onClick={() => {
                setLoading(true);
                setReload(reload + 1);
              }}
            >
              Retry loading preferences
            </button>
          </div>
        ) : (
          <ValidationContext.Provider value={fieldErrors}>
            <form
              noValidate
              onSubmit={next}
              onChange={() => setFieldErrors({})}
              className="mt-5"
            >
              <fieldset
                disabled={busy || suggesting}
                className="min-w-0 space-y-4"
              >
                {step === 0 && (
                  <>
                    <fieldset
                      aria-label="Measurement units"
                      className="flex gap-2"
                    >
                      {[
                        ["METRIC", "Metric (kg, cm)"],
                        ["US", "US (lb, ft/in)"],
                      ].map(([value, title]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={system === value}
                          onClick={() => {
                            set("measurementSystem", value);
                            setHeightDraft(null);
                            setFieldErrors({});
                          }}
                          className={`min-h-11 rounded-[10px] px-3 text-sm ${system === value ? "bg-panel text-brand" : "text-muted"}`}
                        >
                          {title}
                        </button>
                      ))}
                    </fieldset>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {numberField("age", "Age (years)", 1, 100)}
                      {system === "US" ? (
                        <div className="grid grid-cols-2 gap-3">
                          <Field title="Height (ft)">
                            <DraftNumber
                              required
                              min={2}
                              max={8}
                              step="1"
                              className={fieldClass}
                              value={imperialHeight.feet}
                              onChange={(value) =>
                                setImperialHeight("feet", value)
                              }
                            />
                          </Field>
                          <Field title="Height (in)">
                            <DraftNumber
                              required
                              min={0}
                              max={11.9}
                              step="0.1"
                              className={fieldClass}
                              value={imperialHeight.inches}
                              onChange={(value) =>
                                setImperialHeight("inches", value)
                              }
                            />
                          </Field>
                        </div>
                      ) : (
                        numberField(
                          "heightCm",
                          "Height (cm)",
                          80,
                          250,
                          false,
                          "any",
                        )
                      )}
                      {weightField("weightKg")}
                    </div>
                    <Select
                      title="Metabolic equation input (optional)"
                      value={form.metabolicSex}
                      onChange={(value) => set("metabolicSex", value)}
                      options={[
                        ["UNSPECIFIED", "Skip / prefer not to provide"],
                        ["FEMALE", "Female equation"],
                        ["MALE", "Male equation"],
                      ]}
                      hint="Used for energy estimates, not gender identity. Skip to set nutrition targets manually."
                    />
                  </>
                )}
                {step === 1 && (
                  <>
                    <Select
                      title="Fitness goal"
                      value={form.goal}
                      onChange={(value) => set("goal", value)}
                      options={GOALS}
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                      {weightField("targetWeightKg", true)}
                      {numberField(
                        "timeframeWeeks",
                        "Preferred timeframe (weeks, optional)",
                        1,
                        520,
                        true,
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      Your goal is your choice. Timelines are estimates; faster
                      deadlines do not trigger aggressive calorie targets.
                    </p>
                  </>
                )}
                {step === 2 && (
                  <>
                    <Select
                      title="Training experience"
                      value={form.experience}
                      onChange={(value) => set("experience", value)}
                      options={["BEGINNER", "INTERMEDIATE", "ADVANCED"].map(
                        (value) => [value, label(value)],
                      )}
                    />
                    <Select
                      title="Workout preference"
                      value={form.workoutPreference}
                      onChange={(value) => set("workoutPreference", value)}
                      options={[
                        ["STRENGTH", "Strength training"],
                        ["MIXED", "Mixed training"],
                        ["BODYWEIGHT", "Bodyweight only"],
                      ]}
                    />
                  </>
                )}
                {step === 3 && (
                  <>
                    <Select
                      title="Training days per week"
                      value={form.daysPerWeek}
                      onChange={(value) => set("daysPerWeek", Number(value))}
                      options={[1, 2, 3, 4, 5, 6, 7].map((value) => [
                        value,
                        `${value} days`,
                      ])}
                    />
                    {numberField(
                      "sessionMinutes",
                      "Session duration (minutes)",
                      20,
                      120,
                    )}
                    <fieldset>
                      <legend className="text-sm font-medium">
                        Preferred weekdays <RequiredMark />{" "}
                        <span className="text-muted">
                          {form.weekdays.length}/{form.daysPerWeek}
                        </span>
                      </legend>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {WEEK.map((day) => (
                          <button
                            type="button"
                            key={day}
                            aria-pressed={form.weekdays.includes(day)}
                            onClick={() => toggle("weekdays", day)}
                            className={`min-h-11 rounded-xl border px-3 text-sm ${form.weekdays.includes(day) ? "border-brand bg-brand/10 text-brand" : "border-line"}`}
                          >
                            {day}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    {form.weekdays.length !== Number(form.daysPerWeek) && (
                      <p role="alert" className="text-xs text-negative">
                        Select exactly {form.daysPerWeek} weekdays.
                      </p>
                    )}
                    <Select
                      title="Training location"
                      value={form.trainingLocation}
                      onChange={(value) => {
                        setForm((previous) => ({
                          ...previous,
                          trainingLocation: value,
                          equipment: previous.equipment.filter((item) =>
                            LOCATION_EQUIPMENT[value].includes(item),
                          ),
                        }));
                        setError("");
                      }}
                      options={[
                        ["GYM", "Gym"],
                        ["HOME", "Home"],
                        ["OUTDOOR", "Outdoors"],
                      ]}
                    />
                    <fieldset>
                      <legend className="text-sm font-medium">
                        Available equipment <RequiredMark />
                      </legend>
                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                        {LOCATION_EQUIPMENT[form.trainingLocation].map(
                          (item) => (
                            <label
                              key={item}
                              className="flex min-h-11 items-center gap-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                checked={form.equipment.includes(item)}
                                onChange={() => toggle("equipment", item)}
                              />
                              {label(item)}
                            </label>
                          ),
                        )}
                      </div>
                    </fieldset>
                    {form.equipment.length === 0 && (
                      <p role="alert" className="text-xs text-negative">
                        Select at least one equipment option.
                      </p>
                    )}
                  </>
                )}
                {step === 4 && (
                  <>
                    <Select
                      title="Daily activity level"
                      value={form.activityLevel}
                      onChange={(value) => set("activityLevel", value)}
                      options={[
                        ["SEDENTARY", "Mostly seated"],
                        ["LIGHT", "Lightly active"],
                        ["MODERATE", "Moderately active"],
                        ["VERY_ACTIVE", "Very active"],
                      ]}
                      hint="Think about your usual day, including work and regular movement."
                    />
                    <Field title="Dietary preferences (optional)">
                      <textarea
                        className={fieldClass}
                        rows={2}
                        maxLength={500}
                        value={form.dietaryPreferences}
                        onChange={(event) =>
                          set("dietaryPreferences", event.target.value)
                        }
                        placeholder="e.g. vegetarian, ingredients to avoid"
                      />
                    </Field>
                    <Field title="Physical limitations (optional)">
                      <textarea
                        className={fieldClass}
                        rows={2}
                        maxLength={500}
                        value={form.physicalLimitations}
                        onChange={(event) =>
                          set("physicalLimitations", event.target.value)
                        }
                        placeholder="Leave blank or describe needs to discuss with a professional"
                      />
                    </Field>
                    <Select
                      title="Specialized guidance (optional)"
                      value={form.specialContext}
                      onChange={(value) => set("specialContext", value)}
                      options={[
                        ["UNSPECIFIED", "Skip / prefer not to answer"],
                        ["NONE_REPORTED", "None of these apply to me"],
                        [
                          "PREGNANT_OR_BREASTFEEDING",
                          "Pregnant or breastfeeding",
                        ],
                        [
                          "MEDICAL_GUIDANCE",
                          "A medical condition or eating-disorder history needs specialist guidance",
                        ],
                      ]}
                      hint="Skipping this screening or reporting a relevant condition withholds generic recommendations. Manual tracking remains available."
                    />
                  </>
                )}
                {step === 5 && (
                  <section aria-label="Planning method" className="space-y-4">
                    <p className="text-xs text-muted">
                      Planning method <RequiredMark />
                    </p>
                    {features.loading && (
                      <p role="status" className="text-sm text-muted">
                        Checking AI availability…
                      </p>
                    )}
                    {[
                      [
                        "AI_ENHANCED",
                        "AI-powered Plan",
                        "Calculated targets and training with personalized AI guidance.",
                      ],
                      [
                        "SMART",
                        "Smart Plan",
                        "Recommended. Personalized training and nutrition without AI.",
                      ],
                      [
                        "MANUAL",
                        "Manual Setup",
                        "Choose your own split and targets. Optional calculated suggestions.",
                      ],
                    ].map(([mode, title, description]) => (
                      <label
                        key={mode}
                        className={`flex min-h-12 items-start gap-3 rounded-[10px] border p-3 ${form.mode === mode ? (mode === "AI_ENHANCED" ? "border-[#A78BFA]" : "border-brand") : "border-line"}`}
                      >
                        <input
                          type="radio"
                          name="planningMethod"
                          value={mode}
                          checked={form.mode === mode}
                          disabled={mode === "AI_ENHANCED" && !aiAvailable}
                          onChange={() => chooseMode(mode)}
                          className={`mt-1 ${mode === "AI_ENHANCED" ? "accent-[#A78BFA]" : "accent-brand"}`}
                        />
                        <span className="min-w-0">
                          <span
                            className={`block font-semibold ${mode === "AI_ENHANCED" ? "text-[#A78BFA]" : ""}`}
                          >
                            {title}
                          </span>
                          <span className="mt-1 block text-sm text-muted">
                            {description}
                          </span>
                          {mode === "AI_ENHANCED" &&
                            !features.loading &&
                            !aiAvailable && (
                              <span className="mt-2 block text-xs text-muted">
                                {!features.enabled
                                  ? "AI planning is disabled in backend configuration."
                                  : "AI planning is currently unavailable."}{" "}
                                Choose Smart Plan or Manual Setup.
                              </span>
                            )}
                        </span>
                      </label>
                    ))}
                    {aiError && (
                      <div
                        role="alert"
                        className="space-y-3 rounded-[10px] border border-[#A78BFA]/40 p-4 text-sm"
                      >
                        <p>{aiError}</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="app-button app-button--secondary"
                            onClick={() => chooseMode("SMART")}
                          >
                            Use Smart Plan
                          </button>
                          <button
                            type="button"
                            className="app-button app-button--secondary"
                            onClick={() => chooseMode("MANUAL")}
                          >
                            Use Manual Setup
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}
                {step === 6 && preview && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStep(5)}
                      className="min-h-11 text-sm text-brand"
                    >
                      Change planning method
                    </button>
                    {form.mode === "MANUAL" && (
                      <section className="space-y-3 rounded-[10px] border border-line p-4">
                        <p className="text-sm text-muted">
                          You control this plan. Edit the split, weekdays,
                          exercises and targets below. Suggestions are never
                          applied automatically.
                        </p>
                        <button
                          type="button"
                          disabled={suggesting}
                          onClick={suggest}
                          className="app-button app-button--secondary"
                        >
                          {suggesting
                            ? "Calculating suggestions…"
                            : "Show calculated suggestions"}
                        </button>
                        {preview.suggestions && (
                          <div role="status" className="space-y-3 text-sm">
                            <p>
                              Suggested training:{" "}
                              {preview.suggestions.training.name}.{" "}
                              {preview.suggestions.nutrition
                                ? `Estimated nutrition: ${preview.suggestions.nutrition.calories} kcal, ${preview.suggestions.nutrition.proteinGrams} g protein, ${preview.suggestions.nutrition.carbsGrams} g carbs, ${preview.suggestions.nutrition.fatGrams} g fat.`
                                : "No calculated nutrition targets are available for these answers."}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={keepTraining}
                                onClick={() => {
                                  setSchedule(
                                    preview.suggestions.training.schedule,
                                  );
                                  setForm((previous) => ({
                                    ...previous,
                                    templateId:
                                      preview.suggestions.training.templateId ||
                                      "",
                                  }));
                                }}
                                className="app-button app-button--secondary"
                              >
                                Use suggested training
                              </button>
                              <button
                                type="button"
                                disabled={
                                  keepTargets || !preview.suggestions.nutrition
                                }
                                onClick={() => {
                                  setTargets(preview.suggestions.nutrition);
                                  setEnableTargets(true);
                                }}
                                className="app-button app-button--secondary"
                              >
                                Use suggested targets
                              </button>
                            </div>
                            <p className="text-xs text-muted">
                              Kept training or targets must be unchecked before
                              replacing them. Manual Setup stays selected.
                            </p>
                          </div>
                        )}
                      </section>
                    )}
                    <section className="rounded-xl border border-line bg-panel p-4">
                      <h2 className="font-semibold">Fitness assessment</h2>
                      <p className="mt-2 text-sm text-muted">
                        {preview.assessment.explanation}
                      </p>
                      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                        {[
                          ["BMI", preview.assessment.bmi],
                          [
                            "BMR estimate",
                            preview.assessment.bmr &&
                              `${preview.assessment.bmr} kcal`,
                          ],
                          [
                            "TDEE estimate",
                            preview.assessment.tdee &&
                              `${preview.assessment.tdee} kcal`,
                          ],
                        ].map(([title, value]) => (
                          <div key={title}>
                            <dt className="text-xs text-muted">{title}</dt>
                            <dd className="mt-1 font-medium">
                              {value || "Not estimated"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                    <section className="space-y-4 border-b border-line pb-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-semibold">
                          Your goal and strategy
                        </h2>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="min-h-11 text-sm text-brand"
                        >
                          Edit goal
                        </button>
                      </div>
                      <p className="text-sm">
                        {GOALS.find(([id]) => id === form.goal)?.[1]}
                      </p>
                      {preview.minimumWeeks != null && (
                        <p className="text-sm text-muted">
                          Rough timeline: {preview.minimumWeeks}–
                          {preview.maximumWeeks} weeks. Review progress
                          regularly.
                        </p>
                      )}
                      <details className="text-xs text-muted">
                        <summary className="min-h-11 cursor-pointer py-3">
                          How this was calculated
                        </summary>
                        {preview.explanations.map((text) => (
                          <p
                            key={text}
                            className="text-xs leading-relaxed text-muted"
                          >
                            {text}
                          </p>
                        ))}
                      </details>
                    </section>
                    <section className="space-y-4 border-b border-line pb-6">
                      <h2 className="font-semibold">Training plan</h2>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Select
                          disabled={!customizing || keepTraining}
                          title="Training template"
                          value={
                            form.templateId || preview.training.templateId || ""
                          }
                          onChange={(value) => {
                            const nextForm = { ...form, templateId: value };
                            setForm(nextForm);
                            generate(nextForm);
                          }}
                          options={preview.training.alternatives.map((item) => [
                            item.id,
                            item.name,
                          ])}
                        />
                        {numberField(
                          "sessionMinutes",
                          "Workout duration (minutes)",
                          20,
                          120,
                        )}
                      </div>
                      {current?.currentSplit && (
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={keepTraining}
                            onChange={(event) =>
                              setKeepTraining(event.target.checked)
                            }
                          />
                          Keep my current training plan
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="min-h-11 text-sm text-brand"
                      >
                        Edit weekdays and equipment
                      </button>
                      {keepTraining && current?.currentSplit && (
                        <p className="text-sm text-muted">
                          Keeping {current.currentSplit.name}. Its saved days
                          and exercises will stay in place. Uncheck this option
                          to review and apply the new schedule below.
                        </p>
                      )}
                      <div className={keepTraining ? "hidden" : "space-y-2"}>
                        {schedule.map((day, dayIndex) => (
                          <div
                            key={day.dayOfWeek}
                            className="rounded-xl border border-line p-3"
                          >
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="w-9 text-xs text-muted">
                                {day.dayOfWeek}
                              </span>
                              {customizing && !keepTraining ? (
                                <Field
                                  title={`${day.dayOfWeek} workout label`}
                                  compactTitle="Workout"
                                  className="min-w-0 flex-1"
                                >
                                  <input
                                    required
                                    aria-label={`${day.dayOfWeek} workout label`}
                                    value={day.label}
                                    maxLength={50}
                                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-control bg-panel px-3 text-sm"
                                    onChange={(event) =>
                                      editDay(dayIndex, {
                                        label: event.target.value,
                                      })
                                    }
                                  />
                                </Field>
                              ) : (
                                <span className="text-sm font-medium">
                                  {day.restDay ? "Rest" : day.label}
                                </span>
                              )}
                            </div>
                            {!day.restDay && (
                              <div className="mt-2 space-y-2">
                                {day.exercises.length === 0 && (
                                  <p className="text-xs text-muted">
                                    No exercises selected. Add your own
                                    compatible exercises or configure this day
                                    later.
                                  </p>
                                )}
                                {day.exercises.map((exercise, index) => (
                                  <div
                                    key={exercise.exerciseId}
                                    className="flex flex-wrap items-center gap-2 text-xs"
                                  >
                                    <span className="min-w-0 flex-1">
                                      {exercise.name}
                                    </span>
                                    {customizing && !keepTraining ? (
                                      <>
                                        <Field
                                          title={`${day.dayOfWeek} ${exercise.name} sets`}
                                          compactTitle="Sets"
                                        >
                                          <input
                                            required
                                            aria-label={`${day.dayOfWeek} ${exercise.name} sets`}
                                            type="number"
                                            min={1}
                                            max={10}
                                            value={exercise.sets}
                                            onChange={(event) =>
                                              updateExercise(dayIndex, index, {
                                                sets: Number(
                                                  event.target.value,
                                                ),
                                              })
                                            }
                                            className="min-h-11 w-14 rounded-xl border border-control bg-panel px-2"
                                          />
                                        </Field>
                                        <span>×</span>
                                        <Field
                                          title={`${day.dayOfWeek} ${exercise.name} reps`}
                                          compactTitle="Reps"
                                        >
                                          <input
                                            required
                                            aria-label={`${day.dayOfWeek} ${exercise.name} reps`}
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={exercise.reps}
                                            onChange={(event) =>
                                              updateExercise(dayIndex, index, {
                                                reps: Number(
                                                  event.target.value,
                                                ),
                                              })
                                            }
                                            className="min-h-11 w-14 rounded-xl border border-control bg-panel px-2"
                                          />
                                        </Field>
                                        <button
                                          type="button"
                                          aria-label={`Remove ${exercise.name} from ${day.dayOfWeek}`}
                                          className="min-h-11 px-2 text-negative"
                                          onClick={() =>
                                            editDay(dayIndex, {
                                              exercises: day.exercises.filter(
                                                (_, position) =>
                                                  position !== index,
                                              ),
                                            })
                                          }
                                        >
                                          Remove
                                        </button>
                                      </>
                                    ) : (
                                      <span className="text-muted">
                                        {exercise.sets} × {exercise.reps}
                                      </span>
                                    )}
                                  </div>
                                ))}
                                {customizing && !keepTraining && (
                                  <select
                                    aria-label={`Add exercise to ${day.dayOfWeek}`}
                                    className={fieldClass}
                                    value=""
                                    onChange={(event) => {
                                      const exercise =
                                        preview.training.availableExercises.find(
                                          (item) =>
                                            item.id === event.target.value,
                                        );
                                      if (exercise)
                                        editDay(dayIndex, {
                                          exercises: [
                                            ...day.exercises,
                                            {
                                              exerciseId: exercise.id,
                                              name: exercise.name,
                                              sets: 3,
                                              reps: 10,
                                            },
                                          ],
                                        });
                                    }}
                                  >
                                    <option value="">
                                      Add compatible exercise
                                    </option>
                                    {preview.training.availableExercises
                                      .filter(
                                        (item) =>
                                          !day.exercises.some(
                                            (exercise) =>
                                              exercise.exerciseId === item.id,
                                          ),
                                      )
                                      .map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.name}
                                        </option>
                                      ))}
                                  </select>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                    <section className="space-y-4">
                      <h2 className="font-semibold">
                        Daily nutrition targets · estimates
                      </h2>
                      {current?.currentTargets && (
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={keepTargets}
                            onChange={(event) =>
                              setKeepTargets(event.target.checked)
                            }
                          />
                          Keep current nutrition targets
                        </label>
                      )}
                      {!keepTargets && (
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={enableTargets}
                            onChange={(event) => {
                              setEnableTargets(event.target.checked);
                              setCustomizing(true);
                            }}
                          />
                          Set nutrition targets with this plan
                        </label>
                      )}
                      {(keepTargets || enableTargets) && (
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                          {[
                            ["calories", "Calories (kcal)"],
                            ["proteinGrams", "Protein (g)"],
                            ["carbsGrams", "Carbs (g)"],
                            ["fatGrams", "Fat (g)"],
                          ].map(([key, title]) => (
                            <Field key={key} title={title}>
                              <input
                                type="number"
                                min={key === "calories" ? 1000 : 0.1}
                                max={key === "calories" ? 10000 : 1000}
                                step={key === "calories" ? 1 : 0.1}
                                value={renderedTargets[key] ?? ""}
                                disabled={keepTargets || !customizing}
                                required={!keepTargets}
                                onChange={(event) =>
                                  setTargets((previous) => ({
                                    ...previous,
                                    [key]: event.target.value,
                                  }))
                                }
                                className={fieldClass}
                              />
                            </Field>
                          ))}
                        </div>
                      )}
                      {!keepTargets && enableTargets && (
                        <p className="text-xs text-muted">
                          Macros total {Math.round(macroCalories(targets))}{" "}
                          kcal. Match the calorie target within 10 kcal.
                        </p>
                      )}
                      {!preview.assessment.eligible && (
                        <p className="text-sm text-attention">
                          Use Manual Plan for targets reviewed by a qualified
                          professional.{" "}
                          <button
                            type="button"
                            className="min-h-11 text-brand"
                            onClick={() => {
                              set("mode", "MANUAL");
                              setCustomizing(true);
                            }}
                          >
                            Use Manual Plan
                          </button>
                        </p>
                      )}
                    </section>
                    {preview.warnings.length > 0 && (
                      <section
                        aria-label="Plan notes"
                        className="rounded-xl border border-line p-4 text-sm text-muted"
                      >
                        {[...new Set(preview.warnings)].map((warning) => (
                          <p key={warning} className="mb-2 last:mb-0">
                            {warning}
                          </p>
                        ))}
                      </section>
                    )}
                    {form.mode === "AI_ENHANCED" && (
                      <section className="rounded-[10px] border border-[#A78BFA]/40 p-4">
                        <h2 className="flex items-center gap-2 font-semibold text-[#A78BFA]">
                          <Sparkles size={16} />
                          AI guidance
                        </h2>
                        {explanation && (
                          <p
                            role="status"
                            className="mt-3 whitespace-pre-wrap text-sm text-muted"
                          >
                            {explanation}
                          </p>
                        )}
                      </section>
                    )}
                  </>
                )}
              </fieldset>
              {error && (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-negative/30 p-3 text-sm text-negative"
                >
                  {error}
                </p>
              )}
              <footer className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas py-4 pb-[max(16px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  disabled={busy || suggesting || step === 0}
                  onClick={() => {
                    setStep(step - 1);
                    setError("");
                  }}
                  className="app-button app-button--ghost"
                >
                  <ArrowLeft size={16} />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    suggesting ||
                    (step === 5 && form.mode === "AI_ENHANCED" && !aiAvailable)
                  }
                  className="app-button app-button--primary"
                >
                  {busy ? (
                    form.mode === "AI_ENHANCED" && step === 5 ? (
                      "Preparing AI guidance…"
                    ) : (
                      "Please wait…"
                    )
                  ) : step === 6 ? (
                    <>
                      <Check size={16} />
                      Activate my plan
                    </>
                  ) : step === 5 ? (
                    "Preview my plan"
                  ) : (
                    "Continue"
                  )}
                </button>
              </footer>
            </form>
          </ValidationContext.Provider>
        )}
      </div>
    </main>
  );
}
