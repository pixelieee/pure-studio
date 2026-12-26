// The pages about what the agent reads and starts besides its own: instruction files, skills, MCP servers and hooks.
import { type ReactNode, useEffect, useState } from "react";
import type { Hook, Instructions, Server, Skill } from "../../shared/config.ts";
import { useWords } from "../context.ts";
import { IconButton } from "../icons.tsx";
import { Motion } from "../motion.tsx";
import type { Word } from "../words.ts";
import { useAgent } from "./agent.ts";
import { Group } from "./rows.tsx";

const folderName = (path: string) => path.split(/[\\/]/).findLast(Boolean) ?? path;

/** What is the user's own, then what comes with the project. */
function Sources<T extends { source: string }>({
  project,
  all,
  row,
}: {
  project: string;
  all: readonly T[];
  row: (one: T) => ReactNode;
}): ReactNode {
  const { t } = useWords();
  const own = all.filter((x) => x.source !== "project");
  const theirs = all.filter((x) => x.source === "project");
  return (
    <>
      {own.length > 0 && <Group title={t("你自己的")}>{own.map(row)}</Group>}
      {theirs.length > 0 && <Group title={folderName(project)}>{theirs.map(row)}</Group>}
    </>
  );
}

function Row({
  name,
  note,
  mono = false,
  bad = false,
  children,
}: {
  name: string;
  note?: string;
  mono?: boolean;
  bad?: boolean;
  children?: ReactNode;
}): ReactNode {
  return (
    <div className="setting">
      <span className="said">
        <span className={mono ? "mono cut" : "cut"} title={name}>
          {name}
        </span>
        {note && (
          <small className={bad ? "bad" : ""} title={note}>
            {note}
          </small>
        )}
      </span>
      {children && <span className="right">{children}</span>}
    </div>
  );
}

/** Show a file of the project, or of the user's own folder, where it is. */
function Reveal({ project, source, path }: { project: string; source: string; path: string }): ReactNode {
  const { t } = useWords();
  const show = () => (source === "project" ? window.studio.reveal(project, path) : window.studio.revealOwn(path));
  return <IconButton name="folder" label={t("在文件夹中显示")} onClick={() => void show().catch(() => {})} />;
}

const Trouble = ({ children }: { children: ReactNode }): ReactNode =>
  children ? (
    <p className="trouble" role="alert">
      {children}
    </p>
  ) : null;

const Nothing = ({ children }: { children: ReactNode }): ReactNode => <p className="none">{children}</p>;

/** Why a file is not read; the others are not worth a word. */
const SKIPPED: Record<string, Word> = {
  shadowed: "旁边有 AGENTS.md，读那一份",
  budget: "前面的已经够长，没有读",
  "too-large": "太大，没有读",
  "outside-root": "在项目外面，没有读",
  unreadable: "读不出来",
};

export function InstructionFiles({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error } = useAgent<Instructions>({ type: "instructions" }, project);
  if (!data) return <Trouble>{error}</Trouble>;
  const short = (path: string) => (path.startsWith(project) ? path.slice(project.length + 1) : path);
  const all = [
    ...data.files.map((f) => ({ ...f, note: f.truncated ? t("太长，只读前面一部分") : "" })),
    ...data.skipped
      .filter((f) => SKIPPED[f.reason])
      .map((f) => ({ path: f.path, source: f.path.startsWith(project) ? "project" : "user", note: t(SKIPPED[f.reason]!) })),
  ];
  if (!all.length) return <Nothing>{t("还没有。项目里的 AGENTS.md，每次对话开始时它都会先读。")}</Nothing>;
  return (
    <Sources
      project={project}
      all={all}
      row={(f) => (
        <Row key={f.path} mono name={short(f.path)} note={f.note}>
          <Reveal project={project} source={f.source} path={f.path} />
        </Row>
      )}
    />
  );
}

export function Skills({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error } = useAgent<{ skills: Skill[]; problems?: string[] }>({ type: "skills", reload: true }, project);
  if (!data) return <Trouble>{error}</Trouble>;
  return (
    <>
      {data.skills.length ? (
        <Sources
          project={project}
          all={data.skills}
          row={(s) => (
            <Row key={s.path} name={s.name} note={s.description}>
              <Reveal project={project} source={s.source} path={s.path} />
            </Row>
          )}
        />
      ) : (
        <Nothing>{t("还没有。放进 ~/.pure/skills 的技能，每个项目都能用。")}</Nothing>
      )}
      {data.problems?.map((p) => (
        <Trouble key={p}>{p}</Trouble>
      ))}
    </>
  );
}

/**
 * Something that a project brings and that would run on this computer: every detail is shown before the button that
 * lets it. `id` stands for exactly what is shown; the agent refuses it when that has changed since.
 */
