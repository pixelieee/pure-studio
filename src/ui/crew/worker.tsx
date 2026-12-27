// What one worker looks like wherever it is named: its state as a sign, and what it does in a few words.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Icon, Spinner } from "../parts/icons.tsx";
import { failureIn } from "../talk/failures.ts";
import { told } from "../talk/verbs.ts";
import { duration, type T } from "../words.ts";
import { gist } from "./gist.ts";
import { useNow } from "./now.ts";
import { busy, type Worker, type WorkerState } from "./swarm.ts";

/** The state of a worker as a sign. Each has a shape of its own, so none depends on its colour. */
export function Sign({ state }: { state: WorkerState }): ReactNode {
  const { t } = useWords();
  if (state === "working") return <Spinner label={t("运行中")} />;
  const label = t(state === "waiting" ? "待确认" : state === "failed" ? "失败" : state === "done" ? "完成" : "已停止");
  return (
    <span className={`sign is-${state}`} role="img" aria-label={label} title={label}>
      {state === "done" && <Icon name="ok" size={14} />}
      {state === "failed" && <Icon name="x" size={14} />}
    </span>
  );
}

/** How long it took, or has been at it. `at`: the moment looked back at; 0 is now. */
export function Took({ worker, at }: { worker: Worker; at: number }): ReactNode {
  const { lang } = useWords();
  const now = useNow(!at && busy(worker));
  return <time>{duration((worker.ended || at || now) - worker.began, lang)}</time>;
}

const fileOf = (what: string) => (/^[^\s]+[\\/][^\\/\s]+$/.test(what) ? what.split(/[\\/]/).at(-1)! : what);

/** What a worker does at this moment, or what came of it. Between two steps it is still at the last one. */
export function doing(w: Worker, t: T, lang: "zh" | "en"): string {
  const last = w.steps.findLast((s) => s.state === "running") ?? w.steps.at(-1);
  const [verb = "", what = ""] = last ? told(last, t) : [];
  const step = `${verb}${what && !(lang === "zh" && /^[\p{Script=Han}]/u.test(what)) ? " " : ""}${fileOf(what)}`;
  if (w.state === "waiting") return step ? `${t("等待你确认")}${lang === "zh" ? "：" : ": "}${step}` : t("等待你确认");
  if (w.state === "failed") return w.error ? failureIn(w.error, t) : t("出错了");
  if (w.state === "stopped") return gist(w.said) || t("已停止");
  if (w.state === "done") return gist(w.said) || t("完成");
  return gist(w.said) || step || t("思考中");
}
