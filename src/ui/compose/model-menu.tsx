// Which model works, and how hard it thinks: the few that are used at hand, each with its levels at the side, and all
// others behind one entry.
import { type ReactNode, useEffect, useState } from "react";
import type { AgentState, Effort, ModelEntry } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Spinner } from "../parts/icons.tsx";
import { Entry, Menu, More } from "../parts/menu.tsx";
import { configure, loadModels, usageOf } from "../state/settings.ts";
import { type Task, usePart } from "../state/state.ts";
import { openSettings } from "../state/view.ts";
import type { Word } from "../words.ts";
import { firstOf, keyOf, nameOf, readable } from "./model-names.ts";
import { short } from "./tokens.ts";
import { Who } from "./who.tsx";

export const EFFORTS: Record<Effort, Word> = { minimal: "最少", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" };
/** With more models than this, a field to search them. */
const MANY = 8;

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
  const shown = models.filter((m) => words.every((w) => `${m.provider} ${m.id} ${nameOf(m)}`.toLowerCase().includes(w)));
  const services = [...new Set(shown.map((m) => m.provider))];
  return (
    <>
      {models.length > MANY && (
        <input type="text" placeholder={t("搜索模型")} aria-label={t("搜索模型")} value={find} onChange={(e) => setFind(e.target.value)} />
      )}
      <div className="list scroll">
        {services.map((p) => (
          <section key={p} aria-label={p}>
            <h6>{p}</h6>
            {shown
              .filter((m) => m.provider === p)
              .map((m) => (
                <Entry key={m.id} name={nameOf(m)} tip={m.id} on={m === now} pick={() => pick(m)} />
              ))}
          </section>
        ))}
        {!shown.length && <p className="hint">{t("没有结果")}</p>}
      </div>
    </>
  );
}

/** All models, to go on with another one. */
export function Models({ agent, models, close }: { agent: AgentState; models: ModelEntry[] | null; close: () => void }): ReactNode {
  const { t } = useWords();
  if (!models) return <p className="hint">{t("正在读取模型列表")}</p>;
  return (
    <ModelList
      models={models}
      now={models.find((m) => m.provider === agent.provider && m.id === agent.model)}
      pick={(m) => {
        close();
        void configure({ model: keyOf(m) });
      }}
    />
  );
}

/** One model. A click takes it as it was used last; at its side is how hard it is to think. */
function Model({
  model,
  on,
  effort,
  pick,
}: {
  model: ModelEntry;
  on: boolean;
  effort?: Effort | undefined;
  pick: (effort?: Effort) => void;
}): ReactNode {
  const { t } = useWords();
  const name = (
    <>
      <span className="cut">{nameOf(model)}</span>
      {effort && <span className="level">{t(EFFORTS[effort])}</span>}
    </>
  );
  // One level is no choice.
  if (!model.efforts || model.efforts.length < 2) return <Entry name={name} tip={model.id} on={on} pick={() => pick()} />;
  return (
    <More label={t("思考强度")} name={name} tip={model.id} on={on} pick={() => pick(effort)}>
      <h6>{t("思考强度")}</h6>
      {model.efforts.map((e) => (
        <Entry key={e} name={t(EFFORTS[e])} on={e === effort} pick={() => pick(e)} />
      ))}
      <p className="hint">{t("强度越高，思考越久，用量越大")}</p>
    </More>
  );
}

/** What was used today, and the way to the rest. */
function Used({ close }: { close: () => void }): ReactNode {
  const { t } = useWords();
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    usageOf(1).then(
      ({ days }) => current && setToday(days.filter((d) => d.day).reduce((n, d) => n + d.input + d.output, 0)),
      () => {}, // an older pure does not count
    );
    return () => {
      current = false;
    };
  }, []);
  return (
    <Entry
      name={t("用量")}
      also={today !== null && `${t("今天")} ${short(today)}`}
      pick={() => {
        close();
        openSettings("usage");
      }}
    />
  );
}

