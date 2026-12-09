import { Activity, Award, Bell, BookOpen, CalendarDays, Camera, ChartNoAxesCombined, CircleHelp, ClipboardList, Dumbbell, Flame, Heart, Link, MessageCircle, ShieldCheck, Snowflake, Sparkles, Target, Timer, Trophy, Users, Utensils, UserRound, Waves } from 'lucide-react';

const icons = [
  [/\bAI\b|coach|smart suggestions/i, Sparkles], [/food|meal|diet|nutrition/i, Utensils],
  [/streak freeze/i, Snowflake], [/streak|calorie|consistency/i, Flame],
  [/record|\bPR\b|leaderboard|rewards|achievement|challenge/i, Trophy],
  [/badge|XP|free/i, Award], [/timer|rest/i, Timer], [/water/i, Waves],
  [/photo|scan|post types/i, Camera], [/moderation|privacy|security/i, ShieldCheck],
  [/comment|chat/i, MessageCircle], [/follow|community|friend|social/i, Users],
  [/notify|reminder/i, Bell], [/profile/i, UserRound], [/history|library/i, BookOpen],
  [/analytics|progress|level/i, ChartNoAxesCombined], [/split|schedule/i, CalendarDays],
  [/template|notes|plan/i, ClipboardList], [/superset/i, Link], [/goal|target/i, Target],
  [/reaction|health|recovery/i, Heart], [/RPE|activity/i, Activity],
  [/workout|strength|session|bench|lift|training|exercise/i, Dumbbell],
];

export default function FeatureIcon({ name = '', size = 22, className = '' }) {
  const Icon = icons.find(([pattern]) => pattern.test(name))?.[1] || CircleHelp;
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" className={`inline-block shrink-0 align-middle ${className || (/\bAI\b|coach/i.test(name) ? 'text-coach' : 'text-brand')}`} />;
}
