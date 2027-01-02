// The agents: which model each of them uses, how many work at once, and those that the user wrote.

import { type ReactNode, useEffect, useState } from "react";
import type { Config, SubAgent } from "../../../shared/config.ts";
import type { Effort, ModelEntry } from "../../../shared/protocol.ts";
import { EFFORTS, ModelList } from "../../compose/model-menu.tsx";
import { nameOf, readable } from "../../compose/model-names.ts";
import { useWords } from "../../context.ts";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Seg } from "../../parts/seg.tsx";
import { Soon } from "../../parts/soon.tsx";
import { Sure } from "../../parts/sure.tsx";
import { loadModels, saveConfig, setNextModel } from "../../state/settings.ts";
import type { State } from "../../state/state.ts";
import type { Word } from "../../words.ts";
import { useOverruled } from "../config.tsx";
import { useAgent } from "../extensions/ask-agent.ts";
import { Row, Sources, Trouble } from "../extensions/parts.tsx";
import { Choice, Group } from "../rows.tsx";
import { AgentForm } from "./agent-form.tsx";
import { Others } from "./other-makers.tsx";

/** What pure brings; its own words about them are for the model. */
const BUILT_IN: Record<string, [Word, Word]> = {
  explore: ["探索", "在项目里找文件和代码，只读"],
  general: ["通用", "独立完成分给它的一件事"],
};
const COUNTS = [2, 4, 6, 8, 12, 16];

interface Wish {
  /** Null: as the main agent. */
  model: string | null;
  effort: string | null;
}

/** The model of one agent and how hard it thinks. `main`: the main agent's, for one that has none of its own. */
function ModelOf({
  name,
  models,
  own,
  main,
  pick,
}: {
  name: string;
  models: ModelEntry[];
  own: Wish;
  main?: { model: string; effort: string } | undefined;
  pick: (wish: Partial<Wish>) => void;
}): ReactNode {
  const { t } = useWords();
  const model = own.model ?? main?.model ?? "";
  const now = models.find((m) => `${m.provider}/${m.id}` === model);
  const effort = own.effort as Effort | null;
  const said = [
    own.model ? (now ? nameOf(now) : readable(own.model)) : main ? "" : t("选一个模型"),
    effort && now?.efforts ? t(EFFORTS[effort]) : "",
  ];
  return (
    <Menu label={`${name} ${t("模型")}`} text={said.filter(Boolean).join(" · ") || t("与主 agent 相同")} className="plain">
      {(close) => (
        <>
          {main && (
            <Entry
              name={t("与主 agent 相同")}
              on={!own.model && !own.effort}
              pick={() => {
                close();
                pick({ model: null, effort: null });
              }}
            />
          )}
          <ModelList
            models={models}
            now={own.model ? now : undefined}
            pick={(m) => {
              close();
              pick({ model: `${m.provider}/${m.id}` });
            }}
          />
          {!!now?.efforts?.length && (
            <div className="effort">
              <span>{t("思考强度")}</span>
              <Seg
                label={t("思考强度")}
                value={effort}
                options={now.efforts.map((e) => [e, t(EFFORTS[e])])}
                pick={(e) => pick({ effort: e })}
              />
            </div>
          )}
        </>
      )}
    </Menu>
  );
}

