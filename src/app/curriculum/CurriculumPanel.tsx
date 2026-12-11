"use client";

import { useEffect, useState } from "react";

// The public curriculum's panel (under the track tabs), with a button that
// folds the weeks sidebar away on screens wide enough to have one. The
// choice is remembered per device, like the portal's side columns. On phones
// the weeks run across the top and the button is hidden (site-look.css).
const KEY = "portal:curriculum-sidebar";

export default function CurriculumPanel({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(KEY) === "collapsed");
    } catch {}
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  };
  return (
    <div className={`cur-panel${collapsed ? " is-collapsed" : ""}`}>
      <button type="button" className="cur-fold" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? "Show weeks" : "Hide weeks"} title={collapsed ? "Show weeks" : "Hide weeks"}>
        <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden>
          <rect x="1" y="1.5" width="16" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6.5 1.5v13" stroke="currentColor" strokeWidth="1.3" />
          <path d={collapsed ? "M10.5 6l2 2-2 2" : "M12.5 6l-2 2 2 2"} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {children}
    </div>
  );
}
