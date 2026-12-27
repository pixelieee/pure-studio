// How far the work of several agents is, in one line: above the drawing, and in the conversation once there are many.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { duration } from "../words.ts";
import { useNow } from "./now.ts";
import type { Worker } from "./swarm.ts";

export function Far({ workers }: { workers: readonly Pick<Worker, "state" | "began" | "ended">[] }): ReactNode {
  const { lang } = useWords();
  const live = workers.some((w) => w.state === "working" || w.state === "waiting");
  const now = useNow(live);
  const count = (state: Worker["state"]) => workers.filter((w) => w.state === state).length;
  const [done, waiting, failed, stopped] = [count("done"), count("waiting"), count("failed"), count("stopped")];
  const began = Math.min(...workers.map((w) => w.began || Number.POSITIVE_INFINITY));
  const took = Math.max(0, (live ? now : Math.max(...workers.map((w) => w.ended))) - began);
  return (
    <p className="far">
      <span>{lang === "zh" ? `已完成 ${done}/${workers.length}` : `${done} of ${workers.length} done`}</span>
      {waiting > 0 && (
        <span className="is-waiting">{lang === "zh" ? `${waiting} 个等待确认` : `${waiting} ${waiting === 1 ? "needs" : "need"} you`}</span>
      )}
      {failed > 0 && <span className="is-failed">{lang === "zh" ? `${failed} 个失败` : `${failed} failed`}</span>}
      {stopped > 0 && <span>{lang === "zh" ? `${stopped} 个已停止` : `${stopped} stopped`}</span>}
      <span>{(lang === "zh" ? (live ? "已用 " : "用时 ") : live ? "" : "Took ") + duration(took, lang)}</span>
    </p>
  );
}
