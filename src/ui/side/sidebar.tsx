// Pinned tasks, tasks with something going on, and the projects with theirs (side-order.ts says what stands where).
// A row says only what needs saying.
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import type { SessionMeta } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Sign } from "../crew/worker.tsx";
import { type Action, openMenu } from "../parts/context-menu.tsx";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { restful, type State, type Task } from "../state/state.ts";
import { addProject, archive, bringBack, fold, idle, newTask, openSaved, show } from "../state/tasks.ts";
import { openSettings, openWorker } from "../state/view.ts";
import { age, showMore } from "../words.ts";
import { useGlide } from "./glide.ts";
import { usePeek } from "./peek.tsx";
import { projectActions, savedActions, taskActions } from "./side-actions.ts";
import { type Order, order, type Row } from "./side-order.ts";

export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** A task's row. While the pointer is there its buttons take the place of its age or sign. */
function Line({
  session,
  title,
  project,
  stands,
  actions,
  children,
}: {
  session: string | null | undefined;
  title: string;
  project: string;
  stands: string;
  actions: () => Action[];
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const { on, card } = usePeek(title, baseName(project), stands);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the row inside is the control; this only adds its menu
    <div className="line" {...on} onContextMenu={(e) => openMenu(e, actions())}>
      {children}
      {card}
      {session && <IconButton name="archive" size={15} label={t("归档")} className="small" onClick={() => archive(session, title)} />}
      <IconButton name="more" size={15} label={t("更多")} className="small" onClick={(e) => openMenu(e, actions())} />
    </div>
  );
}

function Open({ task, on, when, pinned = false }: { task: Task; on: boolean; when: string; pinned?: boolean }): ReactNode {
  const { t } = useWords();
  const stands = task.thread.asks.length ? t("待确认") : task.thread.running ? t("运行中") : when;
  return (
    <Line
      session={restful(task) ? task.state?.session : null}
      title={task.title}
      project={task.project}
      stands={stands}
      actions={() => taskActions(t, task, pinned)}
    >
      <button type="button" className="row" aria-current={on} onClick={() => show(task.id)}>
        <span className="cut">{task.title}</span>
        <span className="tail">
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
        </span>
      </button>
    </Line>
  );
}

function Saved({
  meta,
  project,
  now,
  on,
  pinned = false,
}: {
  meta: SessionMeta;
  project: string;
  now: number;
  /** It is on its way to the front. */
  on: boolean;
  pinned?: boolean;
}): ReactNode {
  const { t, lang } = useWords();
  return (
    <Line
      session={meta.id}
      title={meta.title}
      project={project}
      stands={age(meta.updated, now, lang)}
      actions={() => savedActions(t, meta, project, pinned)}
    >
      <button type="button" className="row" aria-current={on} onClick={() => void openSaved(meta, project)}>
        <span className="cut">{meta.title}</span>
        <span className="tail age">{age(meta.updated, now, lang)}</span>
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
    if (task)
      return [
        <Open key={id} task={task} on={state.open === task.id && !state.worker} when={meta ? age(meta.updated, now, lang) : ""} pinned />,
      ];
    return meta && !archived.includes(id)
      ? [<Saved key={id} meta={meta} project={project} now={now} on={state.opening === id} pinned />]
      : [];
  });
  return rows.length ? (
    <section>
      <div className="group">{t("已置顶")}</div>
      {rows}
    </section>
  ) : null;
}

/** The workers of a task, under it while they are news: as long as it runs, and while it is in front. */
function Crewmates({ task, count, picked }: { task: Task; count: number; picked: string }): ReactNode {
  return (
    <div className="mates">
      {task.swarm.workers.slice(0, count).map((w) => (
        <button key={w.name} type="button" className="row" aria-current={picked === w.name} onClick={() => openWorker(task.id, w.name)}>
          <span className="cut">{w.name}</span>
          <Sign state={w.state} />
        </button>
      ))}
    </div>
  );
}

/** `all`: the older ones too. */
function Rows({ rows, state, now, all }: { rows: readonly Row[]; state: State; now: number; all: boolean }): ReactNode {
  const { lang } = useWords();
  return rows.map(({ key, project, task, meta, crew, old }) => (
    <div key={key} data-glide={key}>
      <Motion on={all || !old} kind="grow">
        {task ? (
          <Open task={task} on={state.open === task.id && !state.worker} when={meta ? age(meta.updated, now, lang) : ""} />
        ) : (
          <Saved meta={meta!} project={project} now={now} on={state.opening === meta!.id} />
        )}
        {task && crew > 0 && <Crewmates task={task} count={crew} picked={state.open === task.id ? state.worker : ""} />}
      </Motion>
    </div>
  ));
}

function Project({ state, path, rows, now }: { state: State; path: string; rows: readonly Row[]; now: number }): ReactNode {
  const { t, lang } = useWords();
  const [all, setAll] = useState(false);
  const old = rows.filter((r) => r.old).length;
  const free = idle(state, path);
  const folded = state.boot!.settings.folded.includes(path);
  const more = (e: MouseEvent<HTMLElement>) => openMenu(e, projectActions(t, path, free));
  return (
    <section>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a title with a menu; its buttons are inside */}
      <div className="project" title={path} data-glide={path} onContextMenu={more}>
        <button type="button" className="folder" aria-expanded={!folded} onClick={() => fold(path)}>
          <Icon name="folder" size={16} />
          <Icon name="down" size={16} />
          <span className="cut">{baseName(path)}</span>
        </button>
        <IconButton name="more" size={15} label={t("更多")} className="small" onClick={more} />
        <IconButton name="plus" size={15} label={t("新任务")} className="small" onClick={() => newTask(path)} />
      </div>
      <Motion on={!folded} kind="grow">
        <Rows rows={rows} state={state} now={now} all={all} />
        {old > 0 && (
          <button type="button" className="row faint" aria-expanded={all} data-glide={`${path}/old`} onClick={() => setAll(!all)}>
            {all ? t("收起") : showMore(old, lang)}
          </button>
        )}
      </Motion>
    </section>
  );
}

export function Sidebar({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const now = Date.now();
  const [held, setHeld] = useState(false);
  const last = useRef<Order | null>(null);
  const box = useRef<HTMLDivElement>(null);
  last.current = order(state, last.current, held);
  const { active, projects } = last.current;
  const places = [active, ...Object.values(projects)].map((rows) => rows.flatMap((r) => (r.old ? [] : [r.key, r.crew])).join());
  useGlide(box, places.join("|"));
  return (
    <nav aria-label={t("任务")}>
      <div>
        <button type="button" className="row strong" onClick={() => newTask()}>
          <Icon name="plus" />
          <span className="cut">{t("新任务")}</span>
          <kbd>Ctrl N</kbd>
        </button>
      </div>
      <div ref={box} className="projects scroll" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
        <Pinned state={state} now={now} />
        {active.length > 0 && (
          <section>
            <div className="group">{t("进行中")}</div>
            <Rows rows={active} state={state} now={now} all />
          </section>
        )}
        <div className="group" data-glide="projects">
          {t("项目")}
          <IconButton name="plus" size={15} label={t("添加项目")} onClick={() => void addProject()} />
        </div>
        {state.boot!.settings.projects.map((p) => (
          <Project key={p} state={state} path={p} rows={projects[p]!} now={now} />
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
