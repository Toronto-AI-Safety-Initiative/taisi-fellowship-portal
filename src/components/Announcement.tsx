"use client";

import { useEffect, useState } from "react";

// The announcement banner, floating at the bottom left of every portal page
// in amber. Closing it hides that announcement on this device; a new one
// shows again.
export default function Announcement({ text, url }: { text: string; url: string }) {
  const [hidden, setHidden] = useState(true);
  const key = "portal:announcement-closed";
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === text);
    } catch {
      setHidden(false);
    }
  }, [text]);
  if (!text || hidden) return null;
  const close = () => {
    setHidden(true);
    try {
      localStorage.setItem(key, text);
    } catch {}
  };
  return (
    <div
      role="status"
      className="fixed bottom-5 left-5 z-40 flex w-[min(420px,calc(100vw-40px))] items-start gap-3 rounded-2xl bg-amber px-4 py-3 text-plum-deep shadow-[0_14px_36px_rgba(120,60,0,0.28)] max-sm:inset-x-3 max-sm:bottom-3 max-sm:w-auto print:hidden"
    >
      <span aria-hidden className="mt-0.5 text-[18px] leading-none">📣</span>
      <div className="min-w-0 flex-1 text-[14px] leading-snug">
        {/* The first line is the headline; any further lines are the details. */}
        <p className="font-semibold">{text.split("\n")[0]}</p>
        {text.includes("\n") && <p className="mt-1 whitespace-pre-wrap">{text.slice(text.indexOf("\n") + 1)}</p>}
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block rounded-lg bg-plum-deep px-3 py-1.5 text-[13px] font-semibold text-amber hover:opacity-90">
            Register on Luma →
          </a>
        )}
      </div>
      <button type="button" onClick={close} aria-label="Close" className="-mt-1 -mr-1 rounded-md px-1.5 text-[18px] leading-none text-plum-deep/70 hover:text-plum-deep">
        ×
      </button>
    </div>
  );
}
