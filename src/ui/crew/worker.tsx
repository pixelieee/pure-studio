// What one worker looks like wherever it is named: its state as a sign, and what it does in a few words.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Icon, Spinner } from "../parts/icons.tsx";
import { failureIn } from "../talk/after/failure-text.ts";
import { told } from "../talk/labels/tool-label.ts";
import { telling, writtenAs } from "../talk/steps/streaming-call.ts";
import { duration, type T } from "../words.ts";
import { gist } from "./gist.ts";
import { useNow } from "./now.ts";
import { busy, type Worker, type WorkerState } from "./swarm.ts";

/** The state of a worker as a sign. Each has a shape of its own, so none depends on its colour. */
export function Sign({ state }: { state: WorkerState }): ReactNode {
  const { t } = useWords();
  if (state === "queued") return null; // its card is faint, and says what it waits for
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
  if (!worker.began) return null;
  return <time>{duration((worker.ended || at || now) - worker.began, lang)}</time>;
}

/** What it takes until one that has not started does. */
function waitsFor(w: Worker, lang: "zh" | "en", all: readonly Worker[]): string {
  const left = w.after.filter((n) => all.some((x) => x.name === n && x.state !== "done"));
  if (!left.length) return lang === "zh" ? "有空位就开始" : "Starts when there is room";
  const who =
    left.length > 2 ? (lang === "zh" ? ` ${left.length} 个 agent ` : `${left.length} agents`) : left.join(lang === "zh" ? "、" : " and ");
  return lang === "zh" ? `等${left.length > 2 ? who : ` ${who} `}做完` : `Waits for ${who}`;
}

const fileOf = (what: string) => (/^[^\s]+[\\/][^\\/\s]+$/.test(what) ? what.split(/[\\/]/).at(-1)! : what);

/** What a worker does at this moment, or what came of it. Between two steps it is still at the last one. `all`: it and the others. */
export function doing(w: Worker, t: T, lang: "zh" | "en", all: readonly Worker[]): string {
  if (w.state === "queued") return waitsFor(w, lang, all);
  if (!w.began) return t("没有开始");
  const last = w.steps.findLast((s) => s.state === "running") ?? w.steps.at(-1);
  const [verb = "", what = ""] = last ? told(last, t) : [];
  const step = `${verb}${what && !(lang === "zh" && /^[\p{Script=Han}]/u.test(what)) ? " " : ""}${fileOf(what)}`;
  if (w.state === "waiting") return step ? `${t("等待你确认")}${lang === "zh" ? "：" : ": "}${step}` : t("等待你确认");
  if (w.state === "failed") return w.error ? failureIn(w.error, t) : t("出错了");
  if (w.state === "stopped") return gist(w.said) || t("已停止");
  if (w.state === "done") return gist(w.said) || t("完成");
  if (telling(w.writes)) return writtenAs(w.writes, t).map(fileOf).join(" ").trim();
  return gist(w.said) || step || t("思考中");
}
