// The conversation: its turns one below the other, what goes on at the end, and where the reader is in it.
import { memo, type ReactNode, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComputerNow } from "../../shared/computer.ts";
import { useWords } from "../context.ts";
import { Offer } from "../memory/offer.tsx";
import { forgetPlace, hasPlace, usePlace } from "../pane/kept.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { spotted } from "../state/search.ts";
import { HintCard } from "./after/next-step-card.tsx";
import { Standing } from "./after/task-footer.tsx";
import { UsedProgram } from "./after/used-program.tsx";
import { Pending } from "./notes/queued-message.tsx";
import { Quoting, Said } from "./notes/quote.tsx";
import { Asides } from "./notes/side-answer.tsx";
import { Unfolded, useFollow } from "./scroll/auto-scroll.ts";
import { leadTo } from "./scroll/find-highlight.ts";
import { Within } from "./scroll/find-in-page.tsx";
import { Rail } from "./scroll/message-rail.tsx";
import { isNews, useBegin, useNews } from "./scroll/unread-line.tsx";
import { Wanted } from "./steps/collapsible.tsx";
import { useRisen } from "./steps/finished-steps.ts";
import { Look } from "./steps/go-to-page.tsx";
import { Packing } from "./steps/packing-line.tsx";
import { atEnd, isEnd, Now } from "./steps/running-line.tsx";
import { type Thread, turns } from "./thread.ts";
import { TurnView } from "./turn.tsx";

/** Farther from the end than this, in px, there is a button that leads back. */
const AWAY = 160;

/**
 * `name` names it in the whole window, for the place where the reader leaves it. `unfold`: the work of a turn stays open
 * when it is over. `workers`: so many still work for its agent. `commands`: so many in its background it waits for. `uses`: the desktop program that its agent uses now. `spot`: words that a search leads to. `finds`: the
 * words that are looked for in it, null while the box for that is not open.
 */
