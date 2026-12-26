// The window: title bar, sidebar, the task in front, and the review pane beside it.
import { Activity, type ReactNode, StrictMode, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Composer } from "./compose/composer.tsx";
import { useWords, WordsContext } from "./context.ts";
import { Visit } from "./crew/visit.tsx";
import { Find } from "./find.tsx";
import { press } from "./keys.ts";
import { SidePane } from "./pane/pane.tsx";
import { ContextMenu } from "./parts/context-menu.tsx";
import { Icon, IconButton, type IconName, Spinner } from "./parts/icons.tsx";
import { Entry, Menu } from "./parts/menu.tsx";
import { Motion } from "./parts/motion.tsx";
import { Count, total } from "./review/review.tsx";
import { SettingsNav } from "./settings/nav.tsx";
import { Welcome } from "./settings/services.tsx";
import { Settings } from "./settings/settings.tsx";
import { baseName, Sidebar } from "./side/sidebar.tsx";
import { Sea } from "./start/word.tsx";
import { type } from "./state/messages.ts";
import { begin } from "./state/news.ts";
import { front, now, restful, type State, type Task, useStore } from "./state/state.ts";
import { addProject, archive, doneNaming, newTask, rename, startNaming } from "./state/tasks.ts";
import { canGo, find, go, openWorker, togglePane, toggleSide } from "./state/view.ts";
import { Asks } from "./talk/asks.tsx";
import { Checklist } from "./talk/checklist.tsx";
import { Talk } from "./talk/talk.tsx";
import { langOf, translator, type Word } from "./words.ts";

/** The name of the task in front, with what can be done to the whole task. */
function Title({ task, naming }: { task: Task; naming: boolean }): ReactNode {
  const { t } = useWords();
  const session = task.state?.session;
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
  // An unsaved task has no name of its own yet, and nothing to put away.
  if (!session) return <span className="cut">{task.title}</span>;
  return (
    <Menu label={t("任务")} text={<span className="cut">{task.title}</span>} className="title">
      {(close) => (
        <>
          <Entry
            name={t("改名")}
            on={false}
            pick={() => {
              close();
              startNaming(task.id);
            }}
          />
          {restful(task) && <Entry name={t("归档")} on={false} pick={() => archive(session, task.title)} />}
        </>
      )}
    </Menu>
  );
}