function Pending({
  name,
  note,
  details,
  busy,
  approve,
}: {
  name: string;
  note: string;
  details: [string, string][];
  busy: boolean;
  approve: () => void;
}): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  return (
    <div className="pending-row">
      <Row mono name={name} note={note}>
        {!open && (
          <>
            <span className="hint hot">{t("等你批准")}</span>
            <button type="button" className="plain" onClick={() => setOpen(true)}>
              {t("查看")}
            </button>
          </>
        )}
      </Row>
      <Motion on={open} kind="grow">
        <dl className="details">
          {details.map(([what, value]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd className="mono">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="buttons">
          <button type="button" className="plain" onClick={() => setOpen(false)}>
            {t("取消")}
          </button>
          <button type="button" className="main" disabled={busy} onClick={approve}>
            {t("批准")}
          </button>
        </div>
      </Motion>
    </div>
  );
}

const inWords = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map(inWords).join(" ") : JSON.stringify(v));

/** What a server's declaration calls its parts. Anything else is shown under its own name: nothing is left out. */
const PARTS: Record<string, Word> = {
  command: "命令",
  args: "参数",
  url: "地址",
  env: "环境变量",
  headers: "请求头",
  autoApprove: "不问你就能用",
};
/** Names with their values, a line each; pure sends null for a value that looks like a secret. */
const pairs = (v: Record<string, unknown>, hidden: string): string =>
  Object.entries(v)
    .map(([name, value]) => `${name}=${value === null ? hidden : inWords(value)}`)
    .join("\n");

const STATES: Record<Server["state"], Word> = {
  ready: "已连接",
  connecting: "正在连接",
  failed: "连不上",
  disconnected: "断开了",
  pending: "等你批准",
  off: "没有启动",
};
/** How often to look again while a server connects, in ms. */
const LOOK = 1500;

export function Servers({ project }: { project: string }): ReactNode {
  const { t, lang } = useWords();
  const { data, error, busy, send } = useAgent<{ servers: Server[] }>({ type: "mcp" }, project);
  const connecting = !busy && !!data?.servers.some((s) => s.state === "connecting");
  useEffect(() => {
    if (!connecting) return;
    const timer = setTimeout(() => void send({ type: "mcp" }), LOOK);
    return () => clearTimeout(timer);
  }, [connecting, send]);
  if (!data) return <Trouble>{error}</Trouble>;
  const declared = (s: Server): [string, string][] =>
    Object.entries(s.declaration ?? {}).map(([part, v]) => {
      const name = PARTS[part] ? t(PARTS[part]) : part;
      if (part === "autoApprove" && v === "all") return [name, t("全部工具")];
      return [name, typeof v === "object" && v && !Array.isArray(v) ? pairs(v as Record<string, unknown>, t("（不显示）")) : inWords(v)];
    });
  const tools = (n: number) => (lang === "zh" ? `${n} 个工具` : `${n} tool${n === 1 ? "" : "s"}`);
  return (
    <>
      <Trouble>{error}</Trouble>
      {!data.servers.length && <Nothing>{t("还没有。写进 ~/.pure/mcp.json 的服务器，每个项目都能用。")}</Nothing>}
      <Sources
        project={project}
        all={data.servers}
        row={(s) =>
          s.state === "pending" && s.id ? (
            <Pending
              key={s.name}
              name={s.name}
              note={t("批准后才会启动")}
              details={declared(s)}
              busy={busy}
              approve={() => void send({ type: "approve_mcp", ids: [s.id] })}
            />
          ) : (
            <Row
              key={s.name}
              mono
              name={s.name}
              note={s.error ?? (s.tools.length ? tools(s.tools.length) : "")}
              bad={!!s.error && s.state === "failed"}
            >
              <span className={`hint ${s.state === "failed" ? "bad" : ""}`}>{t(STATES[s.state])}</span>
              {(s.state === "failed" || s.state === "disconnected") && (
                <button type="button" className="plain" disabled={busy} onClick={() => void send({ type: "reconnect_mcp", name: s.name })}>
                  {t("重新连接")}
                </button>
              )}
            </Row>
          )
        }
      />
    </>
  );
}

const EVENTS: Record<string, Word> = {
  SessionStart: "对话开始时",
  UserPromptSubmit: "你发消息时",
  PreToolUse: "用工具前",
  PostToolUse: "用完工具后",
  PostToolUseFailure: "工具出错后",
  Stop: "任务结束时",
  PreCompact: "压缩对话前",
  PostCompact: "压缩对话后",
  SubagentStop: "子 agent 结束时",
  SessionEnd: "对话关闭时",
};

export function Hooks({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error, busy, send } = useAgent<{ hooks: Hook[] }>({ type: "hooks" }, project);
  if (!data) return <Trouble>{error}</Trouble>;
  const when = (h: Hook) => {
    const event = EVENTS[h.event];
    return `${event ? t(event) : h.event}${h.matcher ? ` · ${h.matcher}` : ""}`;
  };
  // Those of another agent are listed by pure, which never runs them.
  const hooks = data.hooks.filter((h) => h.status !== "listed");
  return (
    <>
      <Trouble>{error}</Trouble>
      {!hooks.length && <Nothing>{t("还没有。钩子是在固定时机自动运行的命令，写在 ~/.pure/config.json 里。")}</Nothing>}
      <Sources
        project={project}
        all={hooks}
        row={(h) => {
          const command = inWords(h.command);
          const details: [string, string][] = [
            [t("命令"), command],
            [t("时机"), when(h)],
            ...(h.shell ? ([["shell", h.shell]] as [string, string][]) : []),
            ...(h.scripts?.length ? ([[t("会运行的文件"), h.scripts.join("\n")]] as [string, string][]) : []),
          ];
          return h.status === "pending" && h.id ? (
            <Pending
              key={h.id}
              name={command}
              note={when(h)}
              details={details}
              busy={busy}
              approve={() => void send({ type: "approve_hooks", ids: [h.id] })}
            />
          ) : (
            <Row key={`${h.event} ${h.matcher ?? ""} ${command}`} mono name={command} note={when(h)} />
          );
        }}
      />
    </>
  );
}
