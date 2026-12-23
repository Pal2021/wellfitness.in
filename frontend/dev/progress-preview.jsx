// Isolated, read-only development fixture. All Axios calls terminate in this adapter.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/common/context/AuthContext';
import { ThemeProvider, useTheme } from '../src/common/context/ThemeContext';
import { FeatureContext } from '../src/common/context/FeatureContext';
import AppHeader from '../src/common/components/AppHeader';
import BottomNav from '../src/common/components/BottomNav';
import SideNav from '../src/common/components/SideNav';
import ProgressScreen from '../src/features/progress/pages/ProgressScreen';
import HistoryScreen from '../src/features/workout/pages/HistoryScreen';
import api from '../src/services/api';
import '../src/index.css';

const params = new URLSearchParams(window.location.search);
const scenario = params.get('state') || 'populated';
const features = { loading: false, enabled: true, coach: false };
const profile = { id: 'phase7-fixture', name: 'Progress Preview', unitsWeight: params.get('units') === 'lb' ? 'LB' : 'KG' };
const start = (days) => { const date = new Date(); date.setDate(date.getDate() - days); date.setHours(17, 0, 0, 0); return date; };
const sessions = scenario === 'empty' ? [] : [0, 2, 8, 15, 22, 35].map((days, index) => {
  const date = start(days);
  const sets = [1, 2, 3].map((setNumber) => ({ id: `press-${index}-${setNumber}`, exerciseId: 'fixture-press', exerciseName: 'Bench Press', setNumber, weightKg: 60 - index * 2.5, reps: 8, rpe: 8, completed: true, isPr: index === 0 && setNumber === 1 })).concat([1, 2, 3].map((setNumber) => ({ id: `row-${index}-${setNumber}`, exerciseId: 'fixture-row', exerciseName: 'Cable Row', setNumber, weightKg: 40, reps: 12, completed: true, isPr: false })));
  return { id: `fixture-session-${index}`, splitDayLabel: index % 2 ? 'Pull A' : 'Push A', startTime: date.toISOString(), endTime: new Date(date.getTime() + 45 * 60000).toISOString(), status: 'COMPLETED', totalVolumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0), sets };
});
let failNext = false;
if (import.meta.env.DEV) {
  if (window.location.host !== '127.0.0.1:5174') throw new Error('Use the isolated origin http://127.0.0.1:5174');
  localStorage.setItem('authToken', 'isolated-phase7-fixture');
  localStorage.setItem('wellfitness-theme', params.get('theme') === 'light' ? 'light' : 'dark');
  api.defaults.adapter = async (config) => {
    if (config.method !== 'get') throw new Error('Read-only fixture blocks writes');
    await new Promise((resolve) => setTimeout(resolve, scenario === 'loading' ? 30000 : 100));
    const path = config.url;
    if (failNext && path.endsWith('/sets')) { failNext = false; throw new Error('Fixture set-detail failure'); }
    if (scenario === 'error' && path !== '/profile') throw new Error('Fixture request failed');
    if (scenario === 'summary-error' && path === '/dashboard') throw new Error('Fixture summary failed');
    if (scenario === 'exercise-error' && path === '/workouts/exercise-progress') throw new Error('Fixture exercises failed');
    let value, pagination;
    if (path === '/profile') value = profile;
    else if (path === '/dashboard') value = { totalWorkouts: scenario === 'empty' ? 0 : 42, streak: { current: scenario === 'empty' ? 0 : 2, longest: scenario === 'empty' ? 0 : 7 } };
    else if (path === '/prs') value = scenario === 'empty' ? [] : [{ id: 'fixture-pr-1', exerciseName: 'Bench Press', estimated1rm: 76, achievedAt: start(0).toISOString() }, { id: 'fixture-pr-2', exerciseName: 'Cable Row', estimated1rm: 56, achievedAt: start(2).toISOString() }];
    else if (path === '/workouts/history') {
      const paged = config.params.size === 20;
      value = paged ? (config.params.page === 0 ? sessions.slice(0, 4) : sessions.slice(3)) : sessions;
      pagination = { hasNext: paged && config.params.page === 0 && sessions.length > 4 };
    } else if (path === '/workouts/exercise-progress') value = scenario === 'empty' ? [] : [{ exerciseId: 'fixture-press', exerciseName: 'Bench Press', sessionCount: sessions.length, lastPerformedAt: sessions[0].startTime }, { exerciseId: 'fixture-row', exerciseName: 'Cable Row', sessionCount: sessions.length, lastPerformedAt: sessions[0].startTime }];
    else if (path.startsWith('/workouts/exercise-progress/')) {
      const id = path.split('/').at(-1);
      value = sessions.map((session) => { const sets = session.sets.filter((set) => set.exerciseId === id); return { sessionId: session.id, startTime: session.startTime, splitDayLabel: session.splitDayLabel, sets, bestWeightKg: Math.max(...sets.map((set) => set.weightKg)), volumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0) }; });
    } else if (path.endsWith('/sets')) value = sessions.find((session) => path === `/workouts/${session.id}/sets`)?.sets || [];
    else throw new Error(`Fixture blocked unexpected endpoint ${path}`);
    return { data: { data: structuredClone(value), pagination }, status: 200, statusText: 'OK', headers: {}, config };
  };
}

export default function ProgressPreview() {
  const { toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [size, setSize] = useState('');
  useEffect(() => {
    const measure = () => setSize(`${window.innerWidth}px / content ${document.documentElement.scrollWidth}px`);
    measure(); window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return <><aside style={{ padding: '8px 16px', fontSize: 11, color: 'var(--color-text-secondary)' }}>Isolated progress fixture / read-only requests / {size}<button type="button" onClick={toggleTheme} style={{ minHeight: 44, paddingInline: 12 }}>Switch theme</button><button type="button" onClick={() => { failNext = true; }} style={{ minHeight: 44, paddingInline: 12 }}>Fail next details</button></aside><div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}><SideNav isCollapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} /><div className="app-workspace"><AppHeader /><div className="app-content"><div className="route-view"><Routes><Route path="/progress" element={<ProgressScreen />} /><Route path="/workout/history" element={<HistoryScreen />} /><Route path="*" element={<p>Fixture supports Progress and History.</p>} /></Routes></div></div></div><BottomNav /></div></>;
}
if (import.meta.env.DEV) {
  window.__progressPreviewRoot ??= createRoot(document.getElementById('root'));
  const route = params.get('screen') === 'history' ? '/workout/history' : '/progress';
  window.__progressPreviewRoot.render(<AuthProvider><ThemeProvider><FeatureContext.Provider value={features}><MemoryRouter initialEntries={[`${route}${params.get('exerciseId') ? `?exerciseId=${params.get('exerciseId')}` : ''}`]}><ProgressPreview /></MemoryRouter></FeatureContext.Provider></ThemeProvider></AuthProvider>);
}
