// The window: title bar, sidebar, the task in front, and the review pane beside it.
import { type ReactNode, StrictMode, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Asks } from "./asks.tsx";
import { Checklist } from "./checklist.tsx";
import { Composer } from "./composer.tsx";
import { useWords, WordsContext } from "./context.ts";
import { ContextMenu } from "./context-menu.tsx";
import { Crew } from "./crew.tsx";
import { Find } from "./find.tsx";
import { Icon, IconButton, type IconName } from "./icons.tsx";
import { press } from "./keys.ts";
import { Entry, Menu } from "./menu.tsx";
import { Motion } from "./motion.tsx";
import { Count, Review, total } from "./review.tsx";
import { Welcome } from "./services.tsx";
import { Settings, SettingsNav } from "./settings.tsx";
import { baseName, Sidebar } from "./sidebar.tsx";
import {
  addProject,
  archive,
  begin,
  doneNaming,
  front,
  newTask,
  now,
  openCrew,
  rename,
  restful,
  review,
  type State,
  startNaming,
  type Task,
  toggleSide,
  type,
  useStore,
} from "./store.ts";
import { Talk } from "./talk.tsx";
import { translator, type Word } from "./words.ts";

/** The name of the task in front, with what can be done to the whole task. */
function Title({ task, naming }: { task: Task; naming: boolean }): ReactNode {
  const { t } = useWords();
  const session = task.state?.session;
  if (naming)
    return (
      <input
        className="name"
        aria-label={t("任务的名字")}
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
  const tools = !!state.boot?.settings.projects.length && !state.settings;
  return (
    <header className={state.boot?.platform === "darwin" ? "mac" : ""}>
      <div className={state.side || state.settings ? "corner wide" : "corner"}>
        {(state.side || state.settings) && (
          <div className="brand">
            <img src="icon.svg" alt="" width="22" height="22" />
            <span className="cut">Pure Studio</span>
          </div>
        )}
        {tools && <IconButton name="side" label={t("侧栏（Ctrl+B）")} onClick={toggleSide} />}
        {!state.side && tools && <IconButton name="plus" label={t("新任务")} onClick={() => newTask()} />}
      </div>
      {state.settings && <span>{t("设置")}</span>}
      {task && !state.settings && (
        <>
          <span className="crumb">{baseName(task.project)}</span>
          <span className="crumb thin">/</span>
          <Title key={task.id} task={task} naming={state.naming === task.id} />
          <span className="fill" />
          {state.crew === null && !state.review && task.swarm.workers.length > 0 && (
            <button type="button" className="round changes" aria-label={t("协作")} title={t("协作")} onClick={() => openCrew(task.id)}>
              <Icon name="crew" />
            </button>
          )}
          {state.crew === null && !state.review && (
            <button type="button" className="round changes" aria-label={t("查看改动")} title={t("查看改动")} onClick={() => void review()}>
              {!!task.files?.length && <Count {...total(task.files)} />}
              <Icon name="right" />
            </button>
          )}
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
      <h1>{t("接下来做什么")}</h1>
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
    </div>
  );
}

function Stage({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const task = front(state);
  if (state.boot?.problem)
    return (
      <div className="fresh">
        <h1>{t("启动不了")}</h1>
        <p>{state.boot.problem}</p>
      </div>
    );
  if (state.settings) return <Settings state={state} page={state.settings} />;
  if (!task) return needsKey(state) ? <Welcome /> : <Fresh state={state} />;
  return (
    <>
      <section className="front" aria-label={task.title}>
        <Talk key={task.id} thread={task.thread} />
        <div className="foot">
          <Asks task={task} />
          <Checklist key={task.id} todos={task.thread.todos} running={task.thread.running} />
          <Composer state={state} />
        </div>
      </section>
      <Motion on={!!state.review || state.crew !== null} kind="slide">
        {state.crew !== null ? (
          <Crew key={task.id} task={task} picked={state.crew} />
        ) : (
          state.review && <Review pane={state.review} both={!!task.files} task={task} />
        )}
      </Motion>
    </>
  );
}

function App(): ReactNode {
  const state = useStore();
  const { settings, locale } = state.boot ?? {};
  const lang = settings?.lang === "zh" || settings?.lang === "en" ? settings.lang : (locale ?? "zh").startsWith("zh") ? "zh" : "en";
  const words = useMemo(() => ({ t: translator(lang), lang }) as const, [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => press(e, now());
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  if (!state.boot) return null;
  // Before the first project there is nothing to list.
  const side = !!state.settings || (state.side && state.boot.settings.projects.length > 0 && !needsKey(state));
  return (
    <WordsContext value={words}>
      <ContextMenu />
      <Header state={state} />
      <div className="body">
        <Motion on={side} kind="slide">
          {state.settings ? <SettingsNav page={state.settings} /> : <Sidebar state={state} />}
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
