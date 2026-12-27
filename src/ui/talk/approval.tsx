// The card that asks whether the agent may do something: what it is, whole, and yes, yes for good, or no with a reason.
import { type ReactNode, useRef, useState } from "react";
import { hostOf, shortOf } from "../../shared/address.ts";
import type { PageNow } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { keysOf } from "../keys.ts";
import { tabOf } from "../pane/tabs.ts";
import { exact, exactLine } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { approve } from "../state/messages.ts";
import { type Task, usePart } from "../state/state.ts";
import { AskedChange } from "./asked-change.tsx";
import { from, message, REASONS } from "./card.ts";
import { useCardKeys } from "./card-keys.ts";
import { Look } from "./look.tsx";
import { type Deed, elementOf } from "./on-page.ts";
import { Spot } from "./spot.tsx";
import type { Ask } from "./thread.ts";
import { mcp } from "./verbs.ts";

type Answer = [allow: boolean, more?: { always?: true; reason?: string; site?: string }];

/** A rule for several programs names each of them, some many times over. */
const each = (rule: string): string => [...new Set(rule.split(", "))].filter(Boolean).join(", ");

/** A command of several, or with a redirection: its rule is the whole text. The rule of a plain one also covers more arguments, so it is shown. */
const CHAINED = /[|&;<>()$`\n]/;

/** A tab of the user, as it is now. */
type Own = Pick<PageNow, "title" | "url">;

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
  const card = useRef<HTMLElement>(null);
  const [no, setNo] = useState(false);
  const [, server, tool] = mcp(ask.tool)?.map(exactLine) ?? [];
  const own = usePart((s) => {
    const { pane } = s.tasks.find((k) => k.id === task.id) ?? {};
    const tab = pane && ask.deed && tabOf(pane, ask.deed.tab);
    return tab?.kind === "web" && !tab.now.led ? tab.now : undefined;
  });
  const deed = useDeed(ask.deed, own);
  const { spot } = ask.deed ?? {};
  // While a plan is made nothing is allowed for good.
  const site = task.state?.mode !== "plan" && ask.deed && hostOf(ask.deed.at);
  const reason = REASONS[ask.reason];
  const rest = deed?.rest ?? ask.rest;
  const title = deed
    ? deed.title
    : server
      ? lang === "zh"
        ? `允许 ${server} 使用 ${tool} 吗？`
        : `Let ${server} use ${tool}?`
      : t(ask.tool === "shell" ? "允许运行这条命令吗？" : ask.permission === "write" ? "允许修改这个文件吗？" : "允许使用这个工具吗？");
  const say = (...what: Answer) => {
    // The card has said whose tab it is: the app does not ask about that again.
    if (what[0] && own && ask.deed) window.studio.lendOnce(task.id, ask.id, ask.deed.tab, own.url);
    approve(task.id, ask, ...what);
  };
  const done = (...what: Answer) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    say(...what);
  };
  // An edit's "always" covers all edits, not a rule one could read.
  const always =
    ask.permission === "write"
      ? { name: t("本任务内始终允许修改文件") }
      : ask.always === ask.what && CHAINED.test(ask.what)
        ? { name: t("本任务内始终允许这条命令") }
        : { name: t("本任务内始终允许"), note: site || exactLine(each(ask.always)) };
  const keys = useCardKeys(card, () => say(true));
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="asking">
        <span className="badge">
          <Icon name={deed ? "web" : ask.tool === "shell" ? "term" : ask.permission === "write" ? "pen" : "ask"} />
        </span>
        <h2>{title}</h2>
        {from(ask.agent) && <span className="who">{exactLine(from(ask.agent))}</span>}
        {ask.deed && <Look known={task.thread.pages[ask.agent]} />}
      </div>
      <div className="told scroll">
        {spot?.picture ? (
          <Spot picture={spot.picture} x={spot.x} y={spot.y} />
        ) : ask.change.length ? (
          <AskedChange project={task.project} path={ask.what} change={ask.change} whole={ask.tool === "write"} />
        ) : (
          (deed ? deed.what : !server) && <pre className="what">{exact(deed ? deed.what : ask.what || ask.tool)}</pre>
        )}
        {rest.length > 0 && (
          <dl className="rest">
            {rest.map(([name, value]) => (
              <div key={name}>
                <dt>{exactLine(name)}</dt>
                <dd>{exact(value)}</dd>
              </div>
            ))}
          </dl>
        )}
        {ask.reason && <p className="why">{reason ? t(reason) : exact(ask.reason)}</p>}
      </div>
      {no ? (
        <form
          className="buttons"
          onSubmit={(e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason")).trim();
            done(false, reason ? { reason } : {});
          }}
        >
          <input
            // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
            autoFocus
            name="reason"
            autoComplete="off"
            aria-label={t("告诉 agent 应该怎么做（可选）")}
            placeholder={t("告诉 agent 应该怎么做（可选）")}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setNo(false);
            }}
          />
          <button type="submit" className="plain">
            {t("拒绝")}
          </button>
        </form>
      ) : (
        <div className="buttons">
          <button type="button" className="plain no" onClick={() => setNo(true)}>
            {t("拒绝")}
          </button>
          <span className="split">
            <button type="button" className="main once" title={keysOf("允许一次")} onClick={() => done(true)}>
              {t("允许一次")}
            </button>
            {(ask.deed ? site : ask.always) && (
              <Menu label={t("更多允许方式")} className="main more">
                {(close) => (
                  <Entry
                    {...always}
                    on={false}
                    pick={() => {
                      close();
                      done(true, site ? { site } : { always: true });
                    }}
                  />
                )}
              </Menu>
            )}
          </span>
        </div>
      )}
    </section>
  );
}
