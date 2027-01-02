// What a task stands on and has brought about: where it works, what it made, what it changed, and what still runs. A
// part with nothing in it is not there. It belongs to the conversation: a column at its right while no pane is open and
// there is room for one, which stays until it is not wanted, else a card over its corner.
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { busy } from "../crew/swarm.ts";
import { doing } from "../crew/worker.tsx";
import { hintOf } from "../keys.ts";
import { Kind } from "../pane/file-name.tsx";
import { PaneIcon } from "../pane/pane-icons.tsx";
import type { Tab } from "../pane/tabs.ts";
import { copyAndSay } from "../parts/copied.tsx";
import { Icon } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Motion } from "../parts/motion.tsx";
import { baseName } from "../parts/path.ts";
import { Count, total } from "../review/count.tsx";
import { useProjectName } from "../side/project-name.tsx";
import { BranchChoices } from "../start/branch.tsx";
import { drawnOf, loadBoard, openBoard } from "../state/board.ts";
import { save } from "../state/settings.ts";
import { type State, set, type Task } from "../state/state.ts";
import { callOf, stopCommand } from "../state/tasks/background-commands.ts";
import { openWorker, stopWorker } from "../state/tasks/workers.ts";
import { count, openCommand, openFile, openSettings, review, turnTab } from "../state/view.ts";
import { duration, pagesOf } from "../words.ts";
import { type About, useAbout } from "./about.ts";
import { FolderMenu } from "./folder-menu.tsx";
import { isPicture, Thumbnail } from "./thumb.tsx";
import { useWritten } from "./written.ts";

/** Files shown before the user asks for the rest. */
const MOST = 5;

type Terminal = Extract<Tab, { kind: "terminal" }>;

/** One thing of a part: a click does what is obvious for it, or opens its `menu`. `end` stops it, where it runs. */
function Row({
  icon,
  name,
  note,
  hint,
  open,
  menu,
  end,
}: {
  icon: ReactNode;
  name: string;
  note?: ReactNode;
  hint?: string;
  open?: () => void;
  menu?: (close: () => void) => ReactNode;
  end?: { label: string; stop: () => void };
}): ReactNode {
  const inside = (
    <>
      {icon}
      <span className="cut">{name}</span>
      {note && <span className="its-note">{note}</span>}
    </>
  );
  return (
    <div className="fact" title={hint}>
      {menu ? (
        <Menu label={hint ?? name} text={inside}>
          {menu}
        </Menu>
      ) : open ? (
        <button type="button" onClick={open}>
          {inside}
        </button>
      ) : (
        <p>{inside}</p>
      )}
      {end && (
        <button type="button" className="halts" aria-label={end.label} title={end.label} onClick={end.stop}>
          <i />
        </button>
      )}
    </div>
  );
}

/** `act`: what can be done with all of it, at the end of its name. */
function Part({ name, act, children }: { name: string; act?: ReactNode; children: ReactNode }): ReactNode {
  return (
    <section aria-label={name}>
      <h2>
        {name}
        {act}
      </h2>
      {children}
    </section>
  );
}

function Place({ task, about, leave }: { task: Task; about: About; leave: (then: () => void) => () => void }): ReactNode {
  const { t, lang } = useWords();
  const where = useProjectName(task.project);
  const on = about.servers.filter((s) => s.state === "ready").length;
  const all = about.servers.filter((s) => s.state !== "off").length;
  return (
    <Part name={t("环境")}>
      <Row
        icon={<Icon name="folder" />}
        name={where}
        hint={task.project}
        menu={() => <FolderMenu project={task.project} leave={leave} />}
      />
      {about.branch && (
        <Row
          icon={<PaneIcon name="branch" />}
          name={about.branch}
          menu={(close) => (
            <>
              <BranchChoices project={task.project} close={close} />
              <hr />
              <Entry
                icon="copy"
                name={t("复制分支名")}
                pick={() => {
                  close();
                  void copyAndSay(about.branch);
                }}
              />
            </>
          )}
        />
      )}
      {about.files.length > 0 && (
        <Row
          icon={<Icon name="file" />}
          name={t("指令文件")}
          note={about.files.length}
          hint={about.files.join("\n")}
          open={leave(() => openSettings("instructions"))}
        />
      )}
      {about.memory && (
        <Row
          icon={<Icon name="bookmark" />}
          name={t("记忆")}
          note={about.suggested > 0 && (lang === "zh" ? `${about.suggested} 条待确认` : `${about.suggested} to confirm`)}
          open={leave(() => openSettings("memory"))}
        />
      )}
      {all > 0 && (
        <Row
          icon={<Icon name="plug" />}
          name={t("MCP 服务器")}
          note={lang === "zh" ? `已连接 ${on} / ${all}` : `${on} of ${all} connected`}
          open={leave(() => openSettings("servers"))}
        />
      )}
    </Part>
  );
}

