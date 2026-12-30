import { useState } from 'react';
import AppButton from '../../../common/components/AppButton';
import AppInput from '../../../common/components/AppInput';
import ProfileDialog from './ProfileDialog';
import { initialProfileValues, profileChanges, profileGoals } from '../utils/profileForm';

const fields = {
  identity: ['Edit profile', 'Your name and photo appear on your WellFitness profile.'],
  goal: ['Fitness goal', 'Your saved plan and nutrition targets stay unchanged until you review them.'],
  training: ['Training preferences', 'Set your experience and preferred weekly training frequency.'],
  weight: ['Body weight', 'This saves a measurement for today. Earlier dated measurements are preserved.'],
  height: ['Height', 'Use your current measurement.'],
  reminder: ['Workout time', 'Save a preferred training time. This does not enable device notifications.'],
  units: ['Measurement units', 'Change how measurements are displayed. Stored measurements stay in metric units.'],
};

export default function ProfileEditor({ type, user, saving, error, onSave, onClose }) {
  const [draft, setDraft] = useState(() => initialProfileValues(user));
  const [localError, setLocalError] = useState('');
  const set = (key, value) => { setDraft(current => ({ ...current, [key]: value })); setLocalError(''); };
  const select = (key, label, choices) => <div className="profile-form-field"><label htmlFor={`profile-edit-${key}`}>{label}</label>
    <select id={`profile-edit-${key}`} className="app-select" value={draft[key]} required onChange={event => set(key, event.target.value)}>
      <option value="" disabled>Choose an option</option>{choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select></div>;
  const input = (key, label, props = {}) => <AppInput name={`profile-edit-${key}`} label={label} value={draft[key]} onChange={event => set(key, event.target.value)} {...props} />;
  const submit = event => {
    event.preventDefault();
    if (saving) return;
    try { onSave(profileChanges(type, draft, user)); }
    catch (failure) { setLocalError(failure.message); }
  };
  return <ProfileDialog title={fields[type][0]} description={fields[type][1]} busy={saving} onClose={onClose}>
    <form onSubmit={submit} className="profile-form" aria-describedby={localError || error ? 'profile-edit-error' : undefined}>
      <fieldset disabled={saving}>
        {type === 'identity' && <>{input('name', 'Display name', { required: true, maxLength: 100, autoComplete: 'name', 'data-autofocus': true })}
          {input('profilePhotoUrl', 'Photo URL (optional)', { type: 'url', maxLength: 500, placeholder: 'https://example.com/photo.jpg', autoComplete: 'url' })}
          <p className="profile-help">Use an existing image link. Photo upload is not available.</p></>}
        {type === 'goal' && select('goal', 'Current goal', profileGoals)}
        {type === 'training' && <>{select('experience', 'Experience level', [['BEGINNER', 'Beginner'], ['INTERMEDIATE', 'Intermediate'], ['ADVANCED', 'Advanced']])}
          {select('daysPerWeek', 'Training days per week', [1, 2, 3, 4, 5, 6, 7].map(day => [day, `${day} ${day === 1 ? 'day' : 'days'}`]))}</>}
        {type === 'weight' && input('weight', `Body weight (${user?.unitsWeight === 'LB' ? 'lb' : 'kg'})`, { type: 'number', required: true, inputMode: 'decimal', min: 1, max: 1103, step: '0.01', 'data-autofocus': true })}
        {type === 'height' && (user?.unitsHeight === 'IN' ? <div className="profile-form-pair">
          {input('heightFeet', 'Height (ft)', { type: 'number', required: true, min: 2, max: 8, step: 1, inputMode: 'numeric', 'data-autofocus': true })}
          {input('heightInches', 'Height (in)', { type: 'number', required: true, min: 0, max: 11.9, step: '0.1', inputMode: 'decimal' })}
        </div> : input('height', 'Height (cm)', { type: 'number', required: true, min: 80, max: 250, step: 1, inputMode: 'numeric', 'data-autofocus': true }))}
        {type === 'reminder' && <>{input('notificationTime', 'Preferred workout time', { type: 'time', 'data-autofocus': true })}
          <AppButton variant="text" onClick={() => set('notificationTime', '')}>Clear time</AppButton></>}
        {type === 'units' && <div className="profile-form-pair">{select('unitsWeight', 'Weight', [['KG', 'Kilograms (kg)'], ['LB', 'Pounds (lb)']])}
          {select('unitsHeight', 'Height', [['CM', 'Centimetres (cm)'], ['IN', 'Feet and inches']])}</div>}
      </fieldset>
      {(localError || error) && <p id="profile-edit-error" role="alert" className="profile-error">{localError || error}</p>}
      <footer className="profile-sheet-actions"><AppButton variant="secondary" onClick={onClose} disabled={saving}>Cancel</AppButton>
        <AppButton type="submit" loading={saving}>Save changes</AppButton></footer>
    </form>
  </ProfileDialog>;
}
