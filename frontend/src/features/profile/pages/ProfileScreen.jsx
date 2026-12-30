import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Clock3, History, LayoutList, LogOut, Moon, Pencil, Ruler, Settings2, ShieldCheck, Sun, Target, Trash2, Weight, CircleHelp, FileText } from 'lucide-react';
import { useAuth } from '../../../common/context/AuthContext';
import { useTheme } from '../../../common/context/ThemeContext';
import { getProfile, updateProfile, getAccountDeletionAvailability } from '../../../services/apiClient';
import { formatHeight, formatWeight } from '../../../common/utils/measurements';
import { getActiveUserSplit } from '../../split/services/splitService';
import AppButton from '../../../common/components/AppButton';
import Skeleton from '../../../common/components/Skeleton';
import ProfileEditor from '../components/ProfileEditor';
import ProfileDialog from '../components/ProfileDialog';
import SettingsGroup from '../components/SettingsGroup';
import SettingsItem from '../components/SettingsItem';
import PersonalPlanSummary from '../components/PersonalPlanSummary';
import NutritionSettings from '../components/NutritionSettings';
import ConnectedApps from '../components/ConnectedApps';
import DeleteAccountDialog from '../components/DeleteAccountDialog';
import { profileGoals } from '../utils/profileForm';
import '../styles/profile.css';

function Avatar({ name, photoUrl }) {
  const [failed, setFailed] = useState(false);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || 'W';
  return <div className="profile-avatar" aria-hidden="true">{photoUrl && !failed ? <img src={photoUrl} alt="" onError={() => setFailed(true)} /> : initials}</div>;
}

