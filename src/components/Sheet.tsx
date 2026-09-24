"use client";

import { useEffect, useRef } from "react";

// A modal built on <dialog>, which brings focus trapping and Escape for free.
export default function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-1">
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>}
        </div>
        <button type="button" onClick={onClose} className="-mr-2 p-2 text-muted hover:text-accent" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path d="M3 3l12 12M15 3L3 15" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
      </div>
      <div className="px-6 pt-3 pb-6">{open && children}</div>
    </dialog>
  );
}
