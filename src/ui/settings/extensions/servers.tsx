// The MCP servers: the user's own can be added, changed, switched and removed; a project's wait for approval first.
import { type ReactNode, useEffect, useState } from "react";
import { type Servers as Answer, type Server, theirs } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { Spinner } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Motion } from "../../parts/motion.tsx";
import { Sure } from "../../parts/sure.tsx";
import type { Word } from "../../words.ts";
import { useAgent } from "./ask-agent.ts";
import { Details, inWords, type Part, Pending, Row, Sources, Toggle, Trouble, Waiting } from "./parts.tsx";
import { ServerForm } from "./server-form.tsx";
import { draftOf, patchOf, troubleOf } from "./server-text.ts";

/** What a server's declaration calls its parts. Anything else is shown under its own name: nothing is left out. */
const PARTS: Record<string, Word> = {
  command: "命令",
  args: "参数",
  cwd: "运行目录",
  url: "地址",
  host: "实际连接到",
  env: "环境变量",
  headers: "请求头",
  autoApprove: "无需询问",
};
/** Names with their values, a line each; pure sends null for a value that looks like a secret. */
const pairs = (v: Record<string, unknown>, hidden: string): string =>
  Object.entries(v)
    .map(([name, value]) => `${exactLine(name)}=${value === null ? hidden : inWords(value)}`)
    .join("\n");

/** Said behind the name; that a server runs needs no word. */
const STATES: Partial<Record<Server["state"], Word>> = { failed: "连接失败", disconnected: "已断开" };
/** How often to look again while a server connects, in ms. */
const LOOK = 1500;

/** What is known of a server of the user's own, to be changed: pure tells the names of its variables, never a value. */
const asDraft = (s: Server) => ({
  ...draftOf(s.name, s.declaration ?? {}),
  pairs: [...(s.envNames ?? []), ...(s.headerNames ?? [])].map((name) => ({ name, value: "", kept: true as const })),
});

