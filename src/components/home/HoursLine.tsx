"use client";

import { useMemo } from "react";
import { dayKey, useAllOf } from "@/lib/practice-store";
import type { Attempt, BlockLog } from "@/lib/practice-types";
import { buildTimeline } from "@/lib/timeline";

// Blocks logged on the separate side-projects site arrive through sync under this subject.
const SIDE = "side-projects";

function hm(minutes: number) {
  const m = Math.round(minutes);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

// Hours across every track, counted the same way as the Timeline page.
export function HoursLine() {
  const blocks = useAllOf<BlockLog>("blocks");
  const attempts = useAllOf<Attempt>("attempts");

  const { today, total, side } = useMemo(() => {
    const byDay = buildTimeline(blocks, attempts).byDay;
    const now = dayKey(new Date());
    const sideDays = buildTimeline(blocks.filter((b) => b.subject === SIDE), []).byDay;
    return {
      today: byDay.get(now) ?? 0,
      total: Array.from(byDay.values()).reduce((sum, m) => sum + m, 0),
      side: sideDays.get(now) ?? 0,
    };
  }, [blocks, attempts]);

  if (total === 0) return null;
  return (
    <p className="text-[13.5px] text-[color:var(--sp-muted)] tabular-nums mb-6">
      Today {hm(today)}
      {side >= 1 && ` (side projects ${hm(side)})`} · All time {hm(total)}
    </p>
  );
}
