// What was used, as the agent counts it from the saved conversations; counted again while tasks are at work.
import { useEffect, useRef, useState } from "react";
import type { UsageReport } from "../../../shared/usage.ts";
import { usageOf } from "../../state/settings.ts";
import { reason } from "../../state/state.ts";

/** Counting reads every conversation: it rests twenty times as long as it took, within these, in ms. */
const LEAST = 10_000;
const MOST = 120_000;
export const restAfter = (took: number): number => Math.min(MOST, Math.max(LEAST, 20 * took));

/** The last `days` days. `busy`: how many tasks are at work; when it changes, it is counted at once. */
export function useReport(days: number, busy: number): { report: UsageReport | null; trouble: string } {
  const [report, setReport] = useState<UsageReport | null>(null);
  const [trouble, setTrouble] = useState("");
  const had = useRef(false);
  useEffect(() => {
    let current = true;
    let timer = 0;
    const count = async () => {
      const began = performance.now();
      try {
        // Nobody looks at a window that is out of sight.
        if (!had.current || !document.hidden) {
          const now = await usageOf(days);
          if (!current) return;
          had.current = true;
          setReport(now);
          setTrouble("");
        }
      } catch (e) {
        // What is there already stays.
        if (current && !had.current) setTrouble(reason(e));
      }
      if (current && busy) timer = window.setTimeout(count, restAfter(performance.now() - began));
    };
    void count();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [days, busy]);
  return { report, trouble };
}
