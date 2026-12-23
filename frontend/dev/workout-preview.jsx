// Dev-only integration fixture: all Axios requests stay in this adapter; no account APIs.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/common/context/AuthContext';
import WorkoutLogScreen from '../src/features/workout/pages/WorkoutLogScreen';
import api from '../src/services/api';
import '../src/index.css';

const params = new URLSearchParams(window.location.search);
const appearance = params.get('theme') === 'light' ? 'light' : 'dark';
const scenario = params.get('state') || 'active';
const sessionId = `phase5-fixture-${scenario}`;
const storageKey = `${sessionId}:data`;
const exercises = [
  { id: 'fixture-press', name: 'Incline DB Press', muscleGroup: 'CHEST', equipment: 'DUMBBELL', defaultSets: 3, defaultReps: 10, instructions: 'Set bench to 30-45 degrees, press dumbbells up from chest level.' },
  { id: 'fixture-row', name: 'Cable Row', muscleGroup: 'BACK', equipment: 'CABLE', defaultSets: 3, defaultReps: 10 },
  { id: 'fixture-plank', name: 'Plank', muscleGroup: 'CORE', equipment: 'BODYWEIGHT' },
  { id: 'fixture-missing-image', userId: 'fixture-user', name: 'Fixture movement without photo', muscleGroup: 'BACK' },
];
const plan = { id: 'fixture-split', name: 'Fixture Upper Body', days: [{ id: 'fixture-day', label: 'Upper Body', dayOfWeek: 'WED', isRestDay: false, exercises: exercises.slice(0, 2).map((exercise) => ({ exerciseId: exercise.id, exerciseName: exercise.name, exercise, defaultSets: 3, defaultReps: 10 })) }] };
const seed = () => {
  const session = scenario === 'start' ? null : { id: sessionId, splitDayId: 'fixture-day', splitDayLabel: 'Upper Body', status: 'ACTIVE', startTime: new Date(Date.now() - 14 * 60000 - 28000).toISOString() };
  const count = scenario === 'complete' ? 6 : scenario === 'rest' ? 2 : scenario === 'start' ? 0 : 1;
  const sets = Array.from({ length: count }, (_, index) => ({ id: `fixture-set-${index}`, exerciseId: exercises[index < 3 ? 0 : 1].id, exerciseName: exercises[index < 3 ? 0 : 1].name, setNumber: index % 3 + 1, weightKg: index < 3 ? 30 : 45, reps: 10, completed: true, isPr: index === 2 }));
  return { session, sets, requests: [] };
};
let fixture;
try { fixture = JSON.parse(sessionStorage.getItem(storageKey)) || seed(); } catch { fixture = seed(); }
let failNext = '';
const persist = () => sessionStorage.setItem(storageKey, JSON.stringify(fixture));
const reset = () => {
  fixture = seed(); persist();
  for (const exercise of exercises) {
    localStorage.removeItem(`workout_draft_${sessionId}_${exercise.id}`);
    localStorage.removeItem(`workout_draft_${sessionId}_${exercise.id}_lb`);
  }
  localStorage.setItem(`workout_exercises_${sessionId}`, '[]');
  localStorage.setItem(`workout_rest_${sessionId}`, scenario === 'rest' ? String(Date.now() + 105000) : '0');
  window.location.reload();
};
if (import.meta.env.DEV) {
  if (scenario === 'rest' && !sessionStorage.getItem(storageKey)) localStorage.setItem(`workout_rest_${sessionId}`, String(Date.now() + 105000));
  persist();
  document.documentElement.className = `${appearance}-theme${appearance === 'dark' ? ' dark' : ''}`;
  document.documentElement.style.colorScheme = appearance;
  api.defaults.adapter = async (config) => {
    const path = config.url;
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    await new Promise((resolve) => setTimeout(resolve, 250));
    const mutation = config.method === 'post';
    if (mutation && failNext === 'network') { failNext = ''; throw new Error('Fixture: connection interrupted. Retry the same set.'); }
    let value;
    if (path === '/profile') value = { id: 'fixture-user', name: 'Development fixture', unitSystem: 'METRIC' };
    else if (path === '/exercises') value = exercises;
    else if (path === '/splits/active') value = plan;
    else if (path === '/workouts/active') value = fixture.session?.status === 'ACTIVE' ? fixture.session : null;
    else if (path.startsWith('/workouts/exercise-history/')) value = [1, 2, 3].map((setNumber) => ({ id: `previous-${setNumber}`, setNumber, weightKg: 27.5, reps: 10, completed: true }));
    else if (path === '/workouts/start') {
      fixture.session = { id: sessionId, splitDayId: body?.splitDayId || null, splitDayLabel: body?.splitDayId ? 'Upper Body' : 'Freestyle Workout', status: 'ACTIVE', startTime: new Date().toISOString() };
      fixture.sets = []; value = fixture.session;
    } else if (path.endsWith('/sets') && config.method === 'get') value = fixture.sets;
    else if (path.endsWith('/sets') && mutation) {
      if (fixture.sets.some((set) => set.exerciseId === body.exerciseId && set.setNumber === body.setNumber)) throw new Error('Fixture: duplicate set rejected');
      const exercise = exercises.find((item) => item.id === body.exerciseId);
      const saved = { ...body, id: `fixture-set-${Date.now()}`, exerciseName: exercise.name, completed: true, isPr: Number(body.weightKg) > 30 };
      fixture.sets.push(saved); value = { ...saved, setId: saved.id };
    } else if (path.endsWith('/end')) {
      if (fixture.session.status !== 'ACTIVE') throw new Error('Fixture: session already completed');
      fixture.session = { ...fixture.session, status: 'COMPLETED', endTime: new Date().toISOString(), totalVolumeKg: fixture.sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0), sets: fixture.sets };
      value = fixture.session;
    } else if (path === `/workouts/${sessionId}`) value = fixture.session;
    else throw new Error(`Fixture blocked unexpected request: ${config.method} ${path}`);
    if (mutation) { fixture.requests.push(path); persist(); }
    if (mutation && failNext === 'lost-response') { failNext = ''; throw new Error('Fixture: response lost after server save'); }
    // Match a real JSON response: React state must never share the fixture's mutable server arrays.
    return { data: { data: structuredClone(value) }, status: 200, statusText: 'OK', headers: {}, config };
  };
}

