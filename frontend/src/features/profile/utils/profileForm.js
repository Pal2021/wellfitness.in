import { CM_PER_INCH, KG_PER_LB, heightParts } from '../../../common/utils/measurements.js';

export const profileGoals = [
  ['LOSE_WEIGHT', 'Lose weight'], ['GAIN_WEIGHT', 'Gain weight'], ['BUILD_MUSCLE', 'Build muscle'],
  ['GET_STRONGER', 'Get stronger'], ['STAY_FIT', 'Stay fit'],
];
export function initialProfileValues(user) {
  return {
    name: user?.name || '', profilePhotoUrl: user?.profilePhotoUrl || '', goal: user?.goal || '',
    experience: user?.experience || '', daysPerWeek: user?.daysPerWeek || '',
    weight: user?.bodyweightKg ? (user.unitsWeight === 'LB' ? (Number(user.bodyweightKg) / KG_PER_LB).toFixed(1) : user.bodyweightKg) : '',
    height: user?.heightCm || '', heightFeet: user?.heightCm ? heightParts(user.heightCm).feet : '',
    heightInches: user?.heightCm ? heightParts(user.heightCm).inches : '',
    notificationTime: /^\d{2}:\d{2}$/.test(user?.notificationTime || '') ? user.notificationTime : '',
    unitsWeight: user?.unitsWeight || 'KG', unitsHeight: user?.unitsHeight || 'CM',
  };
}
export function profileChanges(type, draft, user) {
  switch (type) {
    case 'identity': {
      const name = draft.name.trim(), profilePhotoUrl = draft.profilePhotoUrl.trim();
      if (!name || name.length > 100) throw new Error('Enter a name of 1 to 100 characters.');
      if (profilePhotoUrl.length > 500 || (profilePhotoUrl && !/^https?:\/\/[^\s]+$/.test(profilePhotoUrl)))
        throw new Error('Use an http or https photo link, or leave it empty.');
      return { name, profilePhotoUrl };
    }
    case 'goal':
      if (!profileGoals.some(([value]) => value === draft.goal)) throw new Error('Choose a fitness goal.');
      return { goal: draft.goal };
    case 'training': {
      const daysPerWeek = Number(draft.daysPerWeek);
      if (!['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(draft.experience) || !Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7)
        throw new Error('Choose your experience and 1 to 7 training days.');
      return { experience: draft.experience, daysPerWeek };
    }
    case 'weight': {
      const kg = draft.weight === '' ? NaN : Number(draft.weight) * (user?.unitsWeight === 'LB' ? KG_PER_LB : 1);
      if (!Number.isFinite(kg) || kg < 20 || kg > 500) throw new Error('Enter a weight between 20 and 500 kg (44.1–1102.3 lb).');
      return { bodyweightKg: Number(kg.toFixed(2)) };
    }
    case 'height': {
      const feet = Number(draft.heightFeet), inches = Number(draft.heightInches);
      const imperial = user?.unitsHeight === 'IN';
      const cm = imperial ? (draft.heightFeet === '' || draft.heightInches === '' ? NaN : (feet * 12 + inches) * CM_PER_INCH)
        : draft.height === '' ? NaN : Number(draft.height);
      if (!Number.isFinite(cm) || cm < 80 || cm > 250 || (imperial && (!Number.isInteger(feet) || inches < 0 || inches >= 12)))
        throw new Error('Enter a height between 80 and 250 cm; inches must be below 12.');
      return { heightCm: Math.round(cm) };
    }
    case 'reminder':
      if (draft.notificationTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.notificationTime)) throw new Error('Enter a valid workout time.');
      return { notificationTime: draft.notificationTime };
    case 'units':
      if (!['KG', 'LB'].includes(draft.unitsWeight) || !['CM', 'IN'].includes(draft.unitsHeight)) throw new Error('Choose valid measurement units.');
      return { unitsWeight: draft.unitsWeight, unitsHeight: draft.unitsHeight };
    default: throw new Error('Choose a supported profile setting.');
  }
}
