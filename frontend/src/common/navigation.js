export const workspaceLinks = [
  { label: "Summary", path: "/dashboard", icon: "summary" },
  { label: "Workout", path: "/workout", icon: "workout" },
  { label: "Nutrition", path: "/diet", icon: "nutrition" },
  { label: "AI Coach", path: "/ai-coach", icon: "ai" },
];
export const trainingLinks = [
  { label: "Training plan", path: "/splits", icon: "plan" },
  { label: "Exercise library", path: "/exercises", icon: "library" },
  { label: "Workout history", path: "/workout/history", icon: "history" },
  { label: "Progress", path: "/progress", icon: "progress" },
];
export function isSectionActive(pathname, path) {
  if (path === "/dashboard" && pathname === "/weight") return true;
  if (path === "/workout")
    return ["/workout", "/exercises", "/splits", "/progress"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  return pathname === path || pathname.startsWith(`${path}/`);
}
export function getPrimarySection(pathname) {
  return workspaceLinks.find(({ path }) => isSectionActive(pathname, path))?.path;
}
export function getWorkspaceLinks(aiEnabled = true) {
  return aiEnabled ? workspaceLinks : [...workspaceLinks.slice(0, 3), { label: 'Progress', path: '/progress', icon: 'progress' }];
}
