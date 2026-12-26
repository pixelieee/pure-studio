// The conversation: what was said, what the agent did (folded), and how each task ended.
import { memo, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Team } from "../crew/team.tsx";
import { FileLink, FileName } from "../pane/file-name.tsx";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { wordsOf } from "../review/notes.ts";
import { Count, total } from "../review/review.tsx";
import { review } from "../state/view.ts";
import { clock, duration, tally, type Word } from "../words.ts";
import { Failure } from "./failure.tsx";
import { HintLine } from "./hint.tsx";
import { CopyButton, Prose } from "./prose.tsx";
import { Quoting, Said } from "./quote.tsx";
import { Rail } from "./rail.tsx";
import { Asides, Mine, Reply } from "./reply.tsx";
import { type Item, type Note, type Step, type Thread, type Turn, turns } from "./thread.ts";
import { Thumbs } from "./thumbs.tsx";
import { verbOf } from "./verbs.ts";

/** Tools whose step is about one file. */
const ON_FILES = ["read", "edit", "write"];

const NOTES: Record<Note, Word> = {
  failed: "失败了",
  retry: "网络不稳，正在重试",
  interrupted: "已停止",
  limit: "到了上限，先停在这里",
  refused: "没有继续",
  ended: "pure 意外退出",
};

function StepRow({ step }: { step: Step }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="step">
        <span>{t(verbOf(step.tool))}</span>
        {ON_FILES.includes(step.tool) ? (
          <FileLink path={step.what} text={step.what || step.tool} className="mono cut" />
        ) : (
          <span className="mono cut">{step.what || step.tool}</span>
        )}
        {step.state === "running" && <Spinner label={t("运行中")} />}
        {step.state === "failed" && <span className="bad">{t(step.refused ? "没有允许" : "失败了")}</span>}
        <button
          type="button"
          className="over"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`${t(verbOf(step.tool))} ${step.what || step.tool}`}
        >
          <Icon name="next" size={14} />
        </button>
      </div>
      <Motion on={open} kind="grow">
        <pre className="output">
          {step.tool === "shell" && <b>{step.what}</b>}
          {step.output.trim() || (!step.pictures && t("没有输出"))}
        </pre>
        {step.pictures && <Thumbs pictures={step.pictures} />}
      </Motion>
    </div>
  );
}

type Quiet = Extract<Item, { kind: "thought" | "steps" }>;

