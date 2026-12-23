import { Link, useLocation } from "react-router-dom";
import { ChartPie, Dumbbell, Utensils, Sparkles } from "lucide-react";
import { workspaceLinks, isSectionActive } from "../navigation";
const icons = {
  summary: ChartPie,
  workout: Dumbbell,
  nutrition: Utensils,
  ai: Sparkles,
};
export default function BottomNav() {
  const { pathname } = useLocation();
  const activeIndex = Math.max(0, workspaceLinks.findIndex(({ path }) => isSectionActive(pathname, path)));
  return (
    <nav className="bottom-nav" aria-label="Main navigation" style={{ "--active-tab": activeIndex }}>
      <span className="bottom-nav__selection" aria-hidden="true" />
      {workspaceLinks.map(({ label, path, icon }) => {
        const Icon = icons[icon];
        const active = isSectionActive(pathname, path);
        return (
          <Link
            key={path}
            to={path}
            className={`bottom-nav__item${active ? " is-active" : ""}`}
            aria-current={active ? (pathname === path ? "page" : "location") : undefined}
          >
            <Icon size={24} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
