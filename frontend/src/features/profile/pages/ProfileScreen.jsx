import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, History, LayoutList, LogOut, Moon, Pencil, RefreshCw, Ruler, Settings2, Sun, Target, UserRound, Weight } from 'lucide-react';
import { useAuth } from '../../../common/context/AuthContext';
import { useTheme } from '../../../common/context/ThemeContext';
import { getProfile, updateProfile, getAccountDeletionAvailability } from '../../../services/apiClient';
import DeleteAccountDialog from '../components/DeleteAccountDialog';
import { getActiveUserSplit } from '../../split/services/splitService';
import ProfileEditor from '../components/ProfileEditor';
import ProfileTag from '../components/ProfileTag';
import QuickAction from '../components/QuickAction';
import SettingsItem from '../components/SettingsItem';
import PersonalPlanSummary from '../components/PersonalPlanSummary';
import ConnectedApps from '../components/ConnectedApps';


const goals = [
  { value: 'LOSE_WEIGHT', label: 'Lose weight', detail: 'Get leaner' },
  { value: 'GAIN_WEIGHT', label: 'Gain weight', detail: 'Build healthy body mass' },
  { value: 'BUILD_MUSCLE', label: 'Build muscle', detail: 'Grow stronger' },
  { value: 'GET_STRONGER', label: 'Get stronger', detail: 'Improve your lifts' },
  { value: 'STAY_FIT', label: 'Stay fit', detail: 'Feel your best' },
];
const panelStyle = { background: 'var(--color-bg-card)', borderColor: 'var(--color-border)' };

function Avatar({ name, photoUrl }) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'W';
  return <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-brand text-2xl font-semibold text-onbrand   ">{photoUrl && !imageFailed ? <img src={photoUrl} alt="Profile" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : initials}</div>;
}

function formatWeight(user) {
  const kg = Number(user?.bodyweightKg);
  if (!kg) return 'Add your weight';
  return user?.unitsWeight === 'LB' ? `${(kg * 2.20462).toFixed(1)} lb` : `${kg.toFixed(1)} kg`;
}

function formatHeight(user) {
  const cm = Number(user?.heightCm);
  if (!cm) return 'Add your height';
  const inches = Math.round(cm / 2.54 * 10) / 10;
  return user?.unitsHeight === 'IN' ? `${Math.floor(inches / 12)} ft ${Number((inches % 12).toFixed(1))} in` : `${cm} cm`;
}

function requestMessage(error) {
  return error?.response?.data?.message || error?.message || 'Could not save changes. Please try again.';
}

