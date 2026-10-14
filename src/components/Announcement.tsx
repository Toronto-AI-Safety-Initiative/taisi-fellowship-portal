"use client";

import { useEffect, useState } from "react";

// The announcement banner, floating at the bottom left of every portal page
// in purple with amber. Closing it hides that announcement on this device; a new one
// shows again.
export default function Announcement({ text, url }: { text: string; url: string }) {
  const [hidden, setHidden] = useState(true);
  // Each closed announcement is remembered by its text.
  const key = `portal:announcement-closed:${text.slice(0, 80)}`;
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === text || localStorage.getItem("portal:announcement-closed") === text);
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
      className="flex items-start gap-3 rounded-2xl border-2 border-amber bg-accent px-4 py-3 text-white shadow-[0_14px_36px_rgba(40,10,70,0.35)]"
    >
      <span aria-hidden className="mt-0.5 text-[18px] leading-none">📣</span>
      <div className="min-w-0 flex-1 text-[14px] leading-snug">
        {/* The first line is the headline; any further lines are the details. */}
        <p className="font-semibold text-amber">
          <Bold text={text.split("\n")[0]} />
        </p>
        {text.includes("\n") && (
          <p className="mt-1 whitespace-pre-wrap text-white/90">
            <Bold text={text.slice(text.indexOf("\n") + 1)} />
          </p>
        )}
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2.5 inline-block rounded-lg bg-amber px-3 py-1.5 text-[13px] font-semibold text-plum-deep hover:opacity-90">
            Register on Luma →
          </a>
        )}
      </div>
      <button type="button" onClick={close} aria-label="Close" className="-mt-1 -mr-1 rounded-md px-1.5 text-[18px] leading-none text-white/70 hover:text-white">
        ×
      </button>
    </div>
  );
}

// **Like this** in the text is bold.
function Bold({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={i} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}