function Header({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const task = front(state);
  const tools = !!state.boot?.settings.projects.length && !needsKey(state);
  return (
    <header className={state.boot?.platform === "darwin" ? "mac" : ""}>
      <div className={state.side || state.settings ? "corner wide" : "corner"}>
        {tools && (
          <>
            <IconButton name="side" label={t("侧栏（Ctrl+B）")} off={!!state.settings} onClick={toggleSide} />
            <IconButton name="left" label={t("后退（Alt+←）")} off={!canGo(state, "back")} onClick={() => go("back")} />
            <IconButton name="forth" label={t("前进（Alt+→）")} off={!canGo(state, "forward")} onClick={() => go("forward")} />
            <span className="fill" />
            {!state.side && !state.settings && <IconButton name="plus" label={t("新任务")} onClick={() => newTask()} />}
            <IconButton name="find" label={t("搜索（Ctrl+K）")} onClick={find} />
          </>
        )}
      </div>
      {state.settings && <span>{t("设置")}</span>}
      {task && !state.settings && (
        <>
          <span className="crumb">{baseName(task.project)}</span>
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
          <span className="fill" />
          <button
            type="button"
            className="round changes"
            aria-label={t("右侧栏")}
            title={t("右侧栏")}
            aria-pressed={!!state.tab}
            onClick={togglePane}
          >
            {!!task.files?.length && <Count {...total(task.files)} />}
            <Icon name="right" />
          </button>
        </>
      )}
    </header>
  );
}

/** Nothing can be asked before there is a service to ask. */
const needsKey = (s: State): boolean => !!s.fresh && !s.fresh.provider;

/** Ways to begin. A click writes one into the message box; it is not sent. */
const IDEAS: [Word, IconName][] = [
  ["带我看懂这个项目", "book"],
  ["审查还没提交的改动", "eye"],
  ["找一个不稳定的测试，查清原因", "find"],
];

function Fresh({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const projects = state.boot?.settings.projects ?? [];
  // Until the agent has said whether it has a key, the first window shows neither question.
  if (!projects.length && !state.asked) return null;
  if (!projects.length)
    return (
      <div className="fresh">
        <img src="icon.svg" alt="" width="96" height="96" />
        <h1>Pure Studio</h1>
        <p>{t("打开一个文件夹就能开始。")}</p>
        <button type="button" className="main" onClick={() => void addProject()}>
          {t("打开文件夹")}
        </button>
      </div>
    );
  return (
    <div className="fresh begin">
      <h1 className="unseen">{t("接下来做什么")}</h1>
      <Sea />
      <div className="ideas">
        {IDEAS.map(([idea, icon]) => (
          <button
            key={idea}
            type="button"
            onClick={() => {
              type(t(idea));
              document.getElementById("message")?.focus();
            }}
          >
            <Icon name={icon} />
            {t(idea)}
          </button>
        ))}
      </div>
      <div className="frame">
        <div className="where">
          <Menu label={t("项目")} text={baseName(state.project ?? "")} icon="folder">
            {(close) => (
              <>
                {projects.map((p) => (
                  <Entry
                    key={p}
                    name={baseName(p)}
                    note={p}
                    on={p === state.project}
                    pick={() => {
                      close();
                      newTask(p);
                    }}
                  />
                ))}
                <Entry
                  name={t("打开文件夹")}
                  on={false}
                  pick={() => {
                    close();
                    void addProject();
                  }}
                />
              </>
            )}
          </Menu>
        </div>
        <Composer state={state} />
      </div>
    </div>
  );
}

function Stage({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const task = front(state);
  if (state.boot?.problem)
    return (
      <div className="fresh">
        <h1>{t("无法启动")}</h1>
        <p>{state.boot.problem}</p>
      </div>
    );
  if (state.settings) return <Settings state={state} page={state.settings} />;
  if (state.opening)
    return (
      <div className="opening">
        <Spinner label={t("正在打开")} />
      </div>
    );
  if (!task) return needsKey(state) ? <Welcome /> : <Fresh state={state} />;
  return (
    <>
      <section className="front" aria-label={state.worker || task.title}>
        {/* It stays while a worker is looked at, so that the reader comes back to the same place. */}
        <Activity key={task.id} mode={state.worker ? "hidden" : "visible"}>
          <Talk thread={task.thread} unfold={!!state.boot?.settings.unfold} />
        </Activity>
        {state.worker ? (
          <Visit key={`${task.id}/${state.worker}`} state={state} task={task} name={state.worker} />
        ) : (
          <div className="foot">
            <Asks task={task} />
            <Checklist key={task.id} todos={task.thread.todos} running={task.thread.running} />
            <Composer state={state} />
          </div>
        )}
      </section>
      <Motion on={!!state.tab} kind="slide">
        {state.tab && <SidePane state={state} tab={state.tab} task={task} />}
      </Motion>
    </>
  );
}

function App(): ReactNode {
  const state = useStore();
  const lang = langOf(state.boot);
  const words = useMemo(() => ({ t: translator(lang), lang }) as const, [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    const root = document.documentElement;
    // The ring around what has the focus is for who walks with Tab, until the mouse is used again.
    const walk = (e: KeyboardEvent) => {
      if (e.key === "Tab") root.dataset.tab = "";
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
  const awake = !!state.boot?.settings.awake && state.tasks.some((k) => k.thread.running);
  useEffect(() => window.studio.keepAwake(awake), [awake]);
  if (!state.boot) return null;
  // Before the first project there is nothing to list.
  const side = !!state.settings || (state.side && state.boot.settings.projects.length > 0 && !needsKey(state));
  return (
    <WordsContext value={words}>
      <ContextMenu />
      <Header state={state} />
      <div className="body">
        <Motion on={side} kind="slide">
          {state.settings ? <SettingsNav page={state.settings} config={!!state.config} /> : <Sidebar state={state} />}
        </Motion>
        <main className={side ? "" : "full"}>
          <Stage state={state} />
        </main>
      </div>
      {state.finding && <Find state={state} />}
    </WordsContext>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void begin();
