"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// The facilitator's week page as tiles: every pinned tab, plus the open tab
// if it isn't pinned. On wide screens the tiles sit in columns; dragging a
// tile by its handle onto another tile's edge puts it to that side (left or
// right makes a new column, top or bottom stacks it). The arrangement is
// remembered on this device. Phones show the tiles one under another.
export type Panel = { name: string; label: string; pinned: boolean; pinHref: string };

// The open tab when it isn't pinned holds one place in the layout, so
// switching tabs keeps it where it was.
const OPEN = "@open";
const KEY = "portal:panels";
type Edge = "left" | "right" | "top" | "bottom";

function arrange(saved: string[][], names: string[]) {
  const cols = saved.map((c) => c.filter((n) => names.includes(n))).filter((c) => c.length);
  for (const n of names) {
    if (cols.flat().includes(n)) continue;
    // New tiles start in a column of their own, up to two, then stack.
    if (cols.length < 2) cols.push([n]);
    else cols[cols.length - 1].push(n);
  }
  return cols;
}

export default function PanelGrid({ panels, children }: { panels: Panel[]; children: Record<string, React.ReactNode> }) {
  const slot = (p: Panel) => (p.pinned ? p.name : OPEN);
  const names = panels.map(slot);
  const [saved, setSaved] = useState<string[][]>([]);
  const [dragging, setDragging] = useState("");
  const [target, setTarget] = useState<{ slot: string; edge: Edge } | null>(null);

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(v)) setSaved(v);
    } catch {}
  }, []);

  const cols = arrange(saved, names);
  const bySlot = new Map(panels.map((p) => [slot(p), p]));
  const store = (next: string[][]) => {
    setSaved(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };

  function drop(moving: string, onto: string, edge: Edge) {
    if (moving === onto) return;
    const next = cols.map((c) => c.filter((n) => n !== moving)).filter((c) => c.length);
    const ci = next.findIndex((c) => c.includes(onto));
    if (ci < 0) return;
    if (edge === "left" || edge === "right") next.splice(edge === "left" ? ci : ci + 1, 0, [moving]);
    else {
      const ri = next[ci].indexOf(onto);
      next[ci].splice(edge === "top" ? ri : ri + 1, 0, moving);
    }
    store(next);
  }

  // Which edge of a tile the pointer is nearest, as a share of its size.
  const edgeAt = (e: React.DragEvent, el: HTMLElement): Edge => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const horizontal = Math.min(x, 1 - x);
    const vertical = Math.min(y, 1 - y);
    return horizontal < vertical ? (x < 0.5 ? "left" : "right") : y < 0.5 ? "top" : "bottom";
  };

  const tile = (s: string) => {
    const p = bySlot.get(s)!;
    const here = target?.slot === s && dragging && dragging !== s ? target.edge : null;
    return (
      <section
        key={s}
        className="relative min-w-0"
        onDragOver={(e) => {
          if (!dragging || dragging === s) return;
          e.preventDefault();
          const edge = edgeAt(e, e.currentTarget);
          if (target?.slot !== s || target.edge !== edge) setTarget({ slot: s, edge });
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget((t) => (t?.slot === s ? null : t));
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragging) drop(dragging, s, edgeAt(e, e.currentTarget));
          setDragging("");
          setTarget(null);
        }}
      >
        {panels.length > 1 || p.pinned ? (
          <div className="mb-2 flex items-center gap-2 px-1">
            <span
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", s);
                e.dataTransfer.effectAllowed = "move";
                setDragging(s);
              }}
              onDragEnd={() => {
                setDragging("");
                setTarget(null);
              }}
              title="Drag to move this panel"
              aria-hidden
              className="hidden cursor-grab text-[15px] leading-none text-muted/70 select-none hover:text-accent active:cursor-grabbing xl:inline"
            >
              ⠿
            </span>
            <span className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">{p.label}</span>
            <PinLink href={p.pinHref} pinned={p.pinned} />
          </div>
        ) : (
          <div className="mb-2 flex justify-end px-1">
            <PinLink href={p.pinHref} pinned={false} />
          </div>
        )}
        {children[p.name]}
        {here && <DropBar edge={here} />}
      </section>
    );
  };

  return (
    // Columns side by side on wide screens; narrower, they stack in order.
    <div className="flex flex-col gap-6 xl:flex-row">
      {cols.map((c, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-6 xl:flex-1">
          {c.map(tile)}
        </div>
      ))}
    </div>
  );
}

// Where a dragged tile will land: a bar along that edge.
function DropBar({ edge }: { edge: Edge }) {
  const place = {
    left: "top-0 bottom-0 -left-3 w-1.5",
    right: "top-0 bottom-0 -right-3 w-1.5",
    top: "-top-3 left-0 right-0 h-1.5",
    bottom: "-bottom-3 left-0 right-0 h-1.5",
  }[edge];
  return <span aria-hidden className={`pointer-events-none absolute rounded-full bg-accent ${place}`} />;
}

export function PinLink({ href, pinned }: { href: string; pinned: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      className="ml-auto flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-accent"
      title={pinned ? "Unpin" : "Keep this open beside whatever tab you open"}
    >
      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden>
        <path
          d="M9.5 1.5l5 5-2 .5-2.5 2.5.5 3-1.5 1.5-3-3-3.5 3.5M5.5 8.5l-3-3L4 4l3 .5L9.5 2z"
          fill={pinned ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
      {pinned ? "Unpin" : "Pin"}
    </Link>
  );
}
