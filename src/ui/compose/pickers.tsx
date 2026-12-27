// The choices in the message box: what the agent may do unasked, and which model works, how hard.
import { type ReactNode, useState } from "react";
import type { AgentState, Effort, Mode, ModelEntry } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Icon, type IconName } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Seg } from "../parts/seg.tsx";
import { Sure } from "../parts/sure.tsx";
import { configure, loadModels } from "../state/settings.ts";
import type { Task } from "../state/state.ts";
import type { Word } from "../words.ts";

const MODES: [Mode, Word, Word, IconName][] = [
  ["ask", "手动批准", "改文件、运行命令前都会询问", "hand"],
  ["accept-edits", "自动编辑", "直接改文件，运行命令前询问", "pen"],
  ["plan", "计划模式", "只读文件、给出方案，不做改动", "list"],
  ["auto", "全自动", "不再询问，受保护的文件除外", "bolt"],
];
export const EFFORTS: Record<Effort, Word> = { minimal: "最少", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" };
/** With more models than this, a field to search them. */
const MANY = 8;

/** A model without the name of who made it. */
export const short = (id: string) => id.slice(id.lastIndexOf("/") + 1);

/** What the agent may do unasked. `scope` says what full auto means and for which tasks the choice counts. */
export function ModeMenu({
  now,
  scope,
  pick,
  className = "",
  icon = false,
}: {
  now: Mode;
  scope: Word;
  pick: (mode: Mode) => void;
  className?: string;
  icon?: boolean;
}): ReactNode {
  const { t } = useWords();
  // Full auto is asked about once more: nothing that lets it do everything happens with one click.
  const [sure, setSure] = useState(false);
  const [, name, , sign] = MODES.find(([m]) => m === now) ?? MODES[0]!;
  return (
    <>
      <Menu
        label={t("权限模式")}
        text={t(name)}
        className={`${className} ${now === "auto" ? "hot" : ""}`}
        {...(icon ? { icon: sign } : {})}
      >
        {(close) =>
          MODES.map(([mode, title, note, sign]) => (
            <Entry
              key={mode}
              name={t(title)}
              icon={sign}
              tip={t(note)}
              on={mode === now}
              pick={() => {
                close();
                if (mode === "auto" && now !== "auto") setSure(true);
                else pick(mode);
              }}
            />
          ))
        }
      </Menu>
      {sure && <Sure title={t("开启全自动？")} text={t(scope)} yes={t("开启")} act={() => pick("auto")} close={() => setSure(false)} />}
    </>
  );
}

export const ModePicker = ({ agent }: { agent: AgentState }): ReactNode => (
  <ModeMenu
    icon
    now={agent.mode}
    scope="它会直接运行命令，不再询问你。只对这个任务生效；改受保护的文件时仍会问。"
    pick={(mode) => void configure({ mode })}
  />
);

/** Stands in the message box while the work may be shared among agents; a click ends that. It is turned on in the menu of the plus. */
export function SwarmOn({ running }: { running: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <button
      type="button"
      className="swarm"
      aria-label={t("关闭 Swarm")}
      title={t(running ? "任务结束后才能开关 Swarm" : "关闭 Swarm")}
      disabled={running}
      onClick={() => void configure({ swarm: false })}
    >
      <Icon name="crew" size={15} />
      {t("Swarm")}
      {!running && <Icon name="x" size={12} />}
    </button>
  );
}

/** Models by service, with a field to search them when there are many. */
export function ModelList({
  models,
  now,
  pick,
}: {
  models: ModelEntry[];
  now?: ModelEntry | undefined;
  pick: (m: ModelEntry) => void;
}): ReactNode {
  const { t } = useWords();
  const [find, setFind] = useState("");
  const words = find.toLowerCase().split(/\s+/);
  const shown = models.filter((m) => words.every((w) => `${m.provider} ${m.id} ${m.name ?? ""}`.toLowerCase().includes(w)));
  return (
    <>
      {models.length > MANY && (
        <input type="text" placeholder={t("搜索模型")} aria-label={t("搜索模型")} value={find} onChange={(e) => setFind(e.target.value)} />
      )}
      <div className="list scroll">
        {[...new Set(shown.map((m) => m.provider))].map((p) => (
          <section key={p} aria-label={p}>
            <h6>{p}</h6>
            {shown
              .filter((m) => m.provider === p)
              .map((m) => (
                <Entry key={m.id} name={m.name ?? short(m.id)} on={m === now} pick={() => pick(m)} />
              ))}
          </section>
        ))}
        {!shown.length && <p className="hint">{t("没有结果")}</p>}
      </div>
    </>
  );
}

/** The models to choose from, and how hard the chosen one thinks. */
export function Models({
  agent,
  models,
  close,
  only = false,
}: {
  agent: AgentState;
  models: ModelEntry[] | null;
  close: () => void;
  /** Only the models, not how hard they think. */
  only?: boolean;
}): ReactNode {
  const { t } = useWords();
  if (!models) return <p className="hint">{t("正在读取模型列表")}</p>;
  const now = models.find((m) => m.provider === agent.provider && m.id === agent.model);
  return (
    <>
      <ModelList
        models={models}
        now={now}
        pick={(m) => {
          close();
          void configure({ model: `${m.provider}/${m.id}` });
        }}
      />
      {!only && !!now?.efforts?.length && (
        <div className="effort">
          <span>{t("思考强度")}</span>
          <Seg
            label={t("思考强度")}
            value={agent.effort ?? null}
            options={now.efforts.map((e) => [e, t(EFFORTS[e])])}
            pick={(effort) => void configure({ effort })}
          />
        </div>
      )}
    </>
  );
}

/** `next`: what was chosen while the turn runs, for the one after it. */
export function ModelPicker({
  agent: now,
  models,
  next,
}: {
  agent: AgentState;
  models: ModelEntry[] | null;
  next: Task["next"];
}): ReactNode {
  const { t } = useWords();
  const slash = next?.model?.indexOf("/") ?? -1;
  const agent: AgentState = {
    ...now,
    ...(next?.model && { provider: next.model.slice(0, slash), model: next.model.slice(slash + 1) }),
    ...(next?.effort && { effort: next.effort }),
  };
  return (
    <Menu
      label={t(next ? "下一轮生效" : "模型")}
      text={
        <>
          <span className="cut">{agent.model ? short(agent.model) : t("选择模型")}</span>
          {agent.model && agent.effort && <span className="level">{t(EFFORTS[agent.effort])}</span>}
          {next && <span className="level">{t("下一轮生效")}</span>}
        </>
      }
      className="gives"
      onOpen={() => void loadModels()}
    >
      {(close) => <Models agent={agent} models={models} close={close} />}
    </Menu>
  );
}