export default function WorkoutPreview() {
  const [failure, setFailure] = useState('');
  const [layout, setLayout] = useState('');
  useEffect(() => {
    const measure = () => {
      const main = document.querySelector('.workout-session, .workout-summary');
      if (!main) return;

      setLayout(`${innerWidth}px viewport / ${document.documentElement.scrollWidth}px content / zoom ${visualViewport.scale.toFixed(2)} / ${document.documentElement.style.colorScheme} / server sets ${fixture.sets.length}`);
    };
    const observer = new ResizeObserver(measure); observer.observe(document.body);
    const timer = setInterval(measure, 1000);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, []);
  return <BrowserRouter><AuthProvider><div className="app-shell workout-focus"><div className="app-workspace"><div style={{ padding: '8px 16px', fontSize: 12, color: 'var(--color-text-secondary)', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}><span>Isolated workout fixture · {scenario} · {appearance} · no account writes</span><button type="button" onClick={reset} style={{ minHeight: 32, textDecoration: 'underline' }}>Reset fixture</button><button type="button" style={{ minHeight: 44 }} onClick={() => { const next = document.documentElement.classList.contains("dark-theme") ? "light" : "dark"; document.documentElement.className = `${next}-theme${next === "dark" ? " dark" : ""}`; document.documentElement.style.colorScheme = next; }}>Switch fixture theme</button><label>Next write <select style={{ fontSize: 16, minHeight: 44 }} aria-label="Fixture request failure" value={failure} onChange={(event) => { setFailure(event.target.value); failNext = event.target.value; }}><option value="">Succeed</option><option value="network">Fail before save</option><option value="lost-response">Lose saved response</option></select></label></div><output style={{ display: "block", fontSize: 10, padding: "0 16px", color: "var(--color-text-secondary)" }}>{layout}</output><div className="app-content"><div className="route-view"><Routes><Route path="/workout" element={<main style={{ padding: 24 }}><h1>Fixture minimized</h1><p>The synthetic session remains active.</p><Link to={`/dev/workout-preview.html?state=${scenario}&theme=${appearance}`}>Resume fixture workout</Link></main>} /><Route path="/workout/history" element={<main style={{ padding: 24 }}><h1>Fixture history destination</h1><p>Done navigation verified. No account data.</p><Link to={`/dev/workout-preview.html?state=${scenario}&theme=${appearance}`}>Return to fixture</Link></main>} /><Route path="*" element={<WorkoutLogScreen />} /></Routes></div></div></div></div></AuthProvider></BrowserRouter>;
}
if (import.meta.env.DEV) { window.__phase5Root ??= createRoot(document.getElementById('root')); window.__phase5Root.render(<WorkoutPreview />); }