export default function ProfileScreen() {
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [loadError, setLoadError] = useState('');
  const [splitName, setSplitName] = useState(null);
  const [activeEditor, setActiveEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [recalculatePrompt, setRecalculatePrompt] = useState(false);
  const [deletionEnabled, setDeletionEnabled] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  useEffect(() => {
    let alive = true;
    getAccountDeletionAvailability().then(({ data }) => {
      if (alive) setDeletionEnabled(data?.data?.enabled === true);
    }).catch(() => { if (alive) setDeletionEnabled(false); });
    return () => { alive = false; };
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    const [profileResult, splitResult] = await Promise.allSettled([
      getProfile(), getActiveUserSplit(),
    ]);
    if (profileResult.status === 'fulfilled') updateUser(profileResult.value.data?.data || {});
    else setLoadError('Could not refresh your profile. Showing your last saved details.');
    setSplitName(splitResult.status === 'fulfilled' ? splitResult.value?.name || null : null);
    if (splitResult.status === 'rejected') {
      setLoadError((current) => current || 'Some profile details could not load. Tap retry to refresh.');
    }
  }, [updateUser]);

  useEffect(() => { load(); }, [load]);

  const saveChanges = async (changes) => {
    setSaving(true);
    setSaveError('');
    setFeedback('');
    try {
      const response = await updateProfile(changes);
      const updated = response.data?.data;
      if (updated && typeof updated === 'object') updateUser(updated);
      else {
        const fresh = await getProfile();
        updateUser(fresh.data?.data || changes);
      }
      setActiveEditor(null);
      setFeedback('Changes saved.');
      if (['goal', 'heightCm', 'bodyweightKg'].some((key) => key in changes)) setRecalculatePrompt(true);
    } catch (error) {
      setSaveError(requestMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (type) => {
    setSaveError('');
    setFeedback('');
    setActiveEditor(type);
  };

  const goalLabel = goals.find((goal) => goal.value === user?.goal)?.label || user?.goal?.replaceAll('_', ' ').toLowerCase();

  return (
    <div className="min-h-screen pb-32 md:pb-12" style={{ background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)' }}>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8 md:py-10">
        <header className="mb-6">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand"><UserRound size={16} aria-hidden="true" /> Your account</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Profile</h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--color-text-secondary)' }}>Your training details and preferences, all in one place.</p>
        </header>

        {loadError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm"><span>{loadError}</span><button type="button" onClick={load} className="inline-flex items-center gap-1 font-bold text-brand"><RefreshCw size={15} /> Retry</button></div>}
        {feedback && <p role="status" className="mb-5 rounded-xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm text-positive">{feedback}</p>}
        {saveError && !activeEditor && <p role="alert" className="mb-5 rounded-xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{saveError}</p>}

        <section className="relative overflow-hidden rounded-xl border border-brand/20 bg-panel p-4 text-ink sm:p-6">

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            <Avatar key={user?.profilePhotoUrl || 'avatar'} name={user?.name} photoUrl={user?.profilePhotoUrl} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand">WellFitness member</p>
              <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{user?.name || 'Your profile'}</h2>
              {user?.email && <p className="mt-1 truncate text-sm text-muted">{user.email}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {user?.daysPerWeek > 0 && <ProfileTag label={`${user.daysPerWeek} days/week`} />}
                {user?.experience && <ProfileTag label={user.experience.toLowerCase()} />}
                {goalLabel && <ProfileTag label={goalLabel} />}
              </div>
            </div>
            <button type="button" onClick={() => openEditor('identity')} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-control bg-elevated px-4 text-sm font-bold transition hover:bg-elevated sm:w-auto sm:self-start"><Pencil size={16} aria-hidden="true" /> Edit profile</button>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
          <div className="space-y-8">
            <section aria-labelledby="profile-shortcuts-title">
              <h2 id="profile-shortcuts-title" className="mb-3 text-lg font-semibold">Your training</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <QuickAction icon={History} label="Workout history" detail="Review completed sessions" onClick={() => navigate('/workout/history')} />
                <QuickAction icon={LayoutList} label="Training plan" detail="Manage your training days" onClick={() => navigate('/splits')} />
              </div>
            </section>

            <section aria-labelledby="profile-goal-title" className="rounded-xl border p-5 sm:p-6" style={panelStyle}>
              <div className="mb-4 flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand"><Target size={20} /></span><div><h2 id="profile-goal-title" className="text-lg font-semibold">Fitness goal</h2><p className="mt-0.5 text-xs" style={{ color: 'var(--color-text-secondary)' }}>Choose what you are working toward.</p></div></div>
              <label className="block text-sm text-muted" htmlFor="profile-goal">Current goal</label><select id="profile-goal" value={user?.goal || ''} disabled={saving} onChange={event => saveChanges({ goal: event.target.value })} className="mt-2 w-full rounded-xl border border-control bg-panel px-3 py-3"><option value="" disabled>Choose a goal</option>{goals.map(goal => <option key={goal.value} value={goal.value}>{goal.label}</option>)}</select>
            </section>
          </div>

          <div className="space-y-8">
            <section aria-labelledby="profile-settings-title">
              <h2 id="profile-settings-title" className="mb-3 text-lg font-semibold">Settings</h2>
              <div className="overflow-hidden rounded-xl border" style={panelStyle}>
                <SettingsItem first icon={LayoutList} label="Training split" value={splitName || 'Choose a split'} onClick={() => navigate('/splits')} />
                <SettingsItem icon={CalendarDays} label="Training preferences" value={`${user?.daysPerWeek || 'Set'} days/week · ${user?.experience?.toLowerCase() || 'set experience'}`} onClick={() => openEditor('training')} />
                <SettingsItem icon={Weight} label="Body weight" value={formatWeight(user)} onClick={() => openEditor('weight')} />
                <SettingsItem icon={Ruler} label="Height" value={formatHeight(user)} onClick={() => openEditor('height')} />
                <SettingsItem icon={Bell} label="Preferred workout time" value={user?.notificationTime || 'Not set'} onClick={() => openEditor('reminder')} />
                <button type="button" onClick={toggleTheme} aria-pressed={theme === 'dark'} className="flex min-h-18 w-full items-center gap-3 border-t px-4 py-4 text-left transition hover:bg-brand/5 focus-visible:outline-2 focus-visible:outline-brand sm:px-5" style={{ borderColor: 'var(--color-border)' }}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">{theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}</span><span className="min-w-0 flex-1"><span className="block text-sm font-bold">Appearance</span><span className="mt-0.5 block text-xs" style={{ color: 'var(--color-text-secondary)' }}>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</span></span><span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${theme === 'dark' ? 'bg-brand' : 'bg-gray-500'}`}><span className={`h-5 w-5 rounded-full bg-white transition-transform ${theme === 'dark' ? 'translate-x-5' : ''}`} /></span></button>
                <SettingsItem icon={Settings2} label="Units" value={`${user?.unitsWeight || 'KG'} · ${user?.unitsHeight || 'CM'}`} onClick={() => openEditor('units')} />
              </div>
            </section>

            <section className="rounded-xl border p-5 sm:p-6" style={panelStyle}>
              <h2 className="text-lg font-semibold">Account</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>Finished for now? You can sign back in anytime.</p>
              <button type="button" onClick={() => { if (window.confirm('Log out? You can resume saved active workouts after signing in.')) logout(); }} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-negative/30 px-4 text-sm font-semibold text-negative transition hover:bg-negative/10"><LogOut size={18} aria-hidden="true" /> Log out</button>
              {deletionEnabled && <div className="mt-5 border-t border-line pt-4"><button type="button" onClick={() => setShowDeleteDialog(true)} className="min-h-12 text-sm font-semibold text-negative">Delete account</button><p className="text-xs text-muted">Permanently remove your account and related data.</p></div>}
            </section>
          </div>
        </div>
        {recalculatePrompt && <section role="status" className="mt-6 rounded-xl border border-brand/30 p-4"><h2 className="font-semibold">Review targets after this change?</h2><p className="mt-2 text-sm text-muted">Your current nutrition targets have not changed.</p><div className="mt-3 flex flex-wrap gap-2"><button className="app-button app-button--primary" onClick={() => navigate('/onboarding?recalculate=true')}>Recalculate recommended targets</button><button className="app-button app-button--secondary" onClick={() => { setRecalculatePrompt(false); setFeedback('Current targets kept.'); }}>Keep current targets</button></div></section>}
        <ConnectedApps />
        <PersonalPlanSummary />
      </main>
      {activeEditor && <ProfileEditor key={activeEditor} type={activeEditor} user={user} saving={saving} error={saveError} onSave={saveChanges} onClose={() => setActiveEditor(null)} />}
      {showDeleteDialog && <DeleteAccountDialog onClose={() => setShowDeleteDialog(false)} onDeleted={logout} />}
    </div>
  );
}
