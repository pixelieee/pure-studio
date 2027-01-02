// The pane beside a task: the row of its tabs, and what the one in front shows.
import { memo, type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { Board } from "../board/board.tsx";
import { useWords } from "../context.ts";
import { Crew } from "../crew/crew.tsx";
import { hintOf } from "../keys.ts";
import { Fence } from "../parts/fence.tsx";
import { Menu } from "../parts/menu.tsx";
import { Review } from "../review/review.tsx";
import type { State, Task } from "../state/state.ts";
import { busy, paneOf, placeIn, readAgain, readChanges, toggleWide } from "../state/view.ts";
import { Command } from "./command.tsx";
import { Read } from "./file.tsx";
import { Files } from "./files.tsx";
import { usePlace } from "./kept.ts";
import { OnView, useOnView } from "./on-view.ts";
import { Openers } from "./openers.tsx";
import { PaneIcon } from "./pane-icons.tsx";
import { Start } from "./start.tsx";
import { domIdOf, Strip, sheetIdOf } from "./strip.tsx";
import { frontTab, idOf, type Tab, tabOf } from "./tabs.ts";
import { Terminal } from "./terminal.tsx";
import { Web } from "./web.tsx";

/** Tabs that stay drawn behind the one in front, as they were left: where they scrolled to, what is open in them. */
const KEPT = 6;

function Changes({ state, task }: { state: State; task: Task }): ReactNode {
  const on = useOnView();
  const seen = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it comes into view
  useEffect(() => {
    if (on) readChanges(task, seen.current);
    seen.current = true;
    if (!on) return;
    // Another program may have changed files while the window was not looked at.
    addEventListener("focus", readAgain);
    return () => removeEventListener("focus", readAgain);
  }, [on]);
  return <Review pane={state.review} both={!!task.files} task={task} still={!busy(state, task.project)} after={state.after} />;
}

/** `on`: it is in front, and may take the keyboard if it has a use for it. */
function Shows({ tab, on, state, task }: { tab: Tab; on: boolean; state: State; task: Task }): ReactNode {
  const seek = on && state.seek;
  switch (tab.kind) {
    case "changes":
      return <Changes state={state} task={task} />;
    case "files":
      return <Files task={task} seek={seek} />;
    case "terminal":
      return <Terminal id={tab.id} shell={tab.shell} project={task.project} seek={seek} />;
    case "command":
      return <Command task={task} id={tab.id} />;
    case "web":
      return <Web id={tab.id} now={tab.now} />;
    case "board":
      return <Board task={task} on={on} />;
    case "crew":
      return <Crew task={task} picked={state.worker} place={placeIn(task, tab)} />;
    case "file":
      return (
        <Read
          task={task}
          path={tab.path}
          copy={tab.copy}
          finds={on && state.within === placeIn(task, tab) ? state.wanted : null}
          tree={state.beside}
        />
      );
  }
}

/** What a tab shows. Behind another one it is out of sight and is not drawn again until it comes back. */
const Sheet = memo(
  function Sheet({ tab, on, state, task }: { tab: Tab; on: boolean; state: State; task: Task }): ReactNode {
    const id = idOf(tab);
    const box = useRef<HTMLDivElement>(null);
    const moved = usePlace(box, placeIn(task, tab), on);
    return (
      <div
        ref={box}
        id={sheetIdOf(id)}
        className={`sheet in-${tab.kind}`}
        role="tabpanel"
        aria-labelledby={domIdOf(id)}
        hidden={!on}
        onScrollCapture={moved}
      >
        <OnView value={on}>
          <Fence>
            <Shows tab={tab} on={on} state={state} task={task} />
          </Fence>
        </OnView>
      </div>
    );
  },
  (before, now) => !before.on && !now.on,
);

/** Goes over to the whole width and back in one movement, above the conversation. */
function useGrowth(wide: boolean) {
  const pane = useRef<HTMLElement>(null);
  const before = useRef({ wide, width: 0 });
  useLayoutEffect(() => {
    const box = pane.current!;
    const { width } = before.current;
    const now = box.offsetWidth;
    if (before.current.wide !== wide && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const time = { duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
      const { marginLeft } = getComputedStyle(box);
      // The room it takes from the conversation stays the same all the way.
      const from = { width: `${width}px`, marginLeft: `${Number.parseFloat(marginLeft) + now - width}px` };
      box.animate([from, { width: `${now}px`, marginLeft }], time);
      box.parentElement!.animate({ overflow: ["visible", "visible"], zIndex: [2, 2] }, time);
    }
    return () => {
      before.current = { wide, width: box.offsetWidth };
    };
  }, [wide]);
  return pane;
}

export function SidePane({ state, task }: { state: State; task: Task }): ReactNode {
  const { t, lang } = useWords();
  const pane = paneOf(task);
  const { row, used, wide } = pane;
  const box = useGrowth(wide);
  const drawn = used.slice(0, KEPT).filter((id, i) => i === 0 || tabOf(pane, id)?.kind !== "terminal");
  const label = t(wide ? "还原宽度" : "占满宽度");
  return (
    <aside ref={box} className="review" aria-label={t("右侧栏")}>
      <div className="top">
        {row.length > 0 && (
          <>
            <Strip key={task.id} task={task} />
            <Menu label={t("打开")} icon="plus" bare>
              {(close) => <Openers task={task} close={close} />}
            </Menu>
          </>
        )}
        <span className="fill" />
        <button
          type="button"
          className="round widen"
          aria-label={label}
          aria-pressed={wide}
          title={hintOf(label, "占满宽度", lang)}
          // The keyboard stays where it is, such as in a terminal.
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleWide}
        >
          <PaneIcon name={wide ? "narrow" : "wide"} />
        </button>
      </div>
      {used.length ? (
        <div className="sheets">
          {row
            .filter((tab) => drawn.includes(idOf(tab)))
            .map((tab) => (
              <Sheet key={`${task.id} ${idOf(tab)}`} tab={tab} on={idOf(tab) === used[0]} state={state} task={task} />
            ))}
          {ownFile(frontTab(pane)) && state.beside && (
            <div className="files-aside">
              <Files task={task} seek={false} aside />
            </div>
          )}
        </div>
      ) : (
        <Start key={task.id} task={task} seek={state.seek} />
      )}
    </aside>
  );
}

/** Whether the tree of the project's files may stand beside a tab: it knows nothing of a worker's copy. */
const ownFile = (tab: Tab | undefined): boolean => tab?.kind === "file" && !tab.copy;