/** `children`: what else there is, below the models. */
function Choices({
  agent,
  models,
  close,
  children,
}: {
  agent: AgentState;
  models: ModelEntry[] | null;
  close: () => void;
  children?: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const used = usePart((s) => s.boot?.settings.models) ?? [];
  if (!models)
    return (
      <>
        <p className="hint">{t("正在读取模型列表")}</p>
        {children}
      </>
    );
  const now = `${agent.provider}/${agent.model}`;
  const first = firstOf(models, now, used);
  const levelOf = (m: ModelEntry) => {
    const effort = keyOf(m) === now ? agent.effort : used.find((u) => u.model === keyOf(m))?.effort;
    return effort && m.efforts?.includes(effort) ? effort : undefined;
  };
  const pick = (m: ModelEntry, effort = levelOf(m)) => {
    close();
    void configure({ ...(keyOf(m) !== now && { model: keyOf(m) }), ...(effort && { effort }) });
  };
  return (
    <>
      <h6>{t("模型")}</h6>
      {first.map((m) => (
        <Model key={keyOf(m)} model={m} on={keyOf(m) === now} effort={levelOf(m)} pick={(effort) => pick(m, effort)} />
      ))}
      {(first.length < models.length || children) && <hr />}
      {first.length < models.length && (
        <More label={t("更多模型")} name={t("更多模型")} wide>
          <ModelList models={models} now={models.find((m) => keyOf(m) === now)} pick={(m) => pick(m)} />
        </More>
      )}
      {children}
    </>
  );
}

/**
 * For the agent of another maker: its name, and its model where it lets one be chosen. `fresh`: the task has not begun, so
 * that another agent can still do it.
 */
export function GuestPicker({
  name,
  agent,
  models,
  next,
  fresh,
  starting,
}: {
  name: string;
  /** Null while it starts, or when it can't. */
  agent: AgentState | null;
  models: ModelEntry[] | null;
  next: Task["next"];
  fresh: boolean;
  /** It has not said yet what can be chosen. */
  starting: boolean;
}): ReactNode {
  const { t } = useWords();
  const chooses = !!agent?.guest?.models;
  // "<name>/<model>": the model's own name may have a "/" too.
  const id = next?.model ? next.model.slice(name.length + 1) : agent?.model;
  const effort = next?.effort ?? agent?.effort;
  const known = models?.find((m) => m.id === id);
  const called = known ? nameOf(known) : (id === agent?.model && agent?.guest?.modelName) || (id && readable(id));
  const text = (
    <>
      <span>{name}</span>
      {starting && <Spinner label={t("正在启动")} />}
      {id && <span className="level cut">{[called, effort && t(EFFORTS[effort])].filter(Boolean).join(" ")}</span>}
      {next && <span className="level">{t("下一轮生效")}</span>}
    </>
  );
  if (!chooses && !fresh) return <span className="gives doer">{text}</span>;
  return (
    <Menu label={`${name} ${t("模型")}`} text={text} className="gives" onOpen={() => chooses && void loadModels()}>
      {(close) => {
        const who = fresh && <Who close={close} />;
        if (!agent || !chooses) return who;
        return (
          <Choices agent={{ ...agent, model: id ?? null, ...(effort && { effort }) }} models={models} close={close}>
            {who}
          </Choices>
        );
      }}
    </Menu>
  );
}

/** `next`: what was chosen while the turn runs, for the one after it. `fresh`: the task has not begun. */
export function ModelPicker({
  agent: now,
  models,
  next,
  fresh,
}: {
  agent: AgentState;
  models: ModelEntry[] | null;
  next: Task["next"];
  fresh: boolean;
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
          <span className="cut">{agent.model ? readable(agent.model) : t("选择模型")}</span>
          {agent.model && agent.effort && <span className="level">{t(EFFORTS[agent.effort])}</span>}
          {next && <span className="level">{t("下一轮生效")}</span>}
        </>
      }
      className="gives"
      onOpen={() => void loadModels()}
    >
      {(close) => (
        <Choices agent={agent} models={models} close={close}>
          {fresh && <Who close={close} />}
          <Used close={close} />
        </Choices>
      )}
    </Menu>
  );
}
