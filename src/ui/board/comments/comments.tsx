// The comments on the board: a pin at the place of each, the one that is being written, the one that is open, and the list of all.
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { type Board, type Point, roomOf, type Shape } from "../../../shared/board.ts";
import type { Comment, Spot } from "../../../shared/comments.ts";
import { useWords } from "../../context.ts";
import { useKept } from "../../pane/kept.ts";
import { Icon } from "../../parts/icons.tsx";
import { commentsOf, comment as does, keepComments, loadComments } from "../../state/comments.ts";
import { front, type Task, usePart } from "../../state/state.ts";
import { toMessage } from "../../state/view.ts";
import { REMARK, Remark } from "../../talk/notes/comment-box.tsx";
import { glide, type Seen } from "../glide.ts";
import { elementOf, type Page, type Part, partName, placeOf } from "../pick.ts";
import { drawnIn, measure } from "../shapes.tsx";
import { fitted, inSight, inWindow, type View } from "../view.ts";
import { type About, add, drop, numberOf, reply, sendAlong } from "./acts.ts";
import { CARD, CommentCard } from "./card.tsx";
import { Goes } from "./goes.tsx";
import { CommentList } from "./list.tsx";
import { type Found, foundAt, spotOfPart, spotOn } from "./spot.ts";

/** A pin is so large, and two at the same place stand so far apart, in px. */
const PIN = 24;
const STEP = 18;

interface Draft {
  at: Spot;
  named: string;
}

export interface Talk {
  /** Write one: about a part of a page, a shape, or a place on the board. */
  write: (on: { part?: Part | null; shape?: Shape | undefined; at?: Point }) => void;
  /** Close what is open of it. Whether there was anything. `softly`: but for one that has words already. */
  leave: (softly?: boolean) => boolean;
  layer: ReactNode;
}

