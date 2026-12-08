export function trainingState({
  active,
  plan,
  completedToday = false,
  hasSplit = false,
}) {
  if (active)
    return {
      label: "Resume workout",
      title: active.splitDayLabel || "Workout in progress",
      path: "/workout/log",
    };
  if (completedToday)
    return {
      label: "View workout summary",
      title: "Workout completed",
      path: "/workout/history",
    };
  if (plan?.isRestDay)
    return {
      label: "View training plan",
      title: "Recovery day",
      path: "/splits",
    };
  if (plan)
    return {
      label: "Start workout",
      title: plan.label || "Today’s workout",
      path: `/workout/log?splitDayId=${encodeURIComponent(plan.dayId || plan.id)}`,
    };
  if (hasSplit)
    return {
      label: "View training plan",
      title: "No workout scheduled today",
      path: "/splits",
    };
  return {
    label: "Set up training plan",
    title: "Let’s get you started",
    path: "/splits",
  };
}
