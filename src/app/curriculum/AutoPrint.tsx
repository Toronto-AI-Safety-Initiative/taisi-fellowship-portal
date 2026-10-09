"use client";

import { useEffect } from "react";

// Opens the browser's print dialog (where "Save as PDF" is) once the page is
// drawn, and offers it again as a button in case it was closed.
export default function AutoPrint() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary px-3 py-1.5 text-[13px] print:hidden">
      Save as PDF
    </button>
  );
}
