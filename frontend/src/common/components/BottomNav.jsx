import { Link, useLocation } from "react-router-dom";
import { House, Dumbbell, Utensils, Sparkles } from "lucide-react";
import { workspaceLinks, isSectionActive } from "../navigation";
const icons = {
  home: House,
  workout: Dumbbell,
  nutrition: Utensils,
  ai: Sparkles,
};
export default function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {workspaceLinks.map(({ label, path, icon }) => {
        const Icon = icons[icon];
        const active = isSectionActive(pathname, path);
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
