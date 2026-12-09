import { Link, useLocation } from "react-router-dom";
import { House, Dumbbell, Utensils, Sparkles, ChartNoAxesCombined } from "lucide-react";
import { getWorkspaceLinks, isSectionActive } from "../navigation";
import useFeatures from '../hooks/useFeatures';
const icons = {
  home: House,
  workout: Dumbbell,
  nutrition: Utensils,
  ai: Sparkles,
  progress: ChartNoAxesCombined,
};
export default function BottomNav() {
  const { pathname } = useLocation();
  const features = useFeatures();
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {getWorkspaceLinks(features.enabled).map(({ label, path, icon }) => {
        const Icon = icons[icon];
        const active = path === '/workout' && !features.enabled && pathname === '/progress' ? false : isSectionActive(pathname, path);
        return (
          <Link
            key={path}
            to={path}
            className={`bottom-nav__item${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={24} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
