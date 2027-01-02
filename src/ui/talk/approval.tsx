// The card for what pure asks: whether the agent may use a tool, what for, whole, and what yes can mean for good.
import type { ReactNode } from "react";
import { hostOf, shortOf } from "../../shared/address.ts";
import type { PageNow } from "../../shared/bridge.ts";
import { Code } from "../code/code.tsx";
import { useWords } from "../context.ts";
import { copyOf } from "../crew/talks.ts";
import { exact, exactLine } from "../parts/exact.ts";
import { approve } from "../state/messages.ts";
import type { Task } from "../state/state.ts";
import { duration, type Word } from "../words.ts";
import { AllowCard, type Further } from "./allow-card.tsx";
import { AskedChange } from "./asked-change.tsx";
import { from, REASONS } from "./card.ts";
import { Look } from "./look.tsx";
import { type Deed, elementOf } from "./on-page.ts";
import { shellOf } from "./output.ts";
import { useOwnTab } from "./own-tab.ts";
import { Spot } from "./spot.tsx";
import type { Ask } from "./thread.ts";
import { mcp } from "./verbs.ts";

/** A rule for several programs names each of them, some many times over. */
const each = (rule: string): string => [...new Set(rule.split(", "))].filter(Boolean).join(", ");

/** A command of several, or with a redirection: its rule is the whole text. The rule of a plain one also covers more arguments, so it is shown. */
const CHAINED = /[|&;<>()$`\n]/;

/** How long a yes of another maker's agent lasts, where it has no words of its own for it. */
const LASTS = { turn: "本轮内始终允许", session: "本任务内始终允许" } as const;

/** A tab of the user, as it is now. */
type Own = Pick<PageNow, "title" | "url">;

/** What agents call the folder that a command runs in, and the file that a call is about. */
const FOLDER = /^(cwd|workdir|working_directory)$/;
const FILE = /^(path|file_?path)$/i;

/** What is asked about a call that is about no page of the app's own and of no server. */
function titleOf({ tool, permission }: Extract<Ask, { kind: "approve" }>): Word {
  if (tool === "shell") return "允许运行这条命令吗？";
  if (permission === "write") return "允许修改这个文件吗？";
  if (tool === "read") return "允许读取这个文件吗？";
  return tool === "web_fetch" ? "允许打开这个网页吗？" : "允许使用这个工具吗？";
}

/** The name of a value that a call was given, where all agents mean the same by it. What a command is for is the model's word. */
const nameOf = (name: string, tool: string): Word | null =>
  FOLDER.test(name) ? "文件夹" : FILE.test(name) ? "路径" : tool === "shell" && name === "description" ? "用途" : null;

/** How long a command may take, where the name of the value says in what it is counted. */
const LIMIT = /^timeout_?(seconds|ms)$/i;

/** What is asked about a page: the element by its name, on one line, as the page wrote it. */
function useDeed(
  deed: Deed | undefined,
  own: Own | undefined,
): { title: string; what: string; rest: [name: string, value: string][] } | null {
  const { t, lang } = useWords();
  if (!deed) return null;
  const zh = lang === "zh";
  const { tool, at, text } = deed;
  const it = exactLine(elementOf(deed, t));
  const titles: Partial<Record<Deed["tool"], string>> = own
    ? {
        browser_open: t("允许在你打开的标签里打开这个网页吗？"),
        browser_click: deed.spot
          ? t("允许在你打开的标签里点击画面吗？")
          : zh
            ? `允许在你打开的标签里点击${it}吗？`
            : `Click ${it} in a tab you opened?`,
        browser_type: zh ? `允许在你打开的标签里填写${it}吗？` : `Type into ${it} in a tab you opened?`,
        browser_press: zh ? `允许在你打开的标签里按下 ${exactLine(text)} 吗？` : `Press ${exactLine(text)} in a tab you opened?`,
      }
    : {
        browser_open: t("允许打开这个网页吗？"),
        browser_click: deed.spot ? t("允许在画面上点击吗？") : zh ? `允许点击${it}吗？` : `Click ${it}?`,
        browser_type: zh ? `允许填写${it}吗？` : `Type into ${it}?`,
        browser_press: zh ? `允许按下 ${exactLine(text)} 吗？` : `Press ${exactLine(text)}?`,
      };
  // In a frame of another site it is done at that one.
  const there = !own || (tool !== "browser_open" && hostOf(at) !== hostOf(own.url));
  return {
    title: titles[tool] ?? t("允许使用这个工具吗？"),
    what: tool === "browser_open" ? at : tool === "browser_type" ? text : "",
    rest: [
      ...(own?.title ? [[t("网页"), own.title] as [string, string]] : []),
      ...(own ? [[t("地址"), shortOf(own.url)] as [string, string]] : []),
      ...(tool !== "browser_open" && at && there ? [[t(own ? "嵌入的网站" : "网页"), shortOf(at)] as [string, string]] : []),
      ...(deed.spot && !deed.spot.picture ? [[t("位置"), `${deed.spot.x}, ${deed.spot.y}`] as [string, string]] : []),
      ...(deed.enter ? [[t("之后"), t("按下 Enter")] as [string, string]] : []),
      ...(deed.accept ? [[t("网页再问时"), t("回答“确定”")] as [string, string]] : []),
    ],
  };
}

export function Approval({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "approve" }> }): ReactNode {
  const { t, lang } = useWords();
  const [, server, tool] = mcp(ask.tool)?.map(exactLine) ?? [];
  const own = useOwnTab(task.id, ask.deed?.tab);
  const deed = useDeed(ask.deed, own);
  const { spot } = ask.deed ?? {};
  // While a plan is made nothing is allowed for good.
  const site = task.state?.mode !== "plan" && ask.deed && hostOf(ask.deed.at);
  const reason = REASONS[ask.reason];
  const title = deed
    ? deed.title
    : server
      ? lang === "zh"
        ? `允许 ${server} 使用 ${tool} 吗？`
        : `Let ${server} use ${tool}?`
      : t(titleOf(ask));
  const say = (allow: boolean, more?: { always?: true; reason?: string; site?: string; way?: string }) => {
    // The card has said whose tab it is: the app does not ask about that again.
    if (allow && own && ask.deed) window.studio.lendOnce(task.id, ask.id, ask.deed.tab, own.url);
    approve(task.id, ask, allow, more);
  };
  // An edit's "always" covers all edits, not a rule one could read.
  const always =
    ask.permission === "write"
      ? { name: t("本任务内始终允许修改文件") }
      : ask.always === ask.what && CHAINED.test(ask.what)
        ? { name: t("本任务内始终允许这条命令") }
        : { name: t("本任务内始终允许"), note: site || exactLine(each(ask.always)) };
  const { ways } = ask;
  // The ways of another maker's agent are in its words, on one line: they do not decide how they look.
  const more: Further[] = ways
    ? ways.more.map(({ id, name, lasts }) => ({
        name: name ? exactLine(name) : lasts ? t(LASTS[lasts]) : id,
        pick: () => say(true, { way: id }),
      }))
    : (ask.deed ? site : ask.always)
      ? [{ ...always, pick: () => say(true, site ? { site } : { always: true }) }]
      : [];
  return (
    <AllowCard
      icon={deed ? "web" : ask.tool === "shell" ? "term" : ask.permission === "write" ? "pen" : "ask"}
      title={title}
      beside={
        <>
          {from(ask.agent) && <span className="who">{exactLine(from(ask.agent))}</span>}
          {ask.deed && <Look known={task.thread.pages[ask.agent]} />}
        </>
      }
      rest={
        deed?.rest ??
        ask.rest.map(([name, value]) => {
          const limit = !server && ask.tool === "shell" && LIMIT.exec(name);
          if (limit && Number(value) > 0) {
            return [t("最长运行"), duration(Number(value) * (limit[1]!.toLowerCase() === "ms" ? 1 : 1000), lang)];
          }
          const known = server ? null : nameOf(name, ask.tool);
          return [known ? t(known) : name, value];
        })
      }
      why={reason ? t(reason) : ask.reason}
      once={ways?.once ?? true}
      more={more}
      // The agent of another maker takes none.
      reasons={!ways}
      decide={(allow, reason) => say(allow, reason ? { reason } : {})}
    >
      {spot?.picture ? (
        <Spot picture={spot.picture} x={spot.x} y={spot.y} />
      ) : ask.change.length ? (
        <AskedChange
          project={task.project}
          copy={copyOf(task.talks, ask.agent)}
          path={ask.what}
          change={ask.change}
          whole={ask.tool === "write"}
        />
      ) : (
        (deed ? deed.what : !server) && (
          <Code
            className="what slab"
            text={exact(deed ? deed.what : ask.what || ask.tool)}
            lang={ask.tool === "shell" ? shellOf(ask.what) : ""}
          />
        )
      )}
    </AllowCard>
  );
}
