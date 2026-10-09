// A small form, marking a fellow who sent that week's session feedback.
export default function FormIcon({ className = "" }: { className?: string }) {
  return (
    <span className={`text-live ${className}`} title="Sent session feedback" aria-label="Sent session feedback" role="img">
      <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden>
        <rect x="0.75" y="0.75" width="9.5" height="10.5" rx="1.6" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
        <path d="M3 4h5M3 6.2h5M3 8.4h3" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    </span>
  );
}