function Made({ task, files, leave }: { task: Task; files: FileChange[]; leave: (then: () => void) => () => void }): ReactNode {
  const { t, lang } = useWords();
  const [whole, setWhole] = useState(false);
  const { project } = task;
  useEffect(() => void loadBoard(task), [task]);
  const drawn = drawnOf(task).now;
  const pages = drawn.filter((s) => s.kind === "page").length;
  const written = useWritten(task);
  // What is new comes before what was there already, and that before what was written before this window was opened.
  const known = files.filter((f) => f.is && !f.repository).sort((a, b) => Number(a.was) - Number(b.was));
  const old = written.filter((path) => !known.some((f) => f.path.toLowerCase() === path.toLowerCase()));
  const here = [...known, ...old.map((path) => ({ path, id: "" }))];
  const more = here.length - MOST;
  if (!here.length && !drawn.length) return null;
  return (
    <Part name={t("产出")}>
      {drawn.length > 0 && (
        <Row icon={<PaneIcon name="board" />} name={t("白板")} note={pages > 0 && pagesOf(pages, lang)} open={leave(() => openBoard())} />
      )}
      {(whole ? here : here.slice(0, MOST)).map(({ path, id }) => (
        <Row
          key={path}
          icon={isPicture(path) ? <Thumbnail project={project} path={path} id={id} /> : <Kind path={path} />}
          name={baseName(path)}
          note={path.includes("/") && path.slice(0, path.lastIndexOf("/"))}
          hint={path}
          open={leave(() => openFile(path))}
        />
      ))}
      {!whole && more > 0 && (
        <button type="button" className="further" onClick={() => setWhole(true)}>
          {lang === "zh" ? `再显示 ${more} 个` : `Show ${more} more`}
        </button>
      )}
    </Part>
  );
}

/** What went wrong is said where every trouble is. */
const told = (e: Error): void => set({ trouble: e.message });

/** The time, each second while something runs. */
function useNow(runs: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!runs) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [runs]);
  return now;
}

function Running({ task, leave }: { task: Task; leave: (then: () => void) => () => void }): ReactNode {
  const { t, lang } = useWords();
  const { workers } = task.swarm;
  const shells = (task.pane?.row ?? []).filter((tab): tab is Terminal => tab.kind === "terminal" && !!tab.runs);
  const commands = (task.commands ?? []).filter((c) => !c.endedAt);
  const runs = workers.some(busy) || commands.length > 0 || shells.length > 0;
  const now = useNow(runs);
  if (!runs) return null;
  const since = (began: number) => duration(Math.max(0, now - began), lang);
  // As Ctrl+C in it: what runs ends, the shell and what it has shown stay.
  const ends = [
    ...workers.filter(busy).map((w) => () => void stopWorker(task.id, w.name).catch(told)),
    ...commands.map((c) => () => void stopCommand(task, c.id).catch(told)),
    ...shells.map((s) => () => window.studio.writeShell(s.id, "\x03")),
  ];
  const all = ends.length > 1 && (
    <button type="button" onClick={() => ends.forEach((end) => void end())}>
      {t("全部停止")}
    </button>
  );
  return (
    <Part name={t("后台")} act={all}>
      {workers.map(
        (w, i) =>
          busy(w) && (
            <Row
              key={w.name}
              icon={<Mark of={i} size={16} />}
              name={w.name}
              note={since(w.began)}
              hint={doing(w, t, lang, workers)}
              open={leave(() => openWorker(task.id, w.name))}
              end={{ label: `${t("停止")} ${w.name}`, stop: () => void stopWorker(task.id, w.name).catch(told) }}
            />
          ),
      )}
      {commands.map((c) => (
        <Row
          key={c.id}
          icon={<Icon name="term" />}
          name={callOf(c)}
          note={since(c.startedAt)}
          hint={c.command}
          open={leave(() => openCommand(c))}
          end={{ label: `${t("停止")} ${callOf(c)}`, stop: () => void stopCommand(task, c.id).catch(told) }}
        />
      ))}
      {shells.map((s) => (
        <Row
          key={s.id}
          icon={<Icon name="term" />}
          name={s.runs}
          note={since(s.since)}
          open={leave(() => turnTab(s.id))}
          end={{ label: `${t("停止")} ${s.runs}`, stop: () => window.studio.writeShell(s.id, "\x03") }}
        />
      ))}
    </Part>
  );
}

