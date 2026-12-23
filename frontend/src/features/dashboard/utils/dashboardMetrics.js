export const optionalSummaryCards = ["weekly", "nutrition", "progress", "recent", "coach"];

export function workoutPresentation(data) {
  const exerciseCount = data.plan?.exerciseCount ?? data.plan?.exercises?.length ?? null;
  const emptyPlan = !data.active && data.plan && !data.plan.isRestDay && exerciseCount === 0 && data.action.path.startsWith('/workout/log');
  return { exerciseCount, emptyPlan: Boolean(emptyPlan), path: emptyPlan ? '/splits' : data.action.path, label: emptyPlan ? 'Add exercises to your training plan' : data.action.label };
}

export function progressFor(value, target) {
  const amount = Number(value);
  const goal = Number(target);
  const hasValue = value !== null && value !== undefined && value !== "" && Number.isFinite(amount) && amount >= 0;
  const hasTarget = target !== null && target !== undefined && target !== "" && Number.isFinite(goal) && goal > 0;
  return {
    value: hasValue ? amount : null,
    target: hasTarget ? goal : null,
    ratio: hasValue && hasTarget ? Math.min(amount / goal, 1) : 0,
    overTarget: hasValue && hasTarget && amount > goal,
  };
}

export function trainingGoal(plan, sessions, today = new Date()) {
  const completed = sessions?.some((session) =>
    session.status === "COMPLETED" &&
    new Date(session.endTime || session.startTime).toDateString() === today.toDateString(),
  ) || false;
  return {
    value: completed ? 1 : 0,
    target: plan && !plan.isRestDay ? 1 : null,
    completed,
  };
}

export function normalizeSummaryLayout(saved) {
  if (!saved || typeof saved !== "object") return optionalSummaryCards.map((id) => ({ id, visible: true }));
  const order = Array.isArray(saved) ? saved : [];
  const known = order.filter((item) => item && optionalSummaryCards.includes(item.id));
  const seen = new Set();
  return [...known, ...optionalSummaryCards.map((id) => ({ id, visible: true }))]
    .filter((item) => { if (seen.has(item.id)) return false; seen.add(item.id); return true; })
    .map((item) => ({ id: item.id, visible: item.visible !== false }));
}

export function moveSummaryCard(layout, id, direction, availableIds = optionalSummaryCards) {
  const index = layout.findIndex((item) => item.id === id);
  const visibleOrder = layout.filter((item) => availableIds.includes(item.id));
  const visibleIndex = visibleOrder.findIndex((item) => item.id === id);
  const neighbor = visibleOrder[visibleIndex + direction];
  if (index < 0 || !neighbor) return layout;
  const next = layout.findIndex((item) => item.id === neighbor.id);
  const updated = [...layout];
  [updated[index], updated[next]] = [updated[next], updated[index]];
  return updated;
}