export function Agents({ state, config, project }: { state: State; config: Config; project: string }): ReactNode {
  const { t } = useWords();
  const overruled = useOverruled();
  // A pure whose agents have no model of their own does not know the question.
  const { data, error, busy, send } = useAgent<{ agents: SubAgent[]; problems?: string[] }>({ type: "agents" }, project);
  const [writing, setWriting] = useState<string | null>(null);
  const [going, setGoing] = useState<SubAgent | null>(null);
  useEffect(() => void loadModels(true), []);
  const { provider, model, effort, "swarm.workers": workers } = config;
  const models = state.models ?? [];
  const main = { model: provider.value && model.value ? `${provider.value}/${model.value}` : "", effort: effort.value };
  const agents = data?.agents ?? [];
  const modelOf = (a: SubAgent, name: string) => (
    <ModelOf
      name={name}
      models={models}
      own={{ model: a.model ?? null, effort: a.effort ?? null }}
      main={main}
      pick={(wish) => void send({ type: "set_agent", name: a.name, ...wish })}
    />
  );
  const form = (was: SubAgent | null) => (
    <AgentForm
      key={was?.name ?? "new"}
      was={was}
      taken={agents.map((a) => a.name)}
      error={error}
      close={() => setWriting(null)}
      save={(agent) => send({ type: "save_agent", agent, ...(was && { name: was.name, version: was.version }) })}
    />
  );
  // Whole, so that nothing in it moves when the agents come.
  if (!data && !error) return <Soon />;
  return (
    <>
      <Group title={t("自带的")}>
        <Row mark={-1} name={t("主 agent")} note={overruled(model) || t("与你对话，并把工作分配给其他 agent")}>
          <ModelOf
            name={t("主 agent")}
            models={models}
            own={{ model: main.model || null, effort: main.effort }}
            pick={(wish) => {
              const chosen = models.find((m) => `${m.provider}/${m.id}` === wish.model);
              if (chosen) void setNextModel(chosen);
              else if (wish.effort) void saveConfig({ effort: wish.effort });
            }}
          />
        </Row>
        {agents
          .filter((a) => a.source === "built-in")
          .map((a) => {
            const [name, note] = BUILT_IN[a.name] ?? [];
            return (
              <Row key={a.name} mark={agents.indexOf(a)} name={name ? t(name) : a.name} note={note ? t(note) : a.description}>
                {modelOf(a, name ? t(name) : a.name)}
              </Row>
            );
          })}
      </Group>
      {data && (
        <Sources
          project={project}
          title={t("自己的")}
          all={agents.filter((a) => a.source !== "built-in")}
          none={t("给常做的一类事配一个专门的 agent，比如审查代码、写文档。")}
          add={writing === "" ? undefined : () => setWriting("")}
          form={writing === "" && form(null)}
          row={(a) =>
            writing === a.name && a.version ? (
              form(a)
            ) : (
              <Row key={a.name} mark={agents.indexOf(a)} name={a.name} note={a.description} brief>
                {/* A project's agent runs on the model of the main agent. */}
                {a.source === "user" && modelOf(a, a.name)}
                {a.version && (
                  <Menu label={t("更多")} icon="more" bare>
                    {(close) => (
                      <>
                        <Entry
                          name={t("编辑")}
                          on={false}
                          pick={() => {
                            close();
                            setWriting(a.name);
                          }}
                        />
                        <Entry
                          name={t("移除")}
                          on={false}
                          pick={() => {
                            close();
                            setGoing(a);
                          }}
                        />
                      </>
                    )}
                  </Menu>
                )}
              </Row>
            )
          }
        />
      )}
      {data && writing === null && <Trouble>{error}</Trouble>}
      {data?.problems?.map((p) => (
        <Trouble key={p}>{p}</Trouble>
      ))}
      <Group title={t("Swarm")}>
        <Choice
          name={t("同时工作的 agent 上限")}
          note={overruled(workers)}
          fixed={!!overruled(workers)}
          value={workers.value}
          options={[...new Set([...COUNTS, workers.value])].sort((a, b) => a - b).map((n) => [n, String(n)])}
          pick={(n) => void saveConfig({ "swarm.workers": n })}
        />
      </Group>
      <Others state={state} />
      {going && (
        <Sure
          title={t("移除这个 agent？")}
          text={t("它的说明会从你的配置中删除。")}
          yes={t("移除")}
          act={() => void (busy || send({ type: "remove_agent", name: going.name, version: going.version }))}
          close={() => setGoing(null)}
        />
      )}
    </>
  );
}
