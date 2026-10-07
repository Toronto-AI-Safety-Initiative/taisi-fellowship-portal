"use client";

import { useEffect, useState } from "react";

export type Metric = { key: string; value: string; label: string };

const KEY = "portal:admin-stats";
const DEFAULT = ["confirmed", "fellowAccounts", "facilitatorAccounts", "left"];

// The big numbers at the top of the admin People tab. "Edit numbers" lets
// an admin add, remove and reorder them (drag, or the arrows on a phone);
// the choice is remembered on this device.
export default function StatTiles({ metrics }: { metrics: Metric[] }) {
  const [order, setOrder] = useState<string[]>(DEFAULT);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (Array.isArray(saved)) setOrder(saved.filter((k) => typeof k === "string"));
    } catch {}
  }, []);
  const store = (next: string[]) => {
    setOrder(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };
  const byKey = new Map(metrics.map((m) => [m.key, m]));
  const shown = order.filter((k) => byKey.has(k));
  const hidden = metrics.filter((m) => !shown.includes(m.key));
  const move = (key: string, to: number) => {
    const rest = shown.filter((k) => k !== key);
    store([...rest.slice(0, to), key, ...rest.slice(to)]);
  };

  return (
    <div>
      <div className="flex flex-wrap items-stretch gap-2.5">
        {shown.map((k, i) => {
          const m = byKey.get(k)!;
          return (
            <div
              key={k}
              draggable={editing}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", k);
                setDragging(k);
              }}
              onDragEnd={() => setDragging("")}
              onDragOver={(e) => editing && dragging && dragging !== k && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging && dragging !== k) move(dragging, i);
                setDragging("");
              }}
              className={`card relative min-w-[170px] flex-1 px-4 py-2.5 ${editing ? "cursor-grab ring-1 ring-line active:cursor-grabbing" : ""} ${dragging === k ? "opacity-50" : ""}`}
            >
              <p className="text-[20px] leading-tight font-semibold tabular-nums">{m.value}</p>
              <p className="text-[12.5px] leading-snug text-text-secondary">{m.label}</p>
              {editing && (
                <div className="mt-2 flex items-center gap-3 text-[12.5px] font-semibold">
                  <button type="button" className="text-muted hover:text-accent disabled:opacity-30" disabled={i === 0} onClick={() => move(k, i - 1)} aria-label={`Move ${m.label} earlier`}>
                    ←
                  </button>
                  <button
                    type="button"
                    className="text-muted hover:text-accent disabled:opacity-30"
                    disabled={i === shown.length - 1}
                    onClick={() => move(k, i + 1)}
                    aria-label={`Move ${m.label} later`}
                  >
                    →
                  </button>
                  <button type="button" className="ml-auto text-muted hover:text-danger" onClick={() => store(shown.filter((x) => x !== k))}>
                    Remove
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {editing && (
        <div className="mt-3">
          <p className="mb-1.5 text-[13px] font-semibold">Add a number</p>
          <div className="flex flex-wrap gap-1.5">
            {hidden.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => store([...shown, m.key])}
                className="border border-line px-2.5 py-1 text-[12.5px] font-semibold text-text-secondary hover:border-accent hover:text-accent"
              >
                + {m.label}
              </button>
            ))}
            {hidden.length === 0 && <span className="text-[13px] text-muted">All of them are showing.</span>}
          </div>
        </div>
      )}
      <div className="mt-1.5 flex justify-end gap-4">
        {editing && (
          <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => store(DEFAULT)}>
            Reset
          </button>
        )}
        <button type="button" className="text-[12.5px] font-semibold text-muted hover:text-accent" onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit numbers"}
        </button>
      </div>
    </div>
  );
}
