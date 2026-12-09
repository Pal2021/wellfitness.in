import { useState } from "react";

// Keep typed decimals/empty values intact; formatting is only applied outside editing.
export default function DraftNumber({ value, onChange, ...props }) {
  const [draft, setDraft] = useState(null);
  return (
    <input
      {...props}
      type="number"
      inputMode="decimal"
      value={draft ?? value}
      onFocus={() => setDraft(String(value ?? ""))}
      onBlur={() => setDraft(null)}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}
