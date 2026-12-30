import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, CalendarDays, Clock3, Utensils } from 'lucide-react';
import { getCurrentPlan } from '../../../services/apiClient';
import { label } from '../../onboarding/planningForm';
import AppButton from '../../../common/components/AppButton';
import SettingsGroup from './SettingsGroup';
import SettingsItem from './SettingsItem';

export default function PersonalPlanSummary() {
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setFailed(false);
    try { const response = await getCurrentPlan(); setPlan(response.data?.data || null); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const preferences = plan?.preferences;
  return <SettingsGroup title="Personal plan" action={!loading && !failed && <AppButton variant="text" onClick={() => navigate('/onboarding')}>{preferences ? 'Edit personal plan' : 'Create plan'}</AppButton>}
    footer={preferences ? 'Recalculation creates a preview. Nothing changes until you approve and activate.' : undefined}>
    {loading ? <div role="status" aria-label="Loading personal plan" className="profile-section-padding"><span className="skeleton profile-skeleton-line" /><span className="skeleton profile-skeleton-line" /></div>
      : failed ? <div className="profile-section-padding"><p role="alert" className="profile-error">Your plan details could not load.</p><AppButton variant="text" onClick={load}>Retry plan details</AppButton></div>
      : preferences ? <>
        <SettingsItem icon={Activity} label="Activity level" value={preferences.activityLevel ? label(preferences.activityLevel) : 'Not set'} />
        <SettingsItem icon={Clock3} label="Session length" value={preferences.sessionMinutes ? `${preferences.sessionMinutes} min` : 'Not set'} />
        <SettingsItem icon={CalendarDays} label="Training days" value={Array.isArray(preferences.weekdays) && preferences.weekdays.length ? preferences.weekdays.map(day => day.charAt(0) + day.slice(1).toLowerCase()).join(', ') : 'Not set'} />
        <SettingsItem icon={Utensils} label="Food preferences" value={preferences.dietaryPreferences || 'Not specified'} />
        {preferences.physicalLimitations && <div className="profile-section-padding"><p className="profile-help">Physical limitations: {preferences.physicalLimitations}</p></div>}
        <div className="profile-section-padding"><AppButton variant="secondary" onClick={() => navigate('/onboarding?recalculate=true')}>Recalculate recommended targets</AppButton></div>
      </> : <div className="profile-empty"><CalendarDays size={25} aria-hidden="true" /><h3>No personal plan yet</h3><p>Choose a Smart Plan or set your own training and nutrition preferences.</p></div>}
  </SettingsGroup>;
}
