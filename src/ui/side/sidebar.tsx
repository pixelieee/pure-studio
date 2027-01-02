// Pinned tasks, tasks with something going on, and the projects with theirs (side-order.ts says what stands where).
// A row says only what needs saying.
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import type { SessionMeta } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Sign } from "../crew/worker.tsx";
import { chordFor, keysOf } from "../keys.ts";
import { type Action, openMenu } from "../parts/context-menu.tsx";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { expect } from "../state/agents/processes.ts";
import { save } from "../state/settings.ts";
import { restful, type State, type Task } from "../state/state.ts";
import { usedAt } from "../state/tasks/last-used.ts";
import { addProject, archive, fold, newTask, openSaved, show } from "../state/tasks/tasks.ts";
import { openWorker } from "../state/tasks/workers.ts";
import { openSettings } from "../state/view.ts";
import { age, showMore } from "../words.ts";
import { useGlide } from "./glide.ts";
import { GoneNote } from "./gone.tsx";
import { usePeek } from "./peek.tsx";
import { ProjectName, useProjectName } from "./project-name.tsx";
import { projectActions, taskActions } from "./side-actions.ts";
import { ALL, arrange, foremost, pinnedOf, type Row, type Spot, twinsIn } from "./side-order.ts";
import { useOneStop, walk } from "./walk.ts";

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
  const { on, card } = usePeek(title, useProjectName(project), stands);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the row inside is the control; this only adds its menu
    <div className="line" {...on} onContextMenu={(e) => openMenu(e, actions)}>
      {children}
      {card}
      {session && <IconButton name="archive" size={15} label={t("归档")} className="small" onClick={() => archive(session, title)} />}
      <IconButton name="more" size={15} label={t("更多")} className="small" onClick={(e) => openMenu(e, actions)} />
    </div>
  );
}

const Home = ({ project }: { project: string }): ReactNode => <div className="home cut">{useProjectName(project)}</div>;

/** Rows above the projects: those of several stand together under the name of each, so that a title has the whole row. */
function ByProject<R extends { project: string }>({
  rows,
  draw,
}: {
  rows: readonly R[];
  draw: (rows: readonly R[]) => ReactNode;
}): ReactNode {
  const homes = [...new Set(rows.map((r) => r.project))];
  return homes.map((home) => (
    <div key={home}>
      {homes.length > 1 && <Home project={home} />}
      {draw(rows.filter((r) => r.project === home))}
    </div>
  ));
}

/** How the last work of a task ended, while its row still stands with those that run. */
const ending = (task: Task): "失败" | "已停止" | "完成" | null => {
  const last = task.thread.items.findLast((i) => i.kind === "user" || i.kind === "note" || i.kind === "end");
  const note = task.thread.items.findLast((i) => i.kind === "user" || i.kind === "note");
  if (last?.kind !== "end" && last?.kind !== "note") return null;
  return note?.kind !== "note" ? "完成" : note.tone === "bad" ? "失败" : note.note === "interrupted" ? "已停止" : "完成";
};

/** The project of a task, where another one has the same title. */
const Whose = ({ project }: { project: string }): ReactNode => <span className="whose cut">{useProjectName(project)}</span>;

/** `up`: it stands with those that run. `twin`: a task of another project in the list has its title. */
function Open({
  task,
  meta,
  now,
  on,
  up = false,
  twin = false,
}: {
  task: Task;
  meta: SessionMeta | undefined;
  now: number;
  on: boolean;
  up?: boolean;
  twin?: boolean;
}): ReactNode {
  const { t, lang } = useWords();
  // What failed says so until one goes on with it, wherever its row stands.
  const end = ending(task);
  const ended = up || end === "失败" ? end : null;
  const used = usedAt(task.thread, meta);
  const when = ended ? t(ended) : used ? age(used, now, lang) : "";
  const stands = task.thread.asks.length ? t("待确认") : task.thread.running ? t("运行中") : when;
  return (
    <Line
      session={restful(task) ? task.state?.session : null}
      title={task.title}
      project={task.project}
      stands={stands}
      actions={() => taskActions(t, task.project, task.id)}
    >
      <button type="button" className="row" aria-current={on} onClick={() => show(task.id)}>
        <span className="cut">{task.title}</span>
        {twin && <Whose project={task.project} />}
        <span className="tail">
          {task.thread.asks.length ? (
            <span className="wait">{t("待确认")}</span>
          ) : task.thread.running ? (
            <Spinner label={t("运行中")} />
          ) : (
            <>
              {when && <span className={ended === "失败" ? "age bad" : "age"}>{when}</span>}
              {task.unread && <span className="dot" />}
            </>
          )}
        </span>
      </button>
    </Line>
  );
}

