// The row of tabs. The mouse takes one, closes it, drags it; the arrow keys walk along the row.
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { shortOf } from "../../shared/address.ts";
import { useWords } from "../context.ts";
import { type Action, openMenu } from "../parts/context-menu.tsx";
import { Icon, Spinner } from "../parts/icons.tsx";
import type { Task } from "../state/state.ts";
import { closeTabs, moveTab, paneOf, turnTab } from "../state/view.ts";
import type { T } from "../words.ts";
import { fileActions, Kind } from "./file-name.tsx";
import { KindIcon, NAMES } from "./openers.tsx";
import { useRowDrag } from "./row-drag.ts";
import { baseOf, foldersOf, idOf, isShort, partsOf, type Tab } from "./tabs.ts";
import { fullPath } from "./tree.ts";

/** The name of a tab in the page, and that of what it shows. */
export const domIdOf = (id: string): string => `tab-${encodeURIComponent(id)}`;
export const sheetIdOf = (id: string): string => `sheet-${encodeURIComponent(id)}`;

export function nameOf(tab: Tab, t: T): string {
  switch (tab.kind) {
    case "file":
      return baseOf(tab.path);
    case "terminal":
      return tab.runs || tab.shell || t(NAMES.terminal);
    case "command":
      return tab.name;
    case "web":
      return tab.now.title || shortOf(tab.now.url) || t(NAMES.web);
    default:
      return t(NAMES[tab.kind]);
  }
}

const fullIn = ({ path, copy }: Extract<Tab, { kind: "file" }>): string => (copy ? fullPath(copy, path) : path);

/** What a tab says of itself under the pointer, where its name may be cut or is not all. */
function hintFor(tab: Tab, t: T): string | undefined {
  if (tab.kind === "file") return fullIn(tab);
  if (tab.kind === "web")
    return [tab.now.title, shortOf(tab.now.url), tab.now.led && t("agent 打开的标签")].filter(Boolean).join("\n") || undefined;
  if (tab.kind === "command") return tab.name;
  return (tab.kind === "terminal" && tab.runs) || undefined;
}

function Sign({ tab }: { tab: Tab }): ReactNode {
  if (tab.kind === "file") return <Kind path={tab.path} />;
  if (tab.kind === "web" && tab.now.loading) return <Spinner />;
  // One that the agent uses has its pointer in place of the globe.
  if (tab.kind === "web" && tab.now.led) return <Icon name="point" size={15} />;
  return <KindIcon kind={tab.kind} size={15} />;
}

function FileTab({ name, folder }: { name: string; folder: string | false | undefined }): ReactNode {
  const [stem, ending] = partsOf(name);
  return (
    <span className="cut ended">
      <span>{stem}</span>
      {ending}
      {folder && <small>{folder}</small>}
    </span>
  );
}

const focusTab = (id: string) => document.getElementById(domIdOf(id))?.focus();

export function Strip({ task }: { task: Task }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const tabs = paneOf(task);
  const ids = tabs.row.map(idOf);
  const front = tabs.used[0];
  const folders = foldersOf(tabs);
  const { held, press, shift } = useRowDrag(box, ids, (id, to) => moveTab(task.id, id, to));
  // The one in front stays in sight: when it is another one, when there are more, and when the row gets narrower.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    const look = new ResizeObserver(() => box.current?.querySelector("[data-on]")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    look.observe(box.current!);
    return () => look.disconnect();
  }, [front, ids.length]);

  const actions = (tab: Tab): Action[] => {
    const id = idOf(tab);
    const at = ids.indexOf(id);
    return [
      { name: t("关闭"), pick: () => closeTabs((i) => i === id) },
      ...(ids.length > 1 ? [{ name: t("关闭其他"), pick: () => closeTabs((i) => i !== id) }] : []),
      ...(at < ids.length - 1 ? [{ name: t("关闭右侧的"), pick: () => closeTabs((i) => ids.indexOf(i) > at) }] : []),
      ...(tab.kind === "file"
        ? [null, ...fileActions(t, tab.copy ?? task.project, tab.path).map((a) => a && { name: a.name, pick: a.pick })]
        : []),
    ];
  };
  const key = (e: KeyboardEvent, id: string) => {
    const at = ids.indexOf(id);
    const go = (to: string | undefined) => {
      if (!to) return;
      turnTab(to, true);
      focusTab(to);
    };
    if (e.ctrlKey && e.shiftKey && (e.key === "PageUp" || e.key === "PageDown"))
      moveTab(task.id, id, Math.min(ids.length - 1, at + (e.key === "PageUp" ? -1 : 1)));
    else if (e.ctrlKey || e.altKey || e.metaKey) return;
    else if (e.key === "ArrowLeft") go(ids.at(at - 1));
    else if (e.key === "ArrowRight") go(ids[(at + 1) % ids.length]);
    else if (e.key === "Home") go(ids[0]);
    else if (e.key === "End") go(ids.at(-1));
    else if (e.key === "Delete") {
      closeTabs((i) => i === id);
      const next = tabs.used.find((i) => i !== id);
      if (next) focusTab(next);
    } else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box}
      className={held ? "tabs held" : "tabs"}
      role="tablist"
      aria-label={t("右侧栏")}
      onWheel={(e) => slide(e.currentTarget, e)}
    >
      {tabs.row.map((tab, i) => {
        const id = ids[i]!;
        const on = id === front;
        const name = nameOf(tab, t);
        const by = shift(id, i);
        const folder = tab.kind === "file" && folders.get(tab.path);
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: what the mouse does here, the keys do on the button inside
          <div
            key={id}
            className={`tab is-${tab.kind}${isShort(name) ? " short" : ""}${held?.id === id ? " lifted" : ""}`}
            data-on={on || undefined}
            style={by ? { transform: `translateX(${by}px)` } : undefined}
            title={hintFor(tab, t)}
            onPointerDown={(e) => {
              if (e.button === 0) turnTab(id);
              press(e, id);
            }}
            // The keyboard stays where it is: in the message, or with the terminal that comes to the front.
            onMouseDown={(e) => e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && closeTabs((i) => i === id)}
            onContextMenu={(e) => openMenu(e, actions(tab))}
          >
            <button
              id={domIdOf(id)}
              type="button"
              role="tab"
              aria-selected={on}
              aria-description={tab.kind === "web" && tab.now.led ? t("agent 打开的标签") : undefined}
              aria-controls={on ? sheetIdOf(id) : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => turnTab(id)}
              onKeyDown={(e) => key(e, id)}
            >
              <Sign tab={tab} />
              {tab.kind === "file" ? <FileTab name={name} folder={folder} /> : <span className="cut">{name}</span>}
            </button>
            <button
              type="button"
              className="shutter"
              aria-label={`${t("关闭")} ${name}`}
              title={t("关闭")}
              tabIndex={-1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => closeTabs((i) => i === id)}
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** A wheel that only goes up and down moves the row too. */
function slide(row: HTMLElement, { deltaX, deltaY }: { deltaX: number; deltaY: number }): void {
  if (!deltaX) row.scrollLeft += deltaY;
}
