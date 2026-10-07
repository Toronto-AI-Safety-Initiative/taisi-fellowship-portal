"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// A modal built on <dialog>, which brings focus trapping and Escape for free.
// With `guard` set (a form with unsaved answers), closing it first asks
// whether to go back to the form or close and start over. With `panel` set
// it opens beside the page instead of over it, so the page stays usable.
// Rendered at the end of <body>, so a parent's blur or transform (the top bar
// has one) can't trap it.
export default function Sheet({
  open,
  onClose,
  title,
  subtitle,
  guard = false,
  panel = false,
  small = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  guard?: boolean;
  panel?: boolean;
  // A short prompt, like a confirmation.
  small?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const askRef = useRef<HTMLDialogElement>(null);
  const [asking, setAsking] = useState(false);
  const requestClose = () => (guard ? setAsking(true) : onClose());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // A panel closes when you click anywhere outside it, like the modal's
  // backdrop. What's typed in its form is kept as a draft, so nothing is lost.
  useEffect(() => {
    if (!open || !panel) return;
    const outside = (e: MouseEvent) => {
      const target = e.target as Node;
      // Another dialog on top (like a confirmation) isn't "outside".
      if (ref.current && !ref.current.contains(target) && !(target instanceof Element && target.closest("dialog[open]"))) requestClose();
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  });

  useEffect(() => {
    const ask = askRef.current;
    if (!ask) return;
    if (asking && !ask.open) ask.showModal();
    if (!asking && ask.open) ask.close();
  }, [asking]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (panel) dialog.show();
      else dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, panel, mounted]);

  if (!mounted) return null;
  return createPortal(
    <dialog
      ref={ref}
      className={panel ? "sheet sheet-panel" : small ? "sheet !w-[min(400px,calc(100vw-24px))]" : "sheet"}
      onKeyDown={(e) => {
        // A panel isn't modal, so Escape doesn't close it on its own.
        if (panel && e.key === "Escape") requestClose();
      }}
      onClose={(e) => {
        // Not the confirm prompt inside closing.
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        // Escape
        if (e.target !== ref.current || !guard) return;
        e.preventDefault();
        setAsking(true);
      }}
      onClick={(e) => {
        // A click on the backdrop. A panel has none.
        if (e.target === ref.current && !panel) requestClose();
      }}
    >
      {/* The title and close button stay put while the form scrolls. */}
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-card px-6 pt-6 pb-3">
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          {subtitle && (
            <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={requestClose}
          className="-mr-2 p-2 text-muted hover:text-accent"
          aria-label="Close"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path
              d="M3 3l12 12M15 3L3 15"
              stroke="currentColor"
              strokeWidth="1.8"
            />
          </svg>
        </button>
      </div>
      <div className="px-6 pt-1 pb-6">{open && children}</div>

      <dialog
        ref={askRef}
        className="sheet !w-[min(380px,calc(100vw-24px))]"
        onCancel={(e) => {
          e.preventDefault();
          setAsking(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === askRef.current) setAsking(false);
        }}
      >
        <div className="px-6 py-5">
          <p className="text-[15px] font-semibold">Close this form?</p>
          <p className="mt-1 text-[14px] text-text-secondary">
            Your answers so far will be cleared.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary px-4 py-2 text-[14px]"
              onClick={() => {
                setAsking(false);
                onClose();
              }}
            >
              Close and start over
            </button>
            <button
              type="button"
              className="btn btn-primary px-4 py-2 text-[14px]"
              onClick={() => setAsking(false)}
              autoFocus
            >
              Return to form
            </button>
          </div>
        </div>
      </dialog>
    </dialog>,
    document.body,
  );
}