export const Talk = memo(function Talk({
  name,
  thread,
  workers = 0,
  commands = 0,
  unfold,
  uses,
  spot = null,
  finds = null,
}: {
  name: string;
  thread: Thread;
  workers?: number;
  commands?: number;
  unfold: boolean;
  uses?: ComputerNow | undefined;
  spot?: readonly string[] | null;
  finds?: string | null;
}): ReactNode {
  const { t } = useWords();
  const words = useDeferredValue(finds?.trim().toLowerCase() ?? "");
  const view = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const follow = useFollow(box);
  const place = `talk ${name}`;
  // Who left it at the end comes back to its end, wherever that is by then.
  useLayoutEffect(() => {
    if (spot) forgetPlace(place);
    else if (hasPlace(place)) follow.leave();
  }, [place, spot, follow]);
  const moved = usePlace(view, place, true);
  const [away, setAway] = useState(false);
  // What was there when the task came to the front stands still; what arrives after that moves in.
  const [seen] = useState(thread.next);
  const { asides, running, asks } = thread;
  // One voice at a time: while the answer to a message is being written, what the task says above it waits.
  const speaks = running && !asks.length && asides.some((a) => a.reply === null && !!a.saying);
  const [held, setHeld] = useState(thread.items);
  if (!speaks && held !== thread.items) setHeld(thread.items);
  const items = speaks ? held : thread.items;
  // One of pictures alone is drawn when the agent has it.
  const queued = thread.queued.filter((q) => q.text);
  const all = useMemo(() => turns(items), [items]);
  /** Where the running task begins, among the items and among the turns. */
  const from = running ? items.findLastIndex(isEnd) + 1 : items.length;
  const begun = running ? all.findLastIndex((turn) => turn.end || turn.notes.length) + 1 : all.length;
  const column = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(0);
  const [opened, setOpened] = useState(0);
  const tray = useRef<HTMLDivElement>(null);
  const series = running ? atEnd(items) : null;
  const risen = useRisen(series?.id ?? 0, series?.run ?? [], tray);
  /** Turns are in order, so the one at the top is found by halving. */
  const look = () => {
    if (follow.pinned()) return setHere(all.length - 1); // at the end the last one counts, however short
    const list = column.current!.children;
    const top = box.current!.scrollTop + 120;
    let [from, to] = [0, all.length - 1];
    while (from < to) {
      const mid = Math.ceil((from + to) / 2);
      if ((list[mid] as HTMLElement).offsetTop <= top) from = mid;
      else to = mid - 1;
    }
    setHere(from);
  };
  const go = useCallback(
    (i: number) => {
      const b = box.current!;
      const turn = column.current!.children[i];
      if (!turn) return;
      follow.leave();
      // A long way is not scrolled through: only its last screen moves.
      const way = turn.getBoundingClientRect().top - b.getBoundingClientRect().top;
      if (Math.abs(way) > 1.5 * b.clientHeight) b.scrollTop += way - Math.sign(way) * b.clientHeight;
      turn.scrollIntoView({ block: "start", behavior: "smooth" });
      // Turns that came into view on the way have their real height only now, so the place is set once more. The jump
      // above ends a scroll too; and a reader who takes over is left alone.
      const over = new AbortController();
      const { signal } = over;
      const settle = () => {
        const off = turn.getBoundingClientRect().top - b.getBoundingClientRect().top;
        if (Math.abs(off) > b.clientHeight / 2) return;
        over.abort();
        turn.scrollIntoView({ block: "start" });
      };
      b.addEventListener("scrollend", settle, { signal });
      for (const taken of ["wheel", "pointerdown", "keydown"]) addEventListener(taken, () => over.abort(), { signal });
    },
    [follow],
  );
  const unfolded = useCallback(() => setAway(follow.unfolded() > AWAY), [follow]);
  // Stay at the end while the reader is there; leave them alone when they scrolled up. Who says something wants to see it.
  const said = all.filter((turn) => turn.user).length + queued.length + asides.length;
  const news = useNews(name, thread.next, said);
  const newIn = news ? all.findIndex((turn) => turn.items.some((i) => isNews(i, news))) : -1;
  const before = useRef<number>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the conversation grows
  useLayoutEffect(() => {
    const first = before.current === undefined;
    const mine = !first && said > before.current!;
    before.current = said;
    // What is said into a task opens its own room above what stands below it, and that is to stay where it is.
    const into = mine && running && asides.length > 0 && follow.pinned();
    if (mine || follow.pinned()) follow.toEnd(!first && !into && (mine || running));
  }, [items, thread.queued, asides, asks]);
  useBegin(box, place, running || spot ? 0 : news, follow.leave);
  useEffect(() => {
    if (!spot) return;
    follow.leave();
    if (!leadTo(column.current!, spot)) follow.toEnd(false);
    spotted();
  }, [spot, follow]);
  return (
    <div className="view" ref={view}>
      <Quoting within={view} />
      {finds !== null && <Within box={box} label={t("在对话中查找")} text={finds} words={words} leave={follow.leave} />}
      <Rail turns={all} here={here} go={go} />
      <div
        className="talk scroll"
        ref={box}
        onScroll={(e) => {
          const far = follow.scrolled();
          if (moved(e)) follow.leave();
          else if (follow.pinned()) forgetPlace(place);
          setAway(far > AWAY);
          look();
        }}
      >
        <div className="column" ref={column}>
          <Unfolded value={unfolded}>
            <Wanted value={words}>
              {all.map((turn, i) => (
                <div
                  key={turn.id}
                  className={`item${i >= begun || i === all.length - 1 ? " live" : ""}${turn.id < seen || turn.user?.aside ? "" : " rise"}`}
                  data-path={`turn ${turn.id}`}
                >
                  <TurnView
                    turn={turn}
                    live={running && i === all.length - 1}
                    going={i >= begun}
                    last={i === all.length - 1}
                    unfold={unfold}
                    below={running && !asks.length && i === all.length - 1}
                    risen={i === all.length - 1 ? risen : 0}
                    opened={i === all.length - 1 ? opened : 0}
                    news={i === newIn ? news : 0}
                  />
                </div>
              ))}
            </Wanted>
          </Unfolded>
          {/* A turn begins with it, so it stands above all that is said after it, also while it is on its way. */}
          {queued.map(
            (q, i) =>
              (q.begins || !items.length) && (
                <p key={i} className={items.length ? "mine waiting" : "mine"}>
                  <Said message={q.text} />
                </p>
              ),
          )}
          {running && <Asides asides={asides} due={<Pending task={name} />} />}
          {running && (
            <div className="tray" ref={tray}>
              <Standing items={items.slice(from)} />
              {!asks.length && (
                <Now
                  task={name}
                  thread={thread}
                  workers={workers}
                  commands={commands}
                  risen={risen}
                  opened={opened}
                  setOpened={setOpened}
                />
              )}
            </div>
          )}
          <Motion on={!!uses} kind="grow">
            {uses && <UsedProgram task={name} uses={uses} />}
          </Motion>
          {/* What the agent left open for the user. */}
          {!running && all.at(-1)?.items.some((i) => i.kind === "steps" && i.steps.some((s) => s.deed)) && (
            <Look known={thread.pages.agent} />
          )}
          <Packing />
          <Offer />
          <HintCard />
          {!running && <Asides asides={asides} />}
          {queued.map(
            (q, i) =>
              !q.begins &&
              !!items.length && (
                <p key={i} className="mine waiting">
                  <Said message={q.text} />
                </p>
              ),
          )}
          {!!items.length && queued.some((q) => (running ? !q.begins : q.held)) && !(running && queued.some((q) => q.now)) && (
            <Pending task={name} />
          )}
        </div>
      </div>
      <Motion on={away} kind="float">
        <button
          type="button"
          className={running ? "newest busy" : "newest"}
          aria-label={t("回到最新")}
          title={t("回到最新")}
          onClick={() => {
            setAway(false);
            forgetPlace(place); // also for who leaves before it moved
            follow.toEnd(true);
          }}
        >
          <Icon name="arrowDown" size={16} />
          {running && <Beat />}
        </button>
      </Motion>
    </div>
  );
});
