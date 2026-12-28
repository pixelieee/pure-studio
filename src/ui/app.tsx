// The window: title bar, sidebar, the task in front, and the review pane beside it.
import {
  Activity,
  type MouseEvent as Click,
  type ReactNode,
  type RefObject,
  StrictMode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { SIDE } from "../shared/bridge.ts";
import { Composer } from "./compose/composer.tsx";
import { useWords, WordsContext } from "./context.ts";
import { atWork } from "./crew/swarm.ts";
import { Visit } from "./crew/visit.tsx";
import { Find } from "./find.tsx";
import { hintOf, press } from "./keys.ts";
import { Desk, OverviewButton } from "./overview/overview.tsx";
import { SidePane } from "./pane/pane.tsx";
import { PaneEdge } from "./pane/pane-edge.tsx";
import { paletteOf, sheetOf } from "./parts/code-colours.ts";
import { drawCodeWith } from "./parts/code-font.ts";
import { ContextMenu, openMenu } from "./parts/context-menu.tsx";
import { CopiedNote } from "./parts/copied.tsx";
import { Edge } from "./parts/edge.tsx";
import { Fence } from "./parts/fence.tsx";
import { Icon, IconButton, Spinner } from "./parts/icons.tsx";
import { Motion } from "./parts/motion.tsx";
import { useOver } from "./parts/over.ts";
import { useShift } from "./parts/shift.ts";
import { Count, total } from "./review/count.tsx";
import { SettingsBox } from "./settings/box.tsx";
import { Welcome } from "./settings/welcome.tsx";
import { GoneNote } from "./side/gone.tsx";
import { ProjectName } from "./side/project-name.tsx";
import { taskActions } from "./side/side-actions.ts";
import { Sidebar } from "./side/sidebar.tsx";
import { Fresh } from "./start/fresh.tsx";
import { begin } from "./state/news.ts";
import { save } from "./state/settings.ts";
import { atHand, front, needsKey, now, type State, set, type Task, useStore } from "./state/state.ts";
import { doneNaming, newTask, rename } from "./state/tasks.ts";
import { canGo, find, fitSide, go, isNarrow, openWorker, tabInFront, toggleChanges, togglePane, toggleSide } from "./state/view.ts";
import { countWaiting } from "./state/waiting.ts";
import { Asks } from "./talk/asks.tsx";
import { Behind } from "./talk/behind.tsx";
import { Talk } from "./talk/talk.tsx";
import { langOf, translator } from "./words.ts";

/** The name of the task in front, with what can be done to the whole task. */
function Title({ task, naming }: { task: Task; naming: boolean }): ReactNode {
  const { t } = useWords();
  if (naming)
    return (
      <input
        className="name"
        aria-label={t("任务名称")}
        defaultValue={task.title}
        ref={(i) => i?.select()}
        onBlur={(e) => {
          doneNaming();
          void rename(task.id, e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") e.currentTarget.value = task.title;
          if (e.key !== "Escape" && e.key !== "Enter") return;
          e.preventDefault();
          e.currentTarget.blur();
        }}
      />
    );
  const menu = (e: Click<HTMLElement>) => openMenu(e, () => taskActions(t, task.project, task.id));
  // The bar may have no room for the project.
  const whole = `${task.title}\n${task.project}`;
  return (
    <button type="button" className="pick title" aria-haspopup="menu" title={whole} onClick={menu} onContextMenu={menu}>
      <span className="cut">{task.title}</span>
      <Icon name="down" size={14} />
    </button>
  );
}

/** Opens and closes the sidebar. While it is closed a dot says that another task waits for the user, or has news. */
function SideButton({ state, open }: { state: State; open: boolean }): ReactNode {
  const { t, lang } = useWords();
  const others = open ? [] : state.tasks.filter((k) => k.id !== state.open);
  const waits = others.some((k) => k.thread.asks.length);
  const calls = waits ? t("有任务待确认") : others.some((k) => k.unread) ? t("有任务已结束") : "";
  const name = hintOf(t("侧栏"), "收起或展开侧栏", lang);
  return (
    <span className="calls">
      <IconButton name="side" label={calls ? `${name}\n${calls}` : name} onClick={toggleSide} />
      {calls && <span className={waits ? "dot due" : "dot"} />}
    </span>
  );
}

function Header({ state }: { state: State }): ReactNode {
  const { t, lang } = useWords();
  const task = front(state);
  const beside = atHand(state);
  const open = sideShown(state);
  const tools = furnished(state);
  return (
    <header className={state.boot?.platform === "darwin" ? "mac" : ""}>
      <div className={open && !state.slim ? "corner reaching" : "corner"}>
        {tools && (
          <>
            <SideButton state={state} open={open} />
            <IconButton name="left" label={hintOf(t("后退"), "后退", lang)} off={!canGo(state, "back")} onClick={() => go("back")} />
            <IconButton name="forth" label={hintOf(t("前进"), "前进", lang)} off={!canGo(state, "forward")} onClick={() => go("forward")} />
            <span className="fill" />
            {!open && <IconButton name="plus" label={t("新任务")} onClick={() => newTask()} />}
            <IconButton name="find" label={hintOf(t("搜索"), "搜索", lang)} onClick={find} />
          </>
        )}
      </div>
      {task && (
        <>
          <div className="titled">
            <div className="heading">
              <span className="crumb">
                <ProjectName path={task.project} />
              </span>
              <span className="crumb thin">/</span>
              {state.worker ? (
                <>
                  <button type="button" className="pick title" title={t("回到任务")} onClick={() => openWorker(task.id)}>
                    <span className="cut">{task.title}</span>
                  </button>
                  <span className="crumb thin">/</span>
                  <span className="cut">{state.worker}</span>
                </>
              ) : (
                <Title key={task.id} task={task} naming={state.naming === task.id} />
              )}
            </div>
            <OverviewButton state={state} />
          </div>
          <span className="fill" />
          {!!task.files?.length && (
            <button
              type="button"
              className="round changes"
              title={hintOf(t("查看改动"), "查看改动", lang)}
              aria-pressed={tabInFront(state)?.kind === "changes"}
              onClick={toggleChanges}
            >
              <Count {...total(task.files)} />
            </button>
          )}
        </>
      )}
      {beside && (
        <>
          {!task && <span className="fill" />}
          <button
            type="button"
            className="round aside"
            aria-label={t("右侧栏")}
            title={hintOf(t("右侧栏"), "打开或收起右侧栏", lang)}
            aria-pressed={!!beside.pane?.open}
            onClick={togglePane}
          >
            <Icon name="right" />
          </button>
        </>
      )}
    </header>
  );
}

/** Has its sidebar and tools: with a folder at once; without one when it is known whether a key comes first. */
const furnished = (s: State): boolean => (!!s.boot?.settings.projects.length || s.asked) && !needsKey(s);

/** Whether the sidebar is to be seen: beside the conversation, or over it where there is no room for both. */
const sideShown = (s: State): boolean => (s.slim ? s.aside : !!s.boot?.settings.sideOpen);

/** Whether the page is too narrow for the pane beside the conversation. */
function useNarrow(at: RefObject<HTMLElement | null>): [boolean, (page: HTMLElement) => () => void] {
  const [narrow, setNarrow] = useState(false);
  const watch = useCallback(
    (page: HTMLElement) => {
      at.current = page;
      const look = new ResizeObserver(() => setNarrow(isNarrow()));
      look.observe(page);
      return () => look.disconnect();
    },
    [at],
  );
  return [narrow, watch];
}

/** `over`: an open pane lies over the conversation, down to the message box. */
function Stage({ state, over }: { state: State; over: boolean }): ReactNode {
  const { t } = useWords();
  const task = front(state);
  if (state.boot?.problem)
    return (
      <div className="fresh">
        <h1>{t("无法启动")}</h1>
        <p>{state.boot.problem}</p>
      </div>
    );
  if (state.opening)
    return (
      <div className="opening">
        <Spinner label={t("正在打开")} />
      </div>
    );
  if (needsKey(state) && !task) return <Welcome state={state} />;
  const beside = atHand(state);
  const open = !!beside?.pane?.open;
  return (
    <>
      {task ? (
        <Desk state={state} task={task}>
          <Front state={state} task={task} behind={open && over} />
        </Desk>
      ) : (
        <Fresh state={state} />
      )}
      {open && !over && <PaneEdge saved={state.boot?.settings.pane ?? 0} />}
      <Motion on={open} kind="slide">
        {open && <SidePane state={state} task={beside!} />}
      </Motion>
    </>
  );
}

/** The conversation of the task in front, or of one of its workers. `behind`: the pane lies over it. */
function Front({ state, task, behind }: { state: State; task: Task; behind: boolean }): ReactNode {
  return (
    <section className="front" aria-label={state.worker || task.title}>
      {/* It stays while a worker is looked at, so that the reader comes back to the same place. */}
      <Activity key={task.id} mode={state.worker ? "hidden" : "visible"}>
        <Fence>
          <Talk
            name={task.id}
            thread={task.thread}
            workers={atWork(task.swarm)}
            unfold={!!state.boot?.settings.unfold}
            uses={task.uses}
            spot={state.spot && state.spot.session === task.state?.session ? state.spot.words : null}
            finds={state.within === task.id ? state.wanted : null}
          />
        </Fence>
      </Activity>
      {state.worker ? (
        <Fence key={`${task.id}/${state.worker}`}>
          <Visit state={state} task={task} name={state.worker} />
        </Fence>
      ) : (
        <div className="foot">
          {behind && <Behind key={`behind ${task.id}`} thread={task.thread} workers={atWork(task.swarm)} />}
          <Fence key={`asks ${task.id}`}>
            <Asks task={task} />
          </Fence>
          <Composer state={state} />
        </div>
      )}
    </section>
  );
}

/** The sidebar leaves the page at least so many px. */
const PAGE = 420;

function App(): ReactNode {
  const state = useStore();
  const lang = langOf(state.boot);
  const words = useMemo(() => ({ t: translator(lang), lang }) as const, [lang]);
  const { t } = words;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const codeFont = state.boot?.settings.codeFont ?? "";
  // Before the terminals look which font it is.
  const codeSize = state.boot?.settings.codeSize ?? 12.5;
  useLayoutEffect(() => drawCodeWith(codeFont, codeSize), [codeFont, codeSize]);
  const { codeColours = "", nightColours = "" } = state.boot?.settings ?? {};
  useLayoutEffect(() => {
    const night = matchMedia("(prefers-color-scheme: dark)");
    const draw = () => {
      document.documentElement.dataset.code = sheetOf(paletteOf(night.matches ? nightColours : codeColours), night.matches);
    };
    draw();
    night.addEventListener("change", draw);
    return () => night.removeEventListener("change", draw);
  }, [codeColours, nightColours]);
  useEffect(() => {
    const root = document.documentElement;
    // The ring around what has the focus is for who walks with Tab, until the mouse is used again.
    const walk = (e: KeyboardEvent) => {
      if (e.key === "Tab" && !e.ctrlKey) root.dataset.tab = "";
    };
    const point = () => delete root.dataset.tab;
    const key = (e: KeyboardEvent) => press(e, now());
    // The two buttons at the side of a mouse.
    const side = (e: MouseEvent) => (e.button === 3 ? go("back") : e.button === 4 && go("forward"));
    // As everywhere in the system, a menu closes when another window comes to the front.
    const leave = () => document.querySelector<HTMLElement>(".menu:popover-open")?.hidePopover();
    addEventListener("keydown", walk, true);
    addEventListener("keydown", key);
    addEventListener("pointerdown", point, true);
    addEventListener("mouseup", side);
    addEventListener("blur", leave);
    return () => {
      removeEventListener("keydown", walk, true);
      removeEventListener("keydown", key);
      removeEventListener("pointerdown", point, true);
      removeEventListener("mouseup", side);
      removeEventListener("blur", leave);
    };
  }, []);
  // What was in the pane had the keyboard, and is gone.
  const pane = !!atHand(state)?.pane?.open;
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (!pane && at?.closest(".review")) document.getElementById("message")?.focus();
  }, [pane]);
  // Another program may have changed what a project brings along.
  const ready = !!state.fresh;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project brings other things along
  useEffect(() => {
    if (!ready) return;
    void countWaiting();
    addEventListener("focus", countWaiting);
    return () => removeEventListener("focus", countWaiting);
  }, [ready, state.project]);
  const page = useRef<HTMLElement>(null);
  const [narrow, watch] = useNarrow(page);
  useLayoutEffect(() => {
    fitSide();
    addEventListener("resize", fitSide);
    return () => removeEventListener("resize", fitSide);
  }, []);
  const awake = !!state.boot?.settings.awake && state.tasks.some((k) => k.thread.running);
  useEffect(() => window.studio.keepAwake(awake), [awake]);
  useOver(state.slim && state.aside);
  const listed = sideShown(state) && !state.slim;
  useShift(page, [listed, pane, narrow || atHand(state)?.pane?.wide, state.glance].join(), state.open);
  if (!state.boot) return null;
  // Before the first project there is nothing to list.
  const over = narrow || !!atHand(state)?.pane?.wide;
  const lies = !pane ? "" : narrow ? "covers narrow" : over ? "covers" : "";
  const side = sideShown(state) && furnished(state);
  const { slim } = state;
  return (
    <WordsContext value={words}>
      <ContextMenu />
      <Header state={state} />
      <div className={slim ? "body slim" : "body"}>
        <Motion on={side} kind="slide">
          <Sidebar state={state} />
        </Motion>
        {side && !slim && (
          <Edge
            parts=".corner, .body > .slide"
            name={t("侧栏宽度")}
            grows="right"
            size={state.boot.settings.sideWidth}
            least={SIDE.least}
            most={() => Math.min(SIDE.most, innerWidth - PAGE)}
            usual={SIDE.usual}
            done={(sideWidth) => save({ sideWidth })}
          />
        )}
        <main
          ref={watch}
          className={[side && !slim ? "" : "full", lies].join(" ").trim()}
          onPointerDownCapture={() => state.aside && set({ aside: false })}
        >
          <Stage state={state} over={over} />
          <CopiedNote />
          {!side && <GoneNote gone={state.gone} kind="float" />}
        </main>
      </div>
      <SettingsBox state={state} />
      {state.finding && <Find state={state} />}
    </WordsContext>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Fence>
      <App />
    </Fence>
  </StrictMode>,
);
void begin();
