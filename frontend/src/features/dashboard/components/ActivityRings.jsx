import { progressFor } from "../utils/dashboardMetrics";
import DataArc from '../../../common/components/DataArc';

const geometry = [
  { radius: 60, color: "var(--color-energy)" },
  { radius: 43, color: "var(--color-training)" },
  { radius: 26, color: "var(--color-protein)" },
];

export default function ActivityRings({ goals }) {
  const descriptions = goals.map((goal) => {
    const progress = progressFor(goal.value, goal.target);
    if (progress.value === null) return `${goal.label}: data unavailable`;
    if (progress.target === null) return `${goal.label}: ${progress.value} ${goal.unit}, goal unavailable`;
    return `${goal.label}: ${progress.value} of ${progress.target} ${goal.unit}${progress.overTarget ? ", over target" : ""}`;
  });
  return (
    <svg className="summary-rings" viewBox="0 0 150 150" role="img" aria-label={descriptions.join("; ")}>
      {goals.map((goal, index) => {
        const { radius, color } = geometry[index];
        const length = 2 * Math.PI * radius;
        const offset = length * (1 - progressFor(goal.value, goal.target).ratio);
        return (
          <g key={goal.label} transform="rotate(-90 75 75)" fill="none" stroke={color} strokeWidth="14">
            <circle cx="75" cy="75" r={radius} opacity="0.18" />
            {offset < length && <DataArc cx={75} cy={75} radius={radius} length={length} offset={offset} className="summary-rings__progress" />}
          </g>
        );
      })}
    </svg>
  );
}
