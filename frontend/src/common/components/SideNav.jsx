import { Link, useLocation } from "react-router-dom";
import {
  CalendarDays,
  BookOpen,
  History,
  ChartNoAxesCombined,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { workspaceLinks, trainingLinks, isSectionActive } from "../navigation";
import useFeatures from '../hooks/useFeatures';
import BrandLogo from './BrandLogo';
import NavSymbol from './NavSymbol';
const icons = {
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
      const active = isSectionActive(pathname, path);
      return (
        <Link
          key={path}
          to={path}
          title={label}
          aria-label={label}
          aria-current={active ? (pathname === path ? "page" : "location") : undefined}
          className={`side-nav__row${active ? " is-active" : ""}`}
        >
          {Icon ? <Icon size={22} strokeWidth={1.75} aria-hidden="true" /> : <NavSymbol name={icon} size={22} />}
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
        <BrandLogo compact={isCollapsed} />
      </Link>
      <nav aria-label="Workspace">
        <p className="side-nav__group">Workspace</p>
        {rows(workspaceLinks)}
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
