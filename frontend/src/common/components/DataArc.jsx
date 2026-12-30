import { useEffect, useState } from 'react';

/** A visual transition to real progress; the owning graphic supplies its accessible values. */
export default function DataArc({ cx, cy, radius, length, offset, className, pathLength }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <circle className={className} cx={cx} cy={cy} r={radius} pathLength={pathLength} strokeLinecap="round"
    style={{ '--ring-length': length, '--ring-offset': offset, strokeDasharray: length, strokeDashoffset: ready ? offset : length }} />;
}
