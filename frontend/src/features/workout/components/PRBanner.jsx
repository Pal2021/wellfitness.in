import { colors } from "../../../theme";
import { Trophy } from 'lucide-react';

export default function PRBanner({ exerciseName, weight, reps }) {
  return (
    <div
      style={{
        background: colors.GREEN_DIM,
        border: 'none',
        borderRadius: 16,
        padding: "12px 15px",
        margin: "0 14px 10px",
        display: "flex",
        gap: 10,
        alignItems: "center",
        animation: "slideDown 0.4s ease",
      }}
    >
      <Trophy size={22} strokeWidth={1.75} color="var(--color-warning)" aria-hidden="true" />
      <div>
        <div style={{ fontSize: 13, fontWeight: 800, color: colors.GREEN }}>
          New personal record
        </div>
        <div style={{ fontSize: 11, color: colors.GREEN, opacity: 0.7 }}>
          {exerciseName} · {weight}kg × {reps}
        </div>
      </div>
    </div>
  );
}
