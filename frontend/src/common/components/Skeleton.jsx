export default function Skeleton({ label = 'Loading content' }) {
  return <div role="status" aria-label={label} className="space-y-4 py-4"><span className="sr-only">{label}</span><div className="skeleton h-8 w-1/2" /><div className="skeleton h-40 w-full" /><div className="grid grid-cols-3 gap-3"><div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" /></div></div>;
}
