export default function BrandLogo({ className = '', compact = false }) {
  return <b className={`inline-flex items-center gap-2 whitespace-nowrap font-semibold tracking-tight text-ink ${className}`}><img src="/assets/brand/wellfitness-mark.svg" alt="" width="26" height="26" className="h-[26px] w-[26px] shrink-0" />{!compact && <>WellFitness<i aria-hidden="true" className="-ml-2 not-italic text-brand">.</i></>}</b>;
}
