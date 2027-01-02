// The hooks: commands that run at fixed moments. The user's own can be added, switched and removed here.
import { type FormEvent, type ReactNode, useState } from "react";
import type { Hook } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Sure } from "../../parts/sure.tsx";
import type { Word } from "../../words.ts";
import { useAgent } from "./ask-agent.ts";
import { intoView, inWords, Pending, Row, Sources, Toggle, Trouble, Waiting } from "./parts.tsx";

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
/** Those that are about a tool, and so can be for some tools only. */
const ABOUT_TOOLS = ["PreToolUse", "PostToolUse", "PostToolUseFailure"];

type Written = Pick<Hook, "event" | "matcher" | "command" | "shell" | "name" | "timeout" | "onFailure">;

/** What the form does not ask about, as it is. */
const kept = ({ shell, name, timeout, onFailure }: Hook): Partial<Written> => ({
  ...(shell && { shell }),
  ...(name && { name }),
  ...(timeout && { timeout }),
  ...(onFailure && { onFailure }),
});

/** `was`: the hook as it is, when one is changed. */
function HookForm({
  was,
  error,
  close,
  save,
}: {
  was: Hook | null;
  error: string;
  close: () => void;
  save: (hook: Written) => Promise<boolean>;
}): ReactNode {
  const { t } = useWords();
  const [event, setEvent] = useState(was?.event ?? "PostToolUse");
  const [matcher, setMatcher] = useState(was?.matcher ?? "");
  const [command, setCommand] = useState(was ? inWords(was.command) : "");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!command.trim() || busy) return;
    setBusy(true);
    const some = ABOUT_TOOLS.includes(event) && matcher.trim();
    if (await save({ event, command: command.trim(), ...(some && { matcher: some }), ...(was && kept(was)) })) return close();
    setBusy(false);
    setTried(true);
  };
  return (
    <form
      ref={intoView}
      className="form writing"
      aria-label={t("添加钩子")}
      onSubmit={(e) => void submit(e)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || (e.target as HTMLElement).closest(".menu")) return;
        e.stopPropagation();
        close();
      }}
    >
      <div className="field">
        <span>{t("时机")}</span>
        <Menu label={t("时机")} text={EVENTS[event] ? t(EVENTS[event]) : event} className="plain">
          {(shut) =>
            Object.entries(EVENTS).map(([id, name]) => (
              <Entry
                key={id}
                name={t(name)}
                on={id === event}
                pick={() => {
                  shut();
                  setEvent(id);
                }}
              />
            ))
          }
        </Menu>
      </div>
      {ABOUT_TOOLS.includes(event) && (
        <label className="field">
          <span>{t("哪些工具，不填就是全部")}</span>
          <input
            className="mono"
            value={matcher}
            placeholder="edit|write"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setMatcher(e.target.value)}
          />
        </label>
      )}
      <label className="field">
        <span>{t("命令")}</span>
        <input
          className="mono"
          value={command}
          placeholder="npm run format"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setCommand(e.target.value)}
        />
      </label>
      {tried && <Trouble>{error}</Trouble>}
      <div className="buttons">
        <button type="button" className="plain" onClick={close}>
          {t("取消")}
        </button>
        <button type="submit" className="main" disabled={!command.trim() || busy}>
          {t("保存")}
        </button>
      </div>
    </form>
  );
}

export function Hooks({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error, busy, send } = useAgent<{ hooks: Hook[] }>({ type: "hooks" }, project);
  /** The one that is written ("" for a new one), and the one that may go. */
  const [writing, setWriting] = useState<string | null>(null);
  const [going, setGoing] = useState<Hook | null>(null);
  if (!data) return <Waiting error={error} />;
  const when = (h: Hook) => {
    const event = EVENTS[h.event];
    return `${event ? t(event) : h.event}${h.matcher ? ` · ${exactLine(h.matcher)}` : ""}`;
  };
  const form = (was: Hook | null) => (
    <HookForm
      key={was?.id ?? "new"}
      was={was}
      error={error}
      close={() => setWriting(null)}
      save={(hook) => send({ type: "save_hook", hook, ...(was?.id && { id: was.id }) })}
    />
  );
  const row = (h: Hook) => {
    const command = inWords(h.command);
    const own = h.source === "user";
    if (h.status === "pending" && h.id)
      return (
        <Pending
          key={h.id}
          name={command}
          note={when(h)}
          details={[
            [t("命令"), command],
            [t("时机"), when(h)],
            ...(h.shell ? ([["shell", exactLine(h.shell)]] as [string, string][]) : []),
            ...(h.scripts?.length ? ([[t("运行的文件"), h.scripts.map(exactLine).join("\n")]] as [string, string][]) : []),
          ]}
          busy={busy}
          approve={() => void send({ type: "approve_hooks", ids: [h.id] })}
        />
      );
    if (own && h.id && writing === h.id) return form(h);
    return (
      <Row key={h.id ?? `${h.event} ${h.matcher ?? ""} ${command}`} mono name={command} note={when(h)} off={h.status === "off"}>
        {h.id && own && (
          <Menu label={t("更多")} icon="more" bare>
            {(close) => (
              <>
                {/* One that is a list of words is not a line that a shell reads. */}
                {typeof h.command === "string" && (
                  <Entry
                    name={t("编辑")}
                    on={false}
                    pick={() => {
                      close();
                      setWriting(h.id!);
                    }}
                  />
                )}
                <Entry
                  name={t("移除")}
                  on={false}
                  pick={() => {
                    close();
                    setGoing(h);
                  }}
                />
              </>
            )}
          </Menu>
        )}
        {h.id && (
          <Toggle
            name={command}
            on={h.status !== "off"}
            busy={busy}
            set={(on) => void send(own ? { type: "enable_hook", id: h.id, enabled: on } : { type: "revoke_hooks", ids: [h.id] })}
          />
        )}
      </Row>
    );
  };
  return (
    <>
      {writing === null && <Trouble>{error}</Trouble>}
      <Sources
        project={project}
        // Those of another agent are listed by pure, which never runs them.
        all={data.hooks.filter((h) => h.status !== "listed")}
        row={row}
        none={t("到了固定时机自动运行一条命令，比如每次改完文件就格式化。")}
        add={writing === "" ? undefined : () => setWriting("")}
        form={writing === "" && form(null)}
      />
      {going && (
        <Sure
          title={t("移除这个钩子？")}
          text={inWords(going.command)}
          yes={t("移除")}
          act={() => void send({ type: "remove_hook", id: going.id })}
          close={() => setGoing(null)}
        />
      )}
    </>
  );
}
