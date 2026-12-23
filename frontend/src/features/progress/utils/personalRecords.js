const conventionLabels = {
  TOTAL_LOAD: 'Total load',
  DUMBBELL_PER_HAND: 'Per hand',
  BARBELL_PLATES_ONLY: 'Plates only · bar excluded',
  MACHINE_STACK: 'Machine/cable stack',
  BODYWEIGHT: 'Bodyweight',
  UNKNOWN: 'Weight convention unknown',
};

export function recordPresentation(record) {
  const date = record.achievedAt ? new Date(record.achievedAt) : null;
  const dated = date && !Number.isNaN(date.getTime());
  return {
    historical: record.source === 'HISTORICAL',
    bodyweight: record.bodyweight === true,
    dateTime: dated ? record.achievedAt : undefined,
    dateLabel: dated ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date unknown',
    conventionLabel: conventionLabels[record.weightConvention] || '',
  };
}
