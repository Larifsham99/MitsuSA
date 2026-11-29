/** Original MitsuSA mark (not a Mitsubishi trademark). */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#0B1B33" />
      <path d="M14 46V18h6l12 16 12-16h6v28h-7V30L32 44 21 30v16z" fill="#fff" />
      <rect x="14" y="50" width="36" height="3" rx="1.5" fill="#C8102E" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-tight">
        <div className="text-[15px] font-bold tracking-tight">Mitsu<span className="text-brand-500">SA</span></div>
        <div className="text-[11px] text-white/60">Sales Assistant</div>
      </div>
    </div>
  );
}
