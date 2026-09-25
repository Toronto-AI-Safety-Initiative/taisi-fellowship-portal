"use client";

import { useState } from "react";

// A link shown in full with a Copy button beside it, for links to share.
export default function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-3">
      <a href={url} target="_blank" rel="noopener noreferrer" className="link break-all">
        {url}
      </a>
      <button
        type="button"
        className="btn btn-secondary px-3 py-1 text-[13px]"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {}
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}