export function Servers({ project }: { project: string }): ReactNode {
  const { t, lang } = useWords();
  const { data, error, busy, send } = useAgent<Answer>({ type: "mcp" }, project, "reload_mcp");
  /** The one whose details are shown, the one that is written ("" for a new one), and the one that may go. */
  const [open, setOpen] = useState("");
  const [writing, setWriting] = useState<string | null>(null);
  const [going, setGoing] = useState("");
  const connecting = !busy && !!data?.servers.some((s) => s.state === "connecting");
  useEffect(() => {
    if (!connecting) return;
    const timer = setTimeout(() => void send({ type: "mcp" }), LOOK);
    return () => clearTimeout(timer);
  }, [connecting, send]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project has other servers
  useEffect(() => setWriting(null), [project]);
  if (!data) return <Waiting error={error} />;
  // A pure that can write the file names its state.
  const writes = data.version !== undefined;
  const version = writes ? { version: data.version } : {};
  const said = (s: Server): Part[] => [
    ...Object.entries(s.declaration ?? {})
      .filter(([part]) => part !== "enabled")
      .map(([part, v]): Part => {
        const name = PARTS[part] ? t(PARTS[part]) : exactLine(part);
        if (part === "autoApprove") return [name, v === "all" ? t("全部工具") : inWords(v), "hot"];
        return [name, typeof v === "object" && v && !Array.isArray(v) ? pairs(v as Record<string, unknown>, t("（已隐藏）")) : inWords(v)];
      }),
    ...(s.envNames?.length ? [[t("环境变量"), s.envNames.map(exactLine).join("\n")] as [string, string]] : []),
    ...(s.headerNames?.length ? [[t("请求头"), s.headerNames.map(exactLine).join("\n")] as [string, string]] : []),
  ];
  const about = (s: Server): Part[] => [
    ...said(s),
    ...(s.tools.length ? [[t("工具"), s.tools.map(exactLine).join(", ")] as [string, string]] : []),
    ...(s.error ? [[t("原因"), exactLine(s.error)] as [string, string]] : []),
  ];
  const wished = (s: Server) => s.declaration?.enabled !== false;
  const note = (s: Server): string => {
    if (s.error && s.state !== "ready") {
      const why = troubleOf(s.error);
      return why ? t(why) : s.error;
    }
    if (s.state === "off" && wished(s) && writes) return t("已在这个项目中关闭");
    if (!s.tools.length) return "";
    return lang === "zh" ? `${s.tools.length} 个工具` : `${s.tools.length} tool${s.tools.length === 1 ? "" : "s"}`;
  };
  const row = (s: Server) => {
    if (s.state === "pending" && s.id)
      return (
        <Pending
          key={s.name}
          name={exactLine(s.name)}
          note={t("批准后启动")}
          details={said(s)}
          busy={busy}
          approve={() => void send({ type: "approve_mcp", ids: [s.id] })}
        />
      );
    const own = s.source !== "project";
    const broken = s.state === "failed" || s.state === "disconnected";
    const on = own ? wished(s) : true;
    if (writing === s.name)
      return (
        <ServerForm
          key={s.name}
          was={asDraft(s)}
          taken={[]}
          error={error}
          close={() => setWriting(null)}
          save={(draft) => send({ type: "save_mcp", name: s.name, server: patchOf(draft, asDraft(s)), ...version })}
        />
      );
    return (
      <div key={s.name} className="extension">
        <Row
          mono
          name={s.name}
          note={on ? note(s) : ""}
          bad={broken && on}
          off={!on}
          open={about(s).length ? () => setOpen(open === s.name ? "" : s.name) : undefined}
        >
          {s.state === "connecting" && <Spinner label={t("正在连接")} />}
          {broken && on && (
            <>
              {!s.error && <span className="hint bad">{t(STATES[s.state]!)}</span>}
              <button type="button" className="plain" disabled={busy} onClick={() => void send({ type: "reconnect_mcp", name: s.name })}>
                {t("重新连接")}
              </button>
            </>
          )}
          {writes && own && (
            <Menu label={t("更多")} icon="more" bare>
              {(close) => (
                <>
                  <Entry
                    name={t("编辑")}
                    on={false}
                    pick={() => {
                      close();
                      setWriting(s.name);
                    }}
                  />
                  <Entry
                    name={t("移除")}
                    on={false}
                    pick={() => {
                      close();
                      setGoing(s.name);
                    }}
                  />
                </>
              )}
            </Menu>
          )}
          {writes && (own || s.id) && (
            <Toggle
              name={s.name}
              on={on}
              busy={busy}
              set={(yes) =>
                void send(
                  own
                    ? { type: "save_mcp", name: s.name, server: { enabled: yes ? null : false }, ...version }
                    : { type: "revoke_mcp", ids: [s.id] },
                )
              }
            />
          )}
        </Row>
        <Motion on={open === s.name} kind="grow">
          <div className="under">
            <Details list={about(s)} />
          </div>
        </Motion>
      </div>
    );
  };
  return (
    <>
      {writing === null && <Trouble>{error}</Trouble>}
      <Sources
        project={project}
        all={theirs(data.servers)}
        row={row}
        none={t("给 agent 接上别的工具和数据，比如 GitHub、数据库、浏览器。")}
        add={writes && writing !== "" ? () => setWriting("") : undefined}
        form={
          writing === "" && (
            <ServerForm
              was={null}
              taken={data.servers.filter((s) => s.source !== "project").map((s) => s.name)}
              error={error}
              close={() => setWriting(null)}
              save={(draft) => send({ type: "save_mcp", name: draft.name.trim(), server: patchOf(draft, null), ...version })}
            />
          )
        }
      />
      {data.problems?.map((p) => (
        <Trouble key={p}>{p}</Trouble>
      ))}
      {going && (
        <Sure
          title={lang === "zh" ? `移除 ${going}？` : `Remove ${going}?`}
          text={t("它的命令和密钥会从你的配置中删除。如只需停用，关闭开关即可。")}
          yes={t("移除")}
          act={() => void send({ type: "remove_mcp", name: going, ...version })}
          close={() => setGoing("")}
        />
      )}
    </>
  );
}