function Card({ task, close }: { task: Task; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const about = useAbout(task);
  const { running } = task.thread;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once as it opens, not with each word of the agent
  useEffect(() => {
    if (running) void count(task);
  }, []);
  const leave = (then: () => void) => () => {
    close();
    then();
  };
  const files = task.files ?? [];
  const all = files.length + (task.more ?? 0);
  return (
    <>
      <Place task={task} about={about} leave={leave} />
      <Made task={task} files={files} leave={leave} />
      {files.length > 0 && (
        <Part name={t("改动")}>
          <Row
            icon={<PaneIcon name="changes" />}
            name={lang === "zh" ? `${all} 个文件` : `${all} ${all === 1 ? "file" : "files"}`}
            note={<Count {...total(files)} />}
            open={leave(() => void review("task"))}
          />
        </Part>
      )}
      <Running task={task} leave={leave} />
    </>
  );
}

const CARD = "overview";

/** The button, at the end of what the title bar has over the conversation. */
export function OverviewButton({ state }: { state: State }): ReactNode {
  const { t, lang } = useWords();
  const stands = !!state.boot?.settings.glance;
  // The browser closes a card on a click outside or Escape, as it does a menu; the column stays, for every task.
  const how = state.roomy ? { "aria-pressed": stands, onClick: () => save({ glance: !stands }) } : { popoverTarget: CARD };
  return (
    <button type="button" className="round glance" aria-label={t("概览")} title={hintOf(t("概览"), "概览", lang)} {...how}>
      <PaneIcon name="overview" />
    </button>
  );
}

function OverCorner({ task }: { task: Task }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  return (
    <div
      id={CARD}
      popover="auto"
      role="dialog"
      aria-label={t("概览")}
      className="menu overview scroll"
      // Not when it is a menu inside of it.
      onBeforeToggle={(e) => e.target === e.currentTarget && setOpen(e.newState === "open")}
    >
      {open && <Card task={task} close={() => document.getElementById(CARD)?.hidePopover()} />}
    </div>
  );
}

const stay = (): void => {};

/** The conversation at the width that its text likes, and the column beside it, in px. */
const ROOM = 760 + 300;

/** The conversation with its overview. What the title bar says about it ends where it ends, before the pane, if that is open. */
export function Desk({ state, task, pane, children }: { state: State; task: Task; pane: boolean; children: ReactNode }): ReactNode {
  const { t } = useWords();
  const [wide, setWide] = useState(false);
  const roomy = wide && !pane;
  useLayoutEffect(() => set({ roomy }), [roomy]);
  const watch = useCallback((desk: HTMLDivElement | null) => {
    if (!desk) return;
    const look = new ResizeObserver(() => {
      const { right, width } = desk.getBoundingClientRect();
      setWide(width >= ROOM);
      const titled = document.querySelector<HTMLElement>("header .titled");
      if (titled) titled.style.flexBasis = `${right - titled.getBoundingClientRect().left - 8}px`;
    });
    look.observe(desk);
    return () => look.disconnect();
  }, []);
  return (
    <div className="desk" ref={watch}>
      {children}
      <Motion on={roomy && !!state.boot?.settings.glance} kind="slide">
        <aside className="overview beside scroll" aria-label={t("概览")}>
          <Card key={task.id} task={task} close={stay} />
        </aside>
      </Motion>
      {!roomy && <OverCorner task={task} />}
    </div>
  );
}