export function useComments(
  p: Omit<Seen, "view"> & {
    view: View;
    task: Task;
    board: Board;
    /** The page that is looked at by itself. */
    page: Page | undefined;
    look: (page: string) => void;
    box: RefObject<HTMLElement | null>;
    /** Whether a page has run. In one that is being used no pins are in the way. */
    ran: (page: string) => boolean;
    uses: boolean;
    /** Something else stands where the list does. */
    taken: boolean;
  },
): Talk {
  const { t } = useWords();
  const { task, board, page, box } = p;
  const comments = commentsOf(task);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState("");
  const [listed, setListed] = useKept(`comments ${task.id}`, false);
  const [all, setAll] = useKept(`comments done ${task.id}`, false);
  const [goes, setGoes] = useKept("comment goes along", true);
  const quotes = usePart((s) => (front(s) ?? s).quotes);
  useEffect(() => void loadComments(task), [task]);
  const begun = task.thread.items.length > 0;
  useEffect(() => {
    if (begun) keepComments(task.id);
  }, [begun, task.id]);
  const one = comments.find((c) => c.id === open);
  const fresh = !!one?.news;
  useEffect(() => {
    if (fresh) does(task.id, { does: "read", id: open });
  }, [fresh, open, task.id]);

  /** The words of the one that is being written. */
  const typed = useRef("");
  const now = useRef(p);
  now.current = p;
  const { view } = p;
  const find = (at: Spot): Found | null => foundAt(at, board, (s) => (p.uses && p.ran(s.id) ? null : drawnIn(s.id)));
  /** Whether its place is there to be seen now. */
  const seen = (f: Found | null): f is Found =>
    !!f && !(f.shape?.kind === "page" && p.uses && p.ran(f.shape.id)) && (!page || f.shape === page);
  const aboutOf = (at: Spot, named: string): About => {
    const { shape, e = null } = find(at) ?? {};
    return { named, shape: shape ?? undefined, e, held: !!shape && p.ran(shape.id) };
  };
  const focus = () => box.current?.focus();
  const leave = (softly = false) => {
    if (softly && draft && typed.current.trim()) return true;
    const was = !!draft || !!one;
    setDraft(null);
    setOpen("");
    if (was) focus();
    return was;
  };
  const then = () => (goes ? toMessage() : focus());

  const write: Talk["write"] = ({ part, shape, at }) => {
    if (draft && typed.current.trim()) return box.current?.querySelector<HTMLElement>(".remark textarea")?.focus();
    setOpen("");
    typed.current = "";
    const of = part && board.find((s) => s.id === part.page);
    const drawn = of?.kind === "page" ? drawnIn(of.id) : null;
    const e = part && drawn && elementOf(drawn, part.path);
    if (e && of?.kind === "page") return setDraft({ at: spotOfPart(part, e), named: partName(of, e) });
    const words = shape && "text" in shape ? shape.text.replace(/\s+/g, " ").trim().slice(0, 40) : "";
    setDraft({ at: spotOn(board, shape, at), named: words || t(shape ? "图形" : "白板") });
  };

  /** Below a place, and never out of the board. */
  const below = (at: Point, { width, height }: { width: number; height: number }) => {
    const { x, y } = inWindow(view, at);
    return {
      width: `min(${width}px, 100% - 16px)`,
      left: `clamp(8px, ${x}px, 100% - ${width + 8}px)`,
      top: `clamp(8px, ${y + 8}px, max(8px, 100% - ${height + 70}px))`,
    };
  };
  const go = (c: Comment) => {
    const f = find(c.at);
    setDraft(null);
    setOpen(c.id);
    if (!f) return;
    if (page && f.shape !== page) {
      if (f.shape?.kind === "page") return p.look(f.shape.id);
      p.look("");
    }
    const { clientWidth: w, clientHeight: h } = box.current!;
    const near = { x: f.at.x - 20, y: f.at.y - 20, w: 40, h: 40 };
    const room = (f.shape && roomOf(board, f.shape, measure)) ?? near;
    if (!inSight(view, near, w, h)) glide(() => now.current, fitted(room, w, h));
  };

  const places = new Map<string, number>();
  const pins = comments.flatMap((c) => {
    const f = find(c.at);
    if (!seen(f) || (c.done && !c.news && !all && c.id !== open)) return [];
    const { x, y } = inWindow(view, f.at);
    const spot = `${Math.round(x / 8)} ${Math.round(y / 8)}`;
    const before = places.get(spot) ?? 0;
    places.set(spot, before + 1);
    return [{ c, left: x + before * STEP, top: y - PIN }];
  });
  const drafted = draft && find(draft.at);
  const found = one && find(one.at);
  const marked = (draft ? drafted : found) || null;
  const waits = !!one && quotes.some((q) => q.comment === one.id);
  const news = comments.some((c) => c.news);
  return {
    write,
    leave,
    layer: (
      <>
        {marked?.e && marked.shape?.kind === "page" && seen(marked) && (
          <i className="near-part" style={placeOf(marked.shape, marked.e, view)} />
        )}
        {pins.map(({ c, left, top }) => (
          <button
            key={c.id}
            type="button"
            className={`pin ${c.done ? "is-done" : ""} ${c.news ? "has-news" : ""}`}
            aria-label={`${t("评论")} ${numberOf(c)}`}
            aria-pressed={c.id === open}
            title={c.said.at(-1)?.text}
            style={{ left, top }}
            onClick={() => {
              setDraft(null);
              setOpen(c.id === open ? "" : c.id);
            }}
          >
            {c.done ? <Icon name="ok" size={13} /> : numberOf(c)}
          </button>
        ))}
        {draft && drafted && (
          <Remark
            key={JSON.stringify(draft.at)}
            about={draft.named}
            style={below(drafted.at, { ...REMARK, height: REMARK.height + 40 })}
            does={t(goes ? "添加到消息" : "添加评论")}
            writes={(words) => {
              typed.current = words;
            }}
            done={(words) => {
              setDraft(null);
              if (words) void add(task, draft.at, aboutOf(draft.at, draft.named), words, goes).then(then);
              else focus();
            }}
            leave={() => void leave()}
          >
            <Goes on={goes} set={setGoes} />
          </Remark>
        )}
        {one && !draft && (!found || seen(found)) && (
          <CommentCard
            key={one.id}
            task={task.id}
            comment={one}
            agent={task.guest?.name ?? "pure"}
            lost={!found || found.lost}
            waits={waits}
            style={
              found
                ? below(found.at, { ...CARD, height: Math.min(CARD.height, 120 + 64 * one.said.length) })
                : { left: 8, top: 8, width: CARD.width }
            }
            goes={goes}
            setGoes={setGoes}
            reply={(text) => void reply(task, one.id, aboutOf(one.at, one.named), text, goes)}
            sendAlong={() =>
              void sendAlong(
                one.id,
                aboutOf(one.at, one.named),
                one.said.filter((s) => s.by === "user" && !s.sent),
              )
            }
            done={(done) => {
              does(task.id, { does: "done", id: one.id, done });
              if (done) leave();
            }}
            drop={() => {
              drop(task, one.id);
              leave();
            }}
            leave={() => void leave()}
          />
        )}
        {!listed && !p.taken && comments.length > 0 && (
          <button type="button" className={`to-comments ${news ? "has-news" : ""}`} onClick={() => setListed(true)}>
            {t("评论")} <span>{comments.filter((c) => !c.done).length}</span>
          </button>
        )}
        {listed && !p.taken && (
          <CommentList
            comments={comments}
            gone={(c) => !find(c.at)}
            open={open}
            all={all}
            setAll={setAll}
            go={go}
            leave={() => setListed(false)}
          />
        )}
      </>
    ),
  };
}
