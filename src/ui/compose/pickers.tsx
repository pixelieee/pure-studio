// The choices in the message box: what the agent may do unasked, and which model works, how hard.
import { type ReactNode, useState } from "react";
import type { AgentState, Effort, Mode, ModelEntry } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Icon, type IconName } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Seg } from "../parts/seg.tsx";
import { configure, loadModels } from "../state/settings.ts";
import type { Word } from "../words.ts";

const MODES: [Mode, Word, Word, IconName][] = [
  ["ask", "每次都问我", "改文件和运行命令前先问", "hand"],
  ["accept-edits", "自动改文件", "改文件不问，运行命令前先问", "pen"],
  ["plan", "只做计划", "只读，不动任何东西", "list"],
  ["auto", "全自动", "都不问，受保护的文件除外", "bolt"],
];
export const EFFORTS: Record<Effort, Word> = { minimal: "最少", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" };
/** With more models than this, a field to search them. */
const MANY = 8;

/** A model without the name of who made it. */
export const short = (id: string) => id.slice(id.lastIndexOf("/") + 1);

/** The modes. Full auto is asked about once more: nothing that lets it do everything happens with one click. */
function Modes({ now, scope, pick }: { now: Mode; scope: Word; pick: (mode: Mode) => void }): ReactNode {
  const { t } = useWords();
  const [sure, setSure] = useState(false);
  if (sure)
    return (
      <div className="auto-ask">
        <b>{t("开启全自动？")}</b>
        <p>{t("它会直接运行命令，不再问你。改受保护的文件时仍会问。")}</p>
        <p>{t(scope)}</p>
        <div className="buttons">
          <button type="button" className="plain" onClick={() => setSure(false)}>
            {t("取消")}
          </button>
          <button type="button" className="main" onClick={() => pick("auto")}>
            {t("开启")}
          </button>
        </div>
      </div>
    );
  return MODES.map(([mode, name, note]) => (
    <Entry
      key={mode}
      name={t(name)}
      note={t(note)}
      on={mode === now}
      pick={() => (mode === "auto" && now !== "auto" ? setSure(true) : pick(mode))}
    />
  ));
}

/** What the agent may do unasked. `scope`: for which tasks the choice counts. */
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
  const [, name, , sign] = MODES.find(([m]) => m === now) ?? MODES[0]!;
  return (
    <Menu
      label={t("它能自己做什么")}
      text={t(name)}
      className={`${className} ${now === "auto" ? "hot" : ""}`}
      {...(icon ? { icon: sign } : {})}
    >
      {(close) => (
        <Modes
          now={now}
          scope={scope}
          pick={(mode) => {
            close();
            pick(mode);
          }}
        />
      )}
    </Menu>
  );
}

export const ModePicker = ({ agent }: { agent: AgentState }): ReactNode => (
  <ModeMenu icon now={agent.mode} scope="只对这个任务生效。" pick={(mode) => void configure({ mode })} />
);

/** Whether it may give work to other agents. Nothing for a pure without the switch. */
export function SwarmSwitch({ agent, running }: { agent: AgentState; running: boolean }): ReactNode {
  const { t } = useWords();
  if (agent.swarm === undefined) return null;
  const { swarm } = agent;
  return (
    <button
      type="button"
      className="round swarm"
      aria-label={t("协作")}
      aria-pressed={swarm}
      title={t(running ? "任务结束后才能开关协作" : swarm ? "协作已打开：它会把活分给几个 agent" : "协作：让它把活分给几个 agent")}
      disabled={running}
      onClick={() => void configure({ swarm: !swarm })}
    >
      <Icon name="crew" />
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
        <input type="text" placeholder={t("找模型")} aria-label={t("找模型")} value={find} onChange={(e) => setFind(e.target.value)} />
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
        {!shown.length && <p className="hint">{t("没有找到")}</p>}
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

export function ModelPicker({ agent, models, running }: { agent: AgentState; models: ModelEntry[] | null; running: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <Menu
      label={t(running ? "任务结束后才能换模型" : "模型")}
      text={
        <>
          <span className="cut">{short(agent.model ?? "")}</span>
          {agent.effort && <span className="level">{t(EFFORTS[agent.effort])}</span>}
        </>
      }
      className="gives"
      disabled={running}
      onOpen={() => void loadModels()}
    >
      {(close) => <Models agent={agent} models={models} close={close} />}
    </Menu>
  );
}