/** So long the pointer is on a row before its conversation is expected to be opened. */
const POINTED_MS = 90;

function Saved({
  meta,
  project,
  now,
  on,
  twin = false,
}: {
  meta: SessionMeta;
  project: string;
  now: number;
  /** It is on its way to the front. */
  on: boolean;
  twin?: boolean;
}): ReactNode {
  const { t, lang } = useWords();
  const coming = useRef(0);
  return (
    <Line
      session={meta.id}
      title={meta.title}
      project={project}
      stands={age(meta.updated, now, lang)}
      actions={() => taskActions(t, project, meta)}
    >
      <button
        type="button"
        className="row"
        aria-current={on}
        onPointerEnter={() => {
          coming.current = window.setTimeout(expect, POINTED_MS, project);
        }}
        onPointerLeave={() => clearTimeout(coming.current)}
        onClick={() => void openSaved(meta, project)}
      >
        <span className="cut">{meta.title}</span>
        {twin && <Whose project={project} />}
        <span className="tail age">{age(meta.updated, now, lang)}</span>
      </button>
    </Line>
  );
}

/** Tasks of any project that the user wants at hand. */
function Pinned({ state, now }: { state: State; now: number }): ReactNode {
  const { t } = useWords();
  const pinned = pinnedOf(state);
  const draw = (rows: readonly Spot[]) =>
    rows.map(({ project, task, meta }) =>
      task ? (
        <Open key={task.state!.session} task={task} meta={meta} now={now} on={state.open === task.id} />
      ) : (
        <Saved key={meta!.id} meta={meta!} project={project} now={now} on={state.opening === meta!.id} />
      ),
    );
  return pinned.length ? (
    <section className="flat">
      <div className="group">{t("已置顶")}</div>
      <ByProject rows={pinned} draw={draw} />
    </section>
  ) : null;
}

/** The workers of a task, under it while they are news (side-order.ts). */
function Crewmates({ task, count, picked }: { task: Task; count: number; picked: string }): ReactNode {
  const { t, lang } = useWords();
  const [all, setAll] = useState(false);
  /** Those that stood here when the pointer came: none changes under it. */
  const [held, setHeld] = useState<ReadonlySet<string> | null>(null);
  const workers = task.swarm.workers.slice(0, count);
  const first = foremost(workers, picked);
  const here = first && (held ?? first);
  return (
    <div className="mates" onPointerEnter={() => setHeld(first)} onPointerLeave={() => setHeld(null)}>
      {workers.map((w) => (
        <Motion key={w.name} on={!here || all || here.has(w.name)} kind="grow">
          <button type="button" className="row" aria-current={picked === w.name} onClick={() => openWorker(task.id, w.name)}>
            <span className="cut">{w.name}</span>
            <Sign state={w.state} />
          </button>
        </Motion>
      ))}
      {here && (
        <button type="button" className="row faint" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("收起") : showMore(workers.length - here.size, lang)}
        </button>
      )}
    </div>
  );
}

/** `all`: the older ones too. */
function Rows({
  rows,
  state,
  now,
  all,
  up = false,
  twins,
}: {
  rows: readonly Row[];
  state: State;
  now: number;
  all: boolean;
  up?: boolean;
  twins?: ReadonlySet<string>;
}): ReactNode {
  return rows.map(({ key, project, task, meta, crew, old }) => (
    <div key={key} data-glide={key}>
      <Motion on={all || !old} kind="grow">
        {task ? (
          <Open task={task} meta={meta} now={now} on={state.open === task.id && !(state.worker && crew)} up={up} twin={twins?.has(key)} />
        ) : (
          <Saved meta={meta!} project={project} now={now} on={state.opening === meta!.id} twin={twins?.has(key)} />
        )}
        {task && crew > 0 && <Crewmates task={task} count={crew} picked={state.open === task.id ? state.worker : ""} />}
      </Motion>
    </div>
  ));
}

