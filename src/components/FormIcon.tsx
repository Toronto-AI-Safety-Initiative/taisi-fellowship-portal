// A small form, marking a fellow who sent that week's session feedback:
// green when it carries their name (and can be opened), blue when it was
// sent anonymously.
export default function FormIcon({ className = "", anonymous = false, label }: { className?: string; anonymous?: boolean; label?: string }) {
  const text = label ?? (anonymous ? "Anonymous" : "Sent session feedback");
  return (
    <span className={`${anonymous ? "text-[#2f6fd6]" : "text-live"} ${className}`} title={text} aria-label={text} role="img">
      <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden>
        <rect x="0.75" y="0.75" width="9.5" height="10.5" rx="1.6" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
        <path d="M3 4h5M3 6.2h5M3 8.4h3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    </span>
  );
}
