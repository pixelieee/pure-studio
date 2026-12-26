// Projects and their tasks: the open ones first, then the saved ones. A row says only what needs saying.
import { Fragment, type ReactNode, useState } from "react";
import type { SessionMeta } from "../shared/protocol.ts";
import { useWords } from "./context.ts";
import { type Action, openMenu } from "./context-menu.tsx";
import { Sign } from "./crew.tsx";
import { Icon, IconButton, Spinner } from "./icons.tsx";
import { projectActions, savedActions, taskActions } from "./side-actions.ts";
import {
  addProject,
  archive,
  bringBack,
  find,
  newTask,
  openCrew,
  openSaved,
  openSettings,
  removeProject,
  restful,
  type State,
  show,
  type Task,
} from "./store.ts";
import { age } from "./words.ts";

/** Saved tasks shown before "Earlier" is asked for. */
const RECENT = 6;

export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** A task's row, with the button that archives it while the pointer is there. */
function Line({
  session,
  title,
  actions,
  children,
}: {
  session: string | null | undefined;
  title: string;
  actions: () => Action[];
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the row inside is the control; this only adds its menu
    <div className="line" title={title} onContextMenu={(e) => openMenu(e, actions())}>
      {children}
      {session && <IconButton name="archive" size={15} label={t("归档")} className="small" onClick={() => archive(session, title)} />}
    </div>
  );
}

function Open({ task, on, when, pinned = false }: { task: Task; on: boolean; when: string; pinned?: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <Line session={restful(task) ? task.state?.session : null} title={task.title} actions={() => taskActions(t, task, pinned)}>
      <button type="button" className="row" aria-current={on} onClick={() => show(task.id)}>
        <span className="cut">{task.title}</span>
        {task.thread.asks.length ? (
          <span className="wait">{t("待确认")}</span>
        ) : task.thread.running ? (
          <Spinner label={t("运行中")} />
        ) : (
          <>
            {when && <span className="age">{when}</span>}
            {task.unread && <span className="dot" />}
          </>
        )}
      </button>
    </Line>
  );
}

function Saved({ meta, project, now, pinned = false }: { meta: SessionMeta; project: string; now: number; pinned?: boolean }): ReactNode {
  const { t, lang } = useWords();
  return (
    <Line session={meta.id} title={meta.title} actions={() => savedActions(t, meta, project, pinned)}>
      <button type="button" className="row" onClick={() => void openSaved(meta, project)}>
        <span className="cut">{meta.title}</span>
        <span className="age">{age(meta.updated, now, lang)}</span>
      </button>
    </Line>
  );
}

/** Tasks of any project that the user wants at hand. */
function Pinned({ state, now }: { state: State; now: number }): ReactNode {
  const { t, lang } = useWords();
  const { pinned, archived, projects } = state.boot!.settings;
  const rows = pinned.flatMap((id) => {
    const project = projects.find((p) => state.saved[p]?.some((s) => s.id === id));
    const meta = project && state.saved[project]!.find((s) => s.id === id);
    const task = state.tasks.find((k) => k.state?.session === id);
    if (task) return [<Open key={id} task={task} on={state.open === task.id} when={meta ? age(meta.updated, now, lang) : ""} pinned />];
    return meta && !archived.includes(id) ? [<Saved key={id} meta={meta} project={project} now={now} pinned />] : [];
  });
  return rows.length ? (
    <section>
      <div className="group">{t("置顶")}</div>
      {rows}
    </section>
  ) : null;
}

/** The workers of a task, under it while they are news: as long as it runs, and while it is in front. */
function Crewmates({ task, picked }: { task: Task; picked: string | null }): ReactNode {
  return (
    <div className="mates">
      {task.swarm.workers.map((w) => (
        <button key={w.name} type="button" className="row" aria-current={picked === w.name} onClick={() => openCrew(task.id, w.name)}>
          <span className="cut">{w.name}</span>
          <Sign state={w.state} />
        </button>
      ))}
    </div>
  );
}

function Project({ state, path, now }: { state: State; path: string; now: number }): ReactNode {
  const { t, lang } = useWords();
  const [all, setAll] = useState(false);
  const pinned = new Set(state.boot!.settings.pinned);
  const mine = state.tasks.filter((k) => k.project === path);
  const shown = new Set(mine.map((k) => k.state?.session));
  const open = mine.filter((k) => !pinned.has(k.state?.session ?? ""));
  const away = new Set(state.boot!.settings.archived);
  const listed = state.saved[path] ?? [];
  const when = (session?: string | null) => {
    const meta = session && listed.find((s) => s.id === session);
    return meta ? age(meta.updated, now, lang) : "";
  };
  const saved = listed.filter((s: SessionMeta) => !shown.has(s.id) && !away.has(s.id) && !pinned.has(s.id));
  return (
    <section>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a title with a menu; its buttons are inside */}
      <div className="project" title={path} onContextMenu={(e) => openMenu(e, projectActions(t, path))}>
        <Icon name="folder" size={15} />
        <span className="cut">{baseName(path)}</span>
        <IconButton name="x" size={13} label={t("移除项目（文件不动）")} className="small" onClick={() => removeProject(path)} />
        <IconButton name="plus" size={14} label={t("新任务")} className="small" onClick={() => newTask(path)} />
      </div>
      {open.toReversed().map((k) => (
        <Fragment key={k.id}>
          <Open task={k} on={state.open === k.id} when={when(k.state?.session)} />
          {k.swarm.workers.length > 0 && !k.swarm.over && (k.thread.running || state.open === k.id) && (
            <Crewmates task={k} picked={state.open === k.id ? state.crew : null} />
          )}
        </Fragment>
      ))}
      {(all ? saved : saved.slice(0, RECENT)).map((s) => (
        <Saved key={s.id} meta={s} project={path} now={now} />
      ))}
      {!all && saved.length > RECENT && (
        <button type="button" className="row faint" onClick={() => setAll(true)}>
          {t("旧任务")} {saved.length - RECENT}
        </button>
      )}
    </section>
  );
}

export function Sidebar({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const now = Date.now();
  return (
    <nav aria-label={t("任务")}>
      <div>
        <button type="button" className="row strong" aria-current={!state.open} onClick={() => newTask()}>
          <Icon name="plus" />
          <span className="cut">{t("新任务")}</span>
          <kbd>Ctrl N</kbd>
        </button>
        <button type="button" className="row strong" onClick={find}>
          <Icon name="find" />
          <span className="cut">{t("搜索")}</span>
          <kbd>Ctrl K</kbd>
        </button>
      </div>
      <div className="projects scroll">
        <Pinned state={state} now={now} />
        <div className="group">
          {t("项目")}
          <IconButton name="plus" size={15} label={t("添加项目")} onClick={() => void addProject()} />
        </div>
        {state.boot!.settings.projects.map((p) => (
          <Project key={p} state={state} path={p} now={now} />
        ))}
      </div>
      {state.gone && (
        <div className="gone" role="status">
          <span className="cut">
            {t("已归档")} · {state.gone.title}
          </span>
          <button type="button" onClick={() => bringBack(state.gone!.session)}>
            {t("撤销")}
          </button>
        </div>
      )}
      <button type="button" className="row strong" onClick={() => openSettings()}>
        <Icon name="gear" />
        {t("设置")}
      </button>
    </nav>
  );
}