export default function ProfileScreen() {
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [splitName, setSplitName] = useState(null);
  const [splitFailed, setSplitFailed] = useState(false);
  const [activeEditor, setActiveEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [recalculatePrompt, setRecalculatePrompt] = useState(false);
  const [deletionEnabled, setDeletionEnabled] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [signOut, setSignOut] = useState(false);
  const loadId = useRef(0);
  const pending = useRef(false);

  useEffect(() => {
    let alive = true;
    getAccountDeletionAvailability().then(({ data }) => { if (alive) setDeletionEnabled(data?.data?.enabled === true); })
      .catch(() => { if (alive) setDeletionEnabled(false); });
    return () => { alive = false; };
  }, []);
  const load = useCallback(async () => {
    const request = ++loadId.current;
    setLoading(true); setLoadError('');
    const [profile, split] = await Promise.allSettled([getProfile(), getActiveUserSplit()]);
    if (request !== loadId.current) return;
    if (profile.status === 'fulfilled') updateUser(profile.value.data?.data || {});
    else setLoadError('Could not refresh your profile. Your last saved details are shown.');
    setSplitFailed(split.status === 'rejected');
    if (split.status === 'fulfilled') setSplitName(split.value?.name || null);
    else setLoadError(current => current || 'Training details could not load. Your other settings are available.');
    setLoading(false);
  }, [updateUser]);
  useEffect(() => { const sequence = loadId; load(); return () => { sequence.current++; }; }, [load]);
  const saveChanges = async changes => {
    if (pending.current) return;
    pending.current = true; setSaving(true); setSaveError(''); setFeedback('');
    try {
      const response = await updateProfile(changes);
      if (response.data?.data && typeof response.data.data === 'object') updateUser(response.data.data);
      else { const fresh = await getProfile(); updateUser(fresh.data?.data || changes); }
      setActiveEditor(null); setFeedback('Changes saved.');
      if (['goal', 'heightCm', 'bodyweightKg'].some(key => key in changes)) setRecalculatePrompt(true);
    } catch (failure) { setSaveError(failure?.response?.data?.message || 'Could not save changes. Please try again.'); }
    finally { pending.current = false; setSaving(false); }
  };
  const edit = type => { setSaveError(''); setFeedback(''); setActiveEditor(type); };
  const goalLabel = profileGoals.find(([value]) => value === user?.goal)?.[1] || 'Set your fitness goal';

  return <main className="profile-page">
    {loadError && <div role="alert" className="profile-notice"><p>{loadError}</p><AppButton variant="text" onClick={load}>Retry profile</AppButton></div>}
    {feedback && <p role="status" className="profile-success">{feedback}</p>}
    {loading ? <Skeleton label="Loading profile settings" /> : <>
      <section className="profile-identity" aria-label="Your profile">
        <Avatar key={user?.profilePhotoUrl || 'initials'} name={user?.name} photoUrl={user?.profilePhotoUrl} />
        <div className="profile-identity-text"><h2>{user?.name || 'Your profile'}</h2>{user?.email && <p>{user.email}</p>}<span>{goalLabel}</span></div>
        <AppButton variant="secondary" onClick={() => edit('identity')}><Pencil size={16} aria-hidden="true" />Edit profile</AppButton>
      </section>
      {recalculatePrompt && <section className="profile-review" aria-label="Review your targets"><div><h2 className="type-headline">Review your plan?</h2><p>Your current nutrition targets have not changed.</p></div>
        <div><AppButton variant="secondary" onClick={() => navigate('/onboarding?recalculate=true')}>Review recommendations</AppButton>
          <AppButton variant="text" onClick={() => { setRecalculatePrompt(false); setFeedback('Current targets kept.'); }}>Keep current targets</AppButton></div></section>}
      <div className="profile-columns">
        <div className="profile-column">
          <SettingsGroup title="Health details" action={<AppButton variant="text" onClick={() => navigate('/weight')} aria-label="View body weight history">History</AppButton>}>
            <SettingsItem icon={Target} label="Fitness goal" value={goalLabel} onClick={() => edit('goal')} />
            <SettingsItem icon={Weight} label="Body weight" value={Number(user?.bodyweightKg) > 0 ? formatWeight(user.bodyweightKg, user) : 'Not set'} onClick={() => edit('weight')} />
            <SettingsItem icon={Ruler} label="Height" value={Number(user?.heightCm) > 0 ? formatHeight(user.heightCm, user) : 'Not set'} onClick={() => edit('height')} />
          </SettingsGroup>
          <SettingsGroup title="Training">
            <SettingsItem icon={CalendarDays} label="Training preferences" detail={user?.experience ? `${user.experience.charAt(0)}${user.experience.slice(1).toLowerCase()}` : 'Set your experience'} value={user?.daysPerWeek > 0 ? `${user.daysPerWeek} days/week` : 'Not set'} onClick={() => edit('training')} />
            <SettingsItem icon={Clock3} label="Preferred workout time" value={user?.notificationTime || 'Not set'} onClick={() => edit('reminder')} />
            <SettingsItem icon={LayoutList} label="Training split" value={splitFailed ? 'Unavailable' : splitName || 'Choose a split'} onClick={() => navigate('/splits')} />
            <SettingsItem icon={History} label="Workout history" onClick={() => navigate('/workout/history')} />
          </SettingsGroup>
          <PersonalPlanSummary />
          <NutritionSettings />
        </div>
        <div className="profile-column">
          <SettingsGroup title="Appearance & units" footer="Appearance is saved on this device. Measurement units are saved to your account.">
            <button type="button" role="switch" aria-checked={theme === 'dark'} aria-label="Dark appearance" className="profile-setting-row" onClick={toggleTheme}>
              <span className="profile-row-icon">{theme === 'dark' ? <Moon size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}</span>
              <span className="profile-row-content"><span className="profile-row-label">Dark appearance</span><span className="profile-row-detail">{theme === 'dark' ? 'On' : 'Off'}</span></span>
              <span className={`profile-switch${theme === 'dark' ? ' is-on' : ''}`} aria-hidden="true"><span /></span>
            </button>
            <SettingsItem icon={Settings2} label="Measurement units" value={`${user?.unitsWeight || 'KG'} / ${user?.unitsHeight === 'IN' ? 'ft, in' : 'cm'}`} onClick={() => edit('units')} />
          </SettingsGroup>
          <ConnectedApps />
          <SettingsGroup title="Account" footer="Your saved records stay in your account when you sign out.">
            <SettingsItem icon={LogOut} label="Sign out" onClick={() => setSignOut(true)} />
            {deletionEnabled && <SettingsItem icon={Trash2} label="Delete account" ariaLabel="Delete account" detail="Permanently remove your account and records" destructive onClick={() => setShowDeleteDialog(true)} />}
          </SettingsGroup>
          <SettingsGroup title="Help & information">
            <SettingsItem icon={CircleHelp} label="Help & support" onClick={() => navigate('/support')} />
            <SettingsItem icon={ShieldCheck} label="Privacy policy" onClick={() => navigate('/privacy')} />
            <SettingsItem icon={FileText} label="Terms of service" onClick={() => navigate('/terms')} />
          </SettingsGroup>
          <p className="profile-wordmark">WellFitness<span>Training, nutrition and progress.</span></p>
        </div>
      </div>
    </>}
    {activeEditor && <ProfileEditor key={activeEditor} type={activeEditor} user={user} saving={saving} error={saveError} onSave={saveChanges} onClose={() => setActiveEditor(null)} />}
    {showDeleteDialog && <DeleteAccountDialog onClose={() => setShowDeleteDialog(false)} onDeleted={logout} />}
    {signOut && <ProfileDialog title="Sign out?" description="Your saved records stay in your account. Sign in again whenever you are ready." onClose={() => setSignOut(false)}>
      <div className="profile-sheet-actions"><AppButton variant="secondary" onClick={() => setSignOut(false)}>Cancel</AppButton><AppButton onClick={logout}>Sign out</AppButton></div>
    </ProfileDialog>}
  </main>;
}