/** The tasks of a project, or of all of them, with the older ones behind a button. */
function List({ state, path, rows, now }: { state: State; path: string; rows: readonly Row[]; now: number }): ReactNode {
  const { t, lang } = useWords();
  const [all, setAll] = useState(false);
  const old = rows.filter((r) => r.old).length;
  return (
    <>
      <Rows rows={rows} state={state} now={now} all={all} twins={twinsIn(rows)} />
      {old > 0 && (
        <button type="button" className="row faint" aria-expanded={all} data-glide={`${path}/old`} onClick={() => setAll(!all)}>
          {all ? t("收起") : showMore(old, lang)}
        </button>
      )}
    </>
  );
}

function Project({ state, path, rows, now }: { state: State; path: string; rows: readonly Row[]; now: number }): ReactNode {
  const { t } = useWords();
  const folded = state.boot!.settings.folded.includes(path);
  const more = (e: MouseEvent<HTMLElement>) => openMenu(e, () => projectActions(t, path));
  return (
    <section>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a title with a menu; its buttons are inside */}
      <div className="project" title={path} data-glide={path} onContextMenu={more}>
        <button type="button" className="folder" aria-expanded={!folded} onClick={() => fold(path)}>
          <Icon name={folded ? "folder" : "folderOpen"} size={16} />
          <Icon name="down" size={16} />
          <ProjectName path={path} />
        </button>
        <IconButton name="more" size={15} label={t("更多")} className="small" onClick={more} />
        <IconButton name="plus" size={15} label={t("新任务")} className="small" onClick={() => newTask(path)} />
      </div>
      <Motion on={!folded} kind="grow">
        <List state={state} path={path} rows={rows} now={now} />
      </Motion>
    </section>
  );
}

export function Sidebar({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const now = Date.now();
  const { sideBy, projects: paths } = state.boot!.settings;
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { active, projects } = arrange(state, held);
  const places = [active, ...Object.values(projects)].map((rows) => rows.flatMap((r) => (r.old ? [] : [r.key, r.crew])).join());
  useGlide(box, places.join("|"));
  useOneStop(box);
  const arranging = (): Action[] => [
    { name: t("按项目分组"), on: sideBy === "project", pick: () => save({ sideBy: "project" }) },
    { name: t("按时间排列"), on: sideBy === "time", pick: () => save({ sideBy: "time" }) },
    null,
    { name: t("已归档"), pick: () => openSettings("archived") },
  ];
  return (
    <nav aria-label={t("任务")}>
      <div>
        <button type="button" className="row strong makes" aria-current={!state.open && !state.opening} onClick={() => newTask()}>
          <Icon name="plus" />
          <span className="cut">{t("新任务")}</span>
          {chordFor("新任务") && <kbd>{keysOf("新任务")}</kbd>}
        </button>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys walk between the buttons in it */}
      <div
        ref={box}
        className="projects scroll"
        onKeyDown={walk}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        <Pinned state={state} now={now} />
        {active.length > 0 && (
          <section className="flat">
            <div className="group">{t("进行中")}</div>
            <ByProject rows={active} draw={(rows) => <Rows rows={rows} state={state} now={now} all up />} />
          </section>
        )}
        <div className="group" data-glide="projects">
          {t(sideBy === "time" ? "最近" : "项目")}
          <span className="fill" />
          <IconButton name="sliders" size={15} label={t("整理侧栏")} onClick={(e) => openMenu(e, arranging)} />
          <IconButton name="folderPlus" size={15} label={t("添加项目")} onClick={() => void addProject()} />
        </div>
        {sideBy === "time" ? (
          <section className="flat">
            <List state={state} path={ALL} rows={projects[ALL]!} now={now} />
          </section>
        ) : (
          paths.map((p) => <Project key={p} state={state} path={p} rows={projects[p]!} now={now} />)
        )}
      </div>
      <div>
        <GoneNote gone={state.gone} kind="grow" />
        <button type="button" className="row strong" onClick={() => openSettings()}>
          <Icon name="gear" />
          {t("设置")}
          <span className="fill" />
          {state.waiting.servers + state.waiting.hooks > 0 && <span className="dot due" title={t("待批准")} />}
        </button>
      </div>
    </nav>
  );
}
