"use client";

import { send } from "@/lib/client";

export default function SignOut() {
  return (
    <button
      type="button"
      className="px-2 py-1.5 text-[13px] font-semibold text-muted hover:text-accent"
      onClick={async () => {
        await send("POST", "/api/auth/logout");
        window.location.href = "/login";
      }}
    >
      Sign out
    </button>
  );
}
