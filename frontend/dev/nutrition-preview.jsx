// Dev-only fixture: all requests are intercepted. Never mount against account APIs.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/common/context/AuthContext';
import { ThemeProvider, useTheme } from '../src/common/context/ThemeContext';
import { FeatureContext } from '../src/common/context/FeatureContext';
import AppHeader from '../src/common/components/AppHeader';
import BottomNav from '../src/common/components/BottomNav';
import SideNav from '../src/common/components/SideNav';
import DietScreen from '../src/features/diet/pages/DietScreen';
import api from '../src/services/api';
import '../src/index.css';

const params = new URLSearchParams(window.location.search);
const scenario = params.get('state') || 'populated';
const features = { loading: false, enabled: true, coach: true, nutritionEstimation: scenario !== 'manual' };
const today = new Date();
const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const key = `phase6-nutrition:${scenario}`;
const seed = () => ({
  targets: scenario === 'empty' ? null : { calories: 2200, proteinGrams: 150, carbsGrams: 250, fatGrams: 65 },
  entries: scenario === 'empty' ? [] : [
    { id: 'fixture-oats', loggedDate: date, mealType: 'BREAKFAST', foodName: 'Oats with blueberries', serving: '1 bowl', calories: 380, proteinGrams: 18, carbsGrams: 56, fatGrams: 10 },
    { id: 'fixture-lunch', loggedDate: date, mealType: 'LUNCH', foodName: 'Chicken, rice & vegetables', serving: '1 plate', calories: 620, proteinGrams: 48, carbsGrams: 74, fatGrams: 15 },
    { id: 'fixture-snack', loggedDate: date, mealType: 'SNACK', foodName: 'Greek yogurt', serving: '170 g', calories: 140, proteinGrams: 17, carbsGrams: 9, fatGrams: null },
  ],
});
let fixture;
let failNext = false;
try { fixture = JSON.parse(sessionStorage.getItem(key)) || seed(); } catch { fixture = seed(); }
if (import.meta.env.DEV) {
  // A dedicated origin keeps fixture credentials/theme separate from localhost:5173.
  if (window.location.host !== '127.0.0.1:5174') throw new Error('Open this fixture only at http://127.0.0.1:5174/dev/nutrition-preview.html');
  localStorage.setItem('authToken', 'isolated-development-fixture');
  localStorage.setItem('wellfitness-theme', params.get('theme') === 'light' ? 'light' : 'dark');
  api.defaults.adapter = async (config) => {
    const path = config.url;
    const method = config.method;
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    await new Promise((resolve) => setTimeout(resolve, 200));
    const write = method !== 'get';
    if (write && failNext) { failNext = false; throw new Error('Fixture write failed'); }
    let value;
    if (path === '/profile') value = { id: 'fixture-user', name: 'Nutrition Preview', unitsWeight: 'KG' };
    else if (path === '/ai/usage') value = { dailyActions: 20, remainingActions: 18, remainingTokens: 10000, serverNow: new Date().toISOString(), resetAt: new Date(Date.now() + 3600000).toISOString() };
    else if (path === '/diet/nutrients') value = { startDate: config.params.start, endDate: config.params.end, loggedDays: 0, calendarDays: 1, nutrients: [], recommendations: [], preferences: { age: null, referenceSex: 'UNSPECIFIED', referenceStandard: 'UNSPECIFIED', lifeStage: 'UNSPECIFIED', overrides: {} }, recommendationNote: 'This legacy fixture has no micronutrient data. See verify_nutrients.py for the Phase 13 fixture.' };
    else if (path === '/diet/recent-entries') value = fixture.entries;
    else if (path === '/diet/foods') value = { available: false, foods: [] };
    else if (path === '/diet/day') {
      if (scenario === 'error') throw new Error('Fixture diary unavailable');
      const entries = fixture.entries.filter((entry) => entry.loggedDate === config.params.date);
      const totals = Object.fromEntries(['calories', 'proteinGrams', 'carbsGrams', 'fatGrams'].map((metric) => [metric, entries.reduce((sum, entry) => sum + Number(entry[metric] || 0), 0)]));
      value = { date: config.params.date, entries, totals, targets: fixture.targets };
    } else if (path === '/diet/entries' && method === 'post') { value = { ...body, id: `fixture-food-${Date.now()}` }; fixture.entries.push(value); }
    else if (path.startsWith('/diet/entries/') && method === 'put') { value = { ...body, id: path.split('/').at(-1) }; fixture.entries = fixture.entries.map((entry) => entry.id === value.id ? value : entry); }
    else if (path.startsWith('/diet/entries/') && method === 'delete') { fixture.entries = fixture.entries.filter((entry) => entry.id !== path.split('/').at(-1)); value = null; }
    else if (path === '/diet/targets') value = fixture.targets = body;
    else if (path === '/diet/nutrition-estimate') value = { calories: 300, proteinGrams: 20, carbsGrams: 35, fatGrams: 9 };
    else throw new Error(`Fixture blocked unexpected request: ${method} ${path}`);
    if (write) sessionStorage.setItem(key, JSON.stringify(fixture));
    return { data: { data: structuredClone(value) }, status: 200, statusText: 'OK', headers: {}, config };
  };
}

export default function NutritionPreview() {
  const { toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [size, setSize] = useState('');
  useEffect(() => {
    const measure = () => setSize(`${window.innerWidth}px / content ${document.documentElement.scrollWidth}px`);
    measure(); window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return <><aside style={{ padding: '8px 16px', fontSize: 11, color: 'var(--color-text-secondary)' }}>Isolated nutrition fixture / no account writes / {size} <button type="button" onClick={toggleTheme} style={{ minHeight: 44, paddingInline: 12 }}>Switch theme</button><button type="button" onClick={() => { failNext = true; }} style={{ minHeight: 44, paddingInline: 12 }}>Fail next write</button></aside>
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}><SideNav isCollapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} /><div className="app-workspace"><AppHeader /><div className="app-content"><div className="route-view"><Routes><Route path="/diet" element={<DietScreen />} /><Route path="*" element={<p>Fixture only supports Nutrition.</p>} /></Routes></div></div></div><BottomNav /></div></>;
}
if (import.meta.env.DEV) {
  window.__nutritionPreviewRoot ??= createRoot(document.getElementById('root'));
  window.__nutritionPreviewRoot.render(<AuthProvider><ThemeProvider><FeatureContext.Provider value={features}><MemoryRouter initialEntries={['/diet']}><NutritionPreview /></MemoryRouter></FeatureContext.Provider></ThemeProvider></AuthProvider>);
}
