// What was used: how much in the last days, on which of them, with which models, and by which tasks.

import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import type { TaskUsage, UsageReport } from "../../shared/usage.ts";
import { cached, short } from "../compose/tokens.ts";
import { useWords } from "../context.ts";
import { exactLine } from "../parts/exact.ts";
import { nameAmong } from "../parts/path.ts";
import { Seg } from "../parts/seg.tsx";
import { Soon } from "../parts/soon.tsx";
import { Sure } from "../parts/sure.tsx";
import { usageOf } from "../state/settings.ts";
import { reason, type State, set } from "../state/state.ts";
import { openElsewhere, openSaved, stillThere } from "../state/tasks.ts";
import { showMore } from "../words.ts";
import { SERVICES } from "./presets.ts";
import { Group } from "./rows.tsx";
import { byDay, byModel, ceiling, type Day, NOTHING, plus, total } from "./sums.ts";

const RANGES = [7, 30, 90];
/** Tasks listed before the others are asked for. */
const FIRST = 5;

const dayName = (day: string, lang: "zh" | "en"): string =>
  new Date(`${day}T00:00`).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { month: "short", day: "numeric" });

/** One column for each day; the one pointed at is told above by `over`. */
function Columns({ days, near, over }: { days: readonly Day[]; near: string; over: (day: string) => void }): ReactNode {
  const { t, lang } = useWords();
  const top = ceiling(Math.max(...days.map(total)));
  const [first, last] = [days[0]!, days.at(-1)!];
  return (
    <div className={near ? "columns pointed" : "columns"}>
      <div className="scale">
        <span>{short(top)}</span>
      </div>
      <div className="plot" aria-hidden="true" onPointerLeave={() => over("")}>
        {days.map((d) => (
          <i key={d.day} className={d.day === near ? "is-near" : ""} onPointerEnter={() => over(d.day)}>
            <b style={{ "--share": total(d) / top } as CSSProperties} />
          </i>
        ))}
      </div>
      <div className="ends">
        <span>{dayName(first.day, lang)}</span>
        <span>{dayName(last.day, lang)}</span>
      </div>
      <table className="unseen">
        <caption>{t("每天的用量")}</caption>
        <tbody>
          {days.filter(total).map((d) => (
            <tr key={d.day}>
              <th scope="row">{dayName(d.day, lang)}</th>
              <td>{short(total(d))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UsagePage({ state }: { state: State }): ReactNode {
  const { t, lang } = useWords();
  const [range, setRange] = useState(30);
  const [report, setReport] = useState<UsageReport | null>(null);
  const [trouble, setTrouble] = useState("");
  const [near, setNear] = useState("");
  const [all, setAll] = useState(false);
  const [asks, setAsks] = useState<TaskUsage | null>(null);
  const [gone, setGone] = useState<readonly string[]>([]);
  useEffect(() => {
    let current = true;
    usageOf(range).then(
      (r) => current && setReport(r),
      (e) => current && setTrouble(reason(e).startsWith("unknown type") ? t("这个版本的 pure 还不统计用量") : reason(e)),
    );
    return () => {
      current = false;
    };
  }, [range, t]);
  const days = useMemo(() => byDay(report?.days ?? [], range, new Date()), [report, range]);
  const models = useMemo(() => byModel(report?.days ?? []), [report]);
  if (trouble)
    return (
      <p className="trouble" role="alert">
        {trouble}
      </p>
    );
  if (!report) return <Soon />;
  const sum = days.reduce(plus, NOTHING);
  const told = days.find((d) => d.day === near) ?? sum;
  const hit = cached(told);
  const undated = report.days.filter((d) => !d.day).reduce(plus, NOTHING);
  const tasks = all ? report.tasks : report.tasks.slice(0, FIRST);
  const { projects } = state.boot!.settings;
  const folder = (task: TaskUsage) => nameAmong(task.cwd, projects);
  const adopt = (task: TaskUsage) =>
    openElsewhere(task, range).then(
      (is) => is || setGone([...gone, task.id]),
      (e) => set({ trouble: reason(e) }),
    );
  const wants = (task: TaskUsage) =>
    stillThere(task, range).then(
      (is) => (is ? setAsks(task) : setGone([...gone, task.id])),
      (e) => set({ trouble: reason(e) }),
    );
  const savedAs = (id: string) => Object.values(state.saved).flatMap((list) => list.filter((s) => s.id === id))[0];
  return (
    <>
      <section>
        <div className="card spent">
          <div className="head-line">
            <p>
              <strong>{short(total(told))}</strong> token
              <small>
                {[
                  near && dayName(near, lang),
                  !!total(told) && `${t("输入")} ${short(told.input)}`,
                  hit !== null && `${t("缓存")} ${hit}%`,
                  !!total(told) && `${t("输出")} ${short(told.output)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </p>
            <Seg
              label={t("时间范围")}
              value={range}
              options={RANGES.map((n): [number, string] => [n, lang === "zh" ? `${n} 天` : `${n} days`])}
              pick={setRange}
            />
          </div>
          <Columns days={days} near={near} over={setNear} />
        </div>
        {total(undated) > 0 && (
          <p className="hint">
            {lang === "zh"
              ? `较早的对话没有记下日期，它们的 ${short(total(undated))} token 不在这里。`
              : `Older conversations do not say when: their ${short(total(undated))} tokens are not counted here.`}
          </p>
        )}
      </section>
      {models.length > 0 && (
        <Group title={t("模型")}>
          {models.map((m) => (
            <div key={`${m.provider}/${m.model}`} className="setting shares">
              <span className="said">
                {m.model || t("未知")}
                <small>{SERVICES.find((s) => s.id === m.provider)?.name ?? m.provider}</small>
              </span>
              <span className="share" aria-hidden="true">
                <i style={{ "--share": total(m) / total(models[0]!) } as CSSProperties} />
              </span>
              <span className="spent-sum">{short(total(m))}</span>
            </div>
          ))}
        </Group>
      )}
      {tasks.length > 0 && (
        <Group title={t("用得最多的任务")}>
          {tasks.map((task) => {
            const meta = savedAs(task.id);
            const lost = gone.includes(task.id);
            return (
              <button
                type="button"
                key={task.id}
                className="setting goes"
                title={exactLine(task.cwd)}
                disabled={lost}
                onClick={() => (meta ? void openSaved(meta, meta.cwd) : void wants(task))}
              >
                <span className="said">
                  <span className="cut">{task.title || "…"}</span>
                  <small>{lost ? `${folder(task)} · ${t("文件夹已不存在")}` : folder(task)}</small>
                </span>
                <span className="spent-sum">{short(total(task))}</span>
              </button>
            );
          })}
          {report.tasks.length > FIRST && (
            <button type="button" className="more-rows" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t("收起") : showMore(report.tasks.length - FIRST, lang)}
            </button>
          )}
        </Group>
      )}
      {asks && (
        <Sure
          title={lang === "zh" ? `把“${folder(asks)}”加入项目？` : `Add “${folder(asks)}” to your projects?`}
          text={`${t("这个任务在项目以外的文件夹里，加入后才能打开。")}\n${exactLine(asks.cwd)}`}
          yes={t("加入并打开")}
          mild
          act={() => void adopt(asks)}
          close={() => setAsks(null)}
        />
      )}
    </>
  );
}