/** Thoughts and steps with no words between them: one line that says what they were, and all of them on a click. */
function Run({ items, live, bare }: { items: Quiet[]; live: boolean; bare: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const last = items.at(-1);
  // A thought shows while it goes on, and joins the line afterwards.
  const thinking = live && last?.kind === "thought" ? last : undefined;
  const past = items.filter((i) => i !== thinking);
  // What is under way is told by the line at the end, or by the question.
  const over = past.flatMap((i) => (i.kind === "steps" ? i.steps.filter((s) => s.state !== "running") : []));
  const thoughts = past.filter((i) => i.kind === "thought");
  const took = thoughts.reduce((sum, i) => sum + i.took, 0);
  const thought = took >= 1000 ? `${t("思考")} ${duration(took, lang)}` : thoughts.length && !over.length ? t("思考") : "";
  const text = [thought, tally(over, lang)].filter(Boolean).join(" · ");
  return (
    <>
      {text && (
        <div>
          {!bare && <Fold text={text} open={open} toggle={() => setOpen(!open)} />}
          <Motion on={bare || open} kind="grow">
            <div className="steps">
              {past.map((i) =>
                i.kind === "steps" ? (
                  i.steps.map((s) => <StepRow key={s.id} step={s} />)
                ) : (
                  <div key={i.id} className="thought">
                    <Prose text={i.text} />
                  </div>
                ),
              )}
            </div>
          </Motion>
        </div>
      )}
      {thinking && (
        <div className="thought live">
          <Prose text={thinking.text} live />
        </div>
      )}
    </>
  );
}

const quiet = (i: Item): i is Quiet => i.kind === "thought" || i.kind === "steps";

/** The work of a turn, with its thoughts and steps gathered between the words. */
function gathered(items: readonly Item[]): (Quiet[] | Item)[] {
  const out: (Quiet[] | Item)[] = [];
  for (const i of items) {
    const end = out.at(-1);
    if (!quiet(i)) out.push(i);
    else if (Array.isArray(end)) end.push(i);
    else out.push([i]);
  }
  return out;
}

/** `bare`: opened by the turn's own line, so a lone run needs no second one. */
function Rows({ items, live, bare = false }: { items: readonly Item[]; live: boolean; bare?: boolean }): ReactNode {
  const parts = gathered(items);
  return parts.map((p, n) => {
    const now = live && n === parts.length - 1;
    return Array.isArray(p) ? (
      <Run key={p[0]!.id} items={p} live={now} bare={bare && parts.length === 1} />
    ) : (
      <Row key={p.id} item={p} live={now} />
    );
  });
}

const Fold = ({ text, open, toggle }: { text: string; open: boolean; toggle: () => void }): ReactNode => (
  <button type="button" className="fold" onClick={toggle} aria-expanded={open}>
    <span>{text}</span>
    <Icon name="next" size={14} />
  </button>
);

const Row = memo(function Row({ item, live }: { item: Item; live: boolean }): ReactNode {
  const { t } = useWords();
  switch (item.kind) {
    case "text":
      return <Prose text={item.text} live={live} />;
    case "note":
      if (item.tone === "bad") return <Failure note={item} />;
      return (
        <p className="note">
          {t(NOTES[item.note])}
          {item.detail && <span>{item.detail}</span>}
        </p>
      );
    default:
      return null; // the turn draws what the user said and the end, a run the thoughts and steps
  }
});

/** Files shown on the card before the rest is only counted. */
const SHOWN = 6;

/** What the turn changed, at its end. */
function Changed({ files }: { files: FileChange[] }): ReactNode {
  const { t, lang } = useWords();
  const more = files.length - SHOWN;
  const open = () => void review("task");
  return (
    <section className="changed" aria-label={t("改动")}>
      <div className="sum">
        <span>{lang === "zh" ? `${files.length} 个文件有改动` : `${files.length} ${files.length === 1 ? "file" : "files"} changed`}</span>
        <Count {...total(files)} />
        <span className="fill" />
        <button type="button" className="plain" onClick={open}>
          {t("查看改动")}
        </button>
      </div>
      <div>
        {files.slice(0, SHOWN).map((f) => (
          <button key={f.path} type="button" className="touched" onClick={open}>
            <FileName path={f.path} />
            <Count added={f.added} removed={f.removed} />
          </button>
        ))}
        {more > 0 && <p>{lang === "zh" ? `还有 ${more} 个` : `${more} more`}</p>}
      </div>
    </section>
  );
}

/** A turn whose work was shared is named after that. */
const shared = (count: number, lang: "zh" | "en") =>
  lang === "zh" ? `分给了 ${count} 个 agent` : `Shared among ${count} ${count === 1 ? "agent" : "agents"}`;

const sameItems = (a: Item[], b: Item[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** One thing asked and what came of it. While it runs all of it shows; then the work folds and the answer stays. */
const TurnView = memo(
  function TurnView({ turn, live, unfold }: { turn: Turn; live: boolean; unfold: boolean }): ReactNode {
    const { t, lang } = useWords();
    const [open, setOpen] = useState(unfold);
    const { user, work, answer, notes, end } = turn;
    const steps = work.flatMap((i) => (i.kind === "steps" ? i.steps : []));
    const said = answer.map((i) => (i.kind === "text" ? i.text : "")).join("\n\n");
    const last = answer.at(-1);
    const took = end?.took ? (lang === "zh" ? "用时 " : "Took ") + duration(end.took, lang) : "";
    return (
      <>
        {user?.pictures && <Thumbs pictures={user.pictures} />}
        {user?.text && <Mine text={user.text} side={user.side} />}
        {(user?.missed || user?.reply !== undefined) && (
          <Reply text={user.reply ?? (user.missed ? "" : null)} missed={user.missed} side={user.side} />
        )}
        {!live && work.length > 0 && (
          <Fold
            text={(user?.team && shared(user.team.length, lang)) || took || tally(steps, lang) || t("过程")}
            open={open}
            toggle={() => setOpen(!open)}
          />
        )}
        <Motion on={live || open} kind="grow">
          <div className="work">
            <Rows items={work} live={live && !last} bare={!live} />
          </div>
        </Motion>
        {user?.team && <Team mates={user.team} />}
        <Rows items={answer} live={live} />
        {notes.map((i) => (
          <Row key={i.id} item={i} live={false} />
        ))}
        {end?.files && <Changed files={end.files} />}
        {end && said && (
          <div className="end">
            <CopyButton text={said} />
            {end.at > 0 && <time>{clock(end.at, Date.now(), lang)}</time>}
            {!work.length && took && <span>{took}</span>}
          </div>
        )}
      </>
    );
  },
  (a, b) =>
    a.live === b.live &&
    a.turn.user === b.turn.user &&
    a.turn.end === b.turn.end &&
    sameItems(a.turn.work, b.turn.work) &&
    sameItems(a.turn.answer, b.turn.answer) &&
    sameItems(a.turn.notes, b.turn.notes),
);

/** One line while a task runs: what it does at this moment, and for how long the task has been going. */
function Now({ thread }: { thread: Thread }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const end = thread.items.at(-1);
  const step = end?.kind === "steps" ? end.steps.findLast((s) => s.state === "running") : undefined;
  return (
    <div className="now">
      <span className="beat" aria-hidden="true" />
      <span>{t(step ? verbOf(step.tool) : end?.kind === "text" ? "在写" : "在想")}</span>
      {step && <span className="mono cut">{step.what || step.tool}</span>}
      {thread.began > 0 && <span className="time">{duration(now - thread.began, lang)}</span>}
    </div>
  );
}

/** `unfold`: the work of a turn stays open when it is over. */
export const Talk = memo(function Talk({ thread, unfold }: { thread: Thread; unfold: boolean }): ReactNode {
  const { t } = useWords();
  const view = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  /** The reader is far from the end. */
  const [away, setAway] = useState(false);
  // What was there when the task came to the front stands still; what arrives after that moves in.
  const [seen] = useState(thread.next);
  const { items, queued, asides, running, asks } = thread;
  const all = useMemo(() => turns(items), [items]);
  const column = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(0);
  /** Turns are in order, so the one at the top is found by halving. */
  const look = () => {
    if (pinned.current) return setHere(all.length - 1); // at the end the last one counts, however short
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
  const go = useCallback((i: number) => {
    const b = box.current!;
    const turn = column.current!.children[i];
    if (!turn) return;
    pinned.current = false;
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
  }, []);
  // Stay at the end while the reader is there; leave them alone when they scrolled up. Who says something wants to see it.
  const said = all.filter((turn) => turn.user).length + queued.length + asides.length;
  const before = useRef(said);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the conversation grows
  useLayoutEffect(() => {
    if (said > before.current) pinned.current = true;
    before.current = said;
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [items, queued, asides, asks]);
  // What opens above the message box takes its room from here.
  useEffect(() => {
    const b = box.current!;
    const watch = new ResizeObserver(() => {
      if (pinned.current) b.scrollTop = b.scrollHeight;
    });
    watch.observe(b);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="view" ref={view}>
      <Quoting within={view} />
      <Rail said={all.map((turn) => (turn.user ? wordsOf(turn.user.text) : ""))} here={here} go={go} />
      <div
        className="talk scroll"
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget;
          const left = b.scrollHeight - b.scrollTop - b.clientHeight;
          pinned.current = left < 60;
          setAway(left > b.clientHeight / 2);
          look();
        }}
      >
        <div className="column" ref={column}>
          {all.map((turn, i) => (
            <div key={turn.id} className={turn.id < seen ? "item" : "item rise"}>
              <TurnView turn={turn} live={running && i === all.length - 1} unfold={unfold} />
            </div>
          ))}
          {running && !asks.length && <Now thread={thread} />}
          <HintLine />
          <Asides asides={asides} />
          {(items.length ? queued : []).map((q, i) => (
            <p key={i} className="mine waiting">
              <Said message={q.text} />
              <span>{t("排队中")}</span>
            </p>
          ))}
          {!items.length &&
            queued.map((q, i) => (
              <p key={i} className="mine">
                <Said message={q.text} />
              </p>
            ))}
        </div>
      </div>
      {away && (
        <IconButton
          name="arrowDown"
          size={16}
          label={t("回到最新")}
          className="newest"
          onClick={() => box.current!.scrollTo({ top: box.current!.scrollHeight, behavior: "smooth" })}
        />
      )}
    </div>
  );
});
