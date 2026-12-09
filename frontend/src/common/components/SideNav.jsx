import { Link, useLocation } from "react-router-dom";
import {
  House,
  Dumbbell,
  Utensils,
  Sparkles,
  CalendarDays,
  BookOpen,
  History,
  ChartNoAxesCombined,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { getWorkspaceLinks, trainingLinks, isSectionActive } from "../navigation";
import useFeatures from '../hooks/useFeatures';
const icons = {
  home: House,
  workout: Dumbbell,
  nutrition: Utensils,
  ai: Sparkles,
  plan: CalendarDays,
  library: BookOpen,
  history: History,
  progress: ChartNoAxesCombined,
};
export default function SideNav({ isCollapsed, onToggle }) {
  const { pathname } = useLocation();
  const features = useFeatures();
  const rows = (links) =>
    links.map(({ label, path, icon }) => {
      const Icon = icons[icon];
      const active =
        path === "/workout"
          ? pathname === path || pathname === "/workout/log"
          : isSectionActive(pathname, path);
      return (
        <Link
          key={path}
          to={path}
          title={label}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={`side-nav__row${active ? " is-active" : ""}`}
        >
          <Icon size={20} aria-hidden="true" />
          <span className="side-nav__label">{label}</span>
        </Link>
      );
    });
  return (
    <aside className={`side-nav${isCollapsed ? " is-collapsed" : ""}`}>
      <Link
        to="/dashboard"
        className="side-nav__brand"
        aria-label="WellFitness home"
      >
        <Dumbbell size={26} />
        <span className="side-nav__label">
          WellFitness<span className="text-brand">.</span>
        </span>
      </Link>
      <nav aria-label="Workspace">
        <p className="side-nav__group">Workspace</p>
        {rows(getWorkspaceLinks(features.enabled))}
        <p className="side-nav__group">Training tools</p>
        {rows(trainingLinks.filter(link => features.enabled || link.path !== '/progress'))}
      </nav>
      <button
        className="side-nav__toggle"
        onClick={onToggle}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!isCollapsed}
      >
        {isCollapsed ? (
          <PanelLeftOpen size={20} />
        ) : (
          <PanelLeftClose size={20} />
        )}
        <span className="side-nav__label">Collapse sidebar</span>
      </button>
    </aside>
  );
}
