// The choices in the message box: what the agent may do unasked, and which model works, how hard.
import { type ReactNode, useState } from "react";
import type { AgentState, Effort, Mode, ModelEntry } from "../shared/protocol.ts";
import { useWords } from "./context.ts";
import { Icon, type IconName } from "./icons.tsx";
import { Entry, Menu } from "./menu.tsx";
import { configure, loadModels } from "./store.ts";
import type { Word } from "./words.ts";

const MODES: [Mode, Word, Word, IconName][] = [
  ["ask", "每次都问我", "改文件和运行命令前先问", "hand"],
  ["accept-edits", "自动改文件", "改文件不问，运行命令前先问", "pen"],
  ["plan", "只做计划", "只读，不动任何东西", "list"],
  ["auto", "全自动", "都不问，受保护的文件除外", "bolt"],
];
const EFFORTS: Record<Effort, Word> = { minimal: "最少", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" };
/** With more models than this, a field to search them. */
const MANY = 8;

const short = (id: string) => id.slice(id.lastIndexOf("/") + 1);

export function ModePicker({ agent }: { agent: AgentState }): ReactNode {
  const { t } = useWords();
  const now = MODES.find(([m]) => m === agent.mode) ?? MODES[0]!;
  return (
    <Menu label={t("它能自己做什么")} text={t(now[1])} icon={now[3]} className={agent.mode === "auto" ? "hot" : ""}>
      {(close) =>
        MODES.map(([mode, name, note]) => (
          <Entry
            key={mode}
            name={t(name)}
            note={t(note)}
            on={mode === agent.mode}
            pick={() => {
              close();
              void configure({ mode });
            }}
          />
        ))
      }
    </Menu>
  );
}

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
export function Models({ agent, models, close }: { agent: AgentState; models: ModelEntry[] | null; close: () => void }): ReactNode {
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
      {!!now?.efforts?.length && (
        <div className="effort">
          <span>{t("思考强度")}</span>
          <div className="seg" role="radiogroup" aria-label={t("思考强度")}>
            {now.efforts.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={e === agent.effort} onClick={() => void configure({ effort: e })}>
                {t(EFFORTS[e])}
              </button>
            ))}
          </div>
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
          {short(agent.model ?? "")}
          {agent.effort && <span className="level">{t(EFFORTS[agent.effort])}</span>}
        </>
      }
      disabled={running}
      onOpen={() => void loadModels()}
    >
      {(close) => <Models agent={agent} models={models} close={close} />}
    </Menu>
  );
}
