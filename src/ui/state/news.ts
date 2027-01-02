// The start of the window, and what comes from the agents by itself: their events, and the end of a turn.
import type { Changes, TaskNews } from "../../shared/bridge.ts";
import type { AgentState } from "../../shared/protocol.ts";
import { follow, halted } from "../crew/swarm.ts";
import { overhear, silenced } from "../crew/talks.ts";
import { inPage, pressInPage } from "../keys.ts";
import { readBy } from "../review/second-look.ts";
import { testedIn } from "../review/tested.ts";
import { toldPlainly } from "../talk/after/failure-text.ts";
import { apply, changed, ended } from "../talk/thread.ts";
import { langOf, translator } from "../words.ts";
import { lostChosen, stay } from "./agents/chosen.ts";
import { loadOthers } from "./agents/other-makers.ts";
import { list, lost, measure, outdated, refresh, resting, settle, warm } from "./agents/processes.ts";
import { onBoard } from "./board.ts";
import { onComments } from "./comments.ts";
import { onComputer } from "./computer.ts";
import { noticeOf } from "./notices.ts";
import { onAsk } from "./own-asks.ts";
import { turnOver } from "./settings.ts";
import { atHand, change, set, state, taskOf } from "./state.ts";
import { cutShort, heard } from "./tasks/background-commands.ts";
import { draftOf, keepDrafts } from "./tasks/drafts.ts";
import { keepMarks, marks, markTests } from "./tasks/marks.ts";
import { goAlong } from "./tasks/messages.ts";
import { keepPanes } from "./tasks/panes.ts";
import { handIn, stoppedFor } from "./tasks/send-now.ts";
import { christen, show, suggest } from "./tasks/tasks.ts";
import { keepTimes } from "./tasks/times.ts";
import { load, wanted } from "./view.ts";
import { onPage } from "./web.ts";

export async function begin(): Promise<void> {
  window.studio.onNews(onNews);
  window.studio.onPage((news) => (news.kind === "key" ? pressInPage(news.key, state) : onPage(news)));
  window.studio.onAsk(onAsk);
  window.studio.onComputer(onComputer);
  window.studio.onBoard(onBoard);
  window.studio.onComments(onComments);
  window.studio.onCalled((task) => taskOf(task) && show(task));
  const boot = await window.studio.boot();
  const { projects, last } = boot.settings;
  const project = projects.includes(last) ? last : (projects[0] ?? null);
  set({ boot, project, draft: draftOf() });
  window.studio.keepKeys(inPage());
  keepDrafts();
  keepTimes();
  keepPanes();
  keepMarks();
  void loadOthers().then(stay);
  if (!boot.problem) await warm(project ?? "");
  stay();
}

function onNews(news: TaskNews[]): void {
  for (const n of news) {
    if (readBy(n)) continue;
    if (n.ended !== undefined) {
      lost(n.task);
      lostChosen(n.task, n.ended);
    }
    const before = taskOf(n.task);
    if (!before) continue;
    // We ended it ourselves; it may be running again by now.
    const ending = resting.has(n.task) && resting.delete(n.task) ? undefined : n.ended;
    // The agent of another maker says itself when something about it has changed.
    const told = !before.guest ? undefined : n.lines.findLast((l) => l.kind === "reply" && l.type === "state");
    const now = told?.kind === "reply" ? (told.body as unknown as AgentState) : null;
    change(n.task, (t) => {
      const thread = apply(t.thread, n.lines);
      const finished = t.thread.running && !thread.running;
      const commands = heard(t.commands ?? [], n.lines);
      const talks = overhear(t.talks ?? {}, n.lines, t.swarm.mine);
      return {
        ...t,
        ...(now && { state: now }),
        thread: ending === undefined ? thread : ended(thread, ending),
        swarm: ending === undefined ? follow(t.swarm, n.lines) : halted(follow(t.swarm, n.lines), Date.now()),
        talks: ending === undefined ? talks : silenced(talks, Date.now()),
        commands: ending === undefined ? commands : cutShort(commands, Date.now()),
        live: ending === undefined && t.live,
        unread: t.unread || (finished && state.open !== t.id),
      };
    });
    goAlong(taskOf(n.task)!);
    const tests = testedIn(taskOf(n.task)!.thread.items);
    if (
      tests &&
      n.lines.some((l) => l.kind === "event" && l.agent === "agent" && l.event.type === "tool_result" && l.event.id === tests.step)
    )
      void markTests(before, tests.step);
    // What was mended before this failure did not help.
    if (before.thread.running && !taskOf(n.task)!.thread.running) change(n.task, (t) => ({ ...t, mended: outdated.has(t.id) }));
    const after = taskOf(n.task)!;
    // A step ends with its result, and the numbers are those of the request before it.
    if (after.live && n.lines.some((l) => l.kind === "event" && l.agent === "agent" && l.event.type === "tool_result"))
      void measure(n.task);
    const notice = noticeOf(before.thread, after.thread);
    const t = translator(langOf(state.boot));
    if (notice)
      window.studio.notify(
        n.task,
        notice.about,
        `${t(notice.what)} · ${after.title}`,
        notice.says ? t(notice.says) : toldPlainly(notice.detail, t),
      );
    // Its first message is in, so it is saved.
    if (after.live && n.lines.some((l) => l.kind === "event" && l.event.type === "user")) {
      // Known at once: should the process die now, the conversation can still be opened.
      const known = after.state?.session ? Promise.resolve() : refresh(n.task);
      void known.then(() => christen(n.task));
    }
    handIn(n.task);
    if (before.thread.running && !after.thread.running) {
      const told = tell(n.task);
      if (after.live) {
        void turnOver(n.task)
          .then(() => refresh(n.task))
          .then(() => {
            void told.then(() => suggest(n.task));
            void christen(n.task).then(() => list(n.task, after.project));
            settle();
          });
      }
      stoppedFor(n.task);
    }
  }
}

/** Say at the end of a turn what it changed. */
async function tell(id: string): Promise<void> {
  const task = taskOf(id);
  const mine = marks.get(id);
  if (!task || !mine) return;
  const [first, latest] = await Promise.all([mine.first, mine.latest]);
  if (!first || !latest) return;
  const end = task.thread.items.findLast((i) => i.kind === "end");
  let [last, all]: Changes[] = [{ files: [] }, { files: [] }];
  try {
    last = await window.studio.changes(task.project, latest);
    all = first === latest ? last : await window.studio.changes(task.project, first);
  } catch {
    return; // the folder is gone, or git gave up on it: the turn ends without a list
  }
  change(id, (t) => ({
    ...t,
    files: all.files,
    more: all.more ?? 0,
    thread: end && last.files.length ? changed(t.thread, end.id, last) : t.thread,
  }));
  // The files are the same for every task of the project.
  const front = atHand(state);
  if (state.review && front?.project === task.project) await load(front, wanted);
}
