// One thing asked and what came of it: the message, the work, the answer, and how it ended.
import { memo, type ReactNode, useMemo, useState } from "react";
import { short } from "../compose/tokens.ts";
import { useWords } from "../context.ts";
import { Team } from "../crew/team.tsx";
import { Unread } from "../crew/unread.tsx";
import { FileName } from "../pane/file-name.tsx";
import { CopyButton } from "../parts/copy-button.tsx";
import { Motion } from "../parts/motion.tsx";
import { Count, total } from "../review/count.tsx";
import { useProject } from "../state/state.ts";
import { review } from "../state/view.ts";
import { clock, duration, type Word } from "../words.ts";
import { DrawnCard, drawnIn } from "./after/board-card.tsx";
import { DocumentCards } from "./after/document-card.tsx";
import { Failure, GoOn } from "./after/failure.tsx";
import { retryIn } from "./after/failure-text.ts";
import { documentsIn } from "./after/new-documents.ts";
import { Plan } from "./after/plan.tsx";
import { besidePictures } from "./notes/quote-text.ts";
import { Mine, Reply } from "./notes/side-answer.tsx";
import { Thumbs } from "./pictures/thumbnails.tsx";
import { Prose } from "./prose/prose.tsx";
import { NewsLine } from "./scroll/unread-line.tsx";
import { cutAfter } from "./steps/finished-steps.ts";
import { settled, worded } from "./steps/running-line.tsx";
import { Run } from "./steps/steps.tsx";
import type { Item, Note, Touched, Turn } from "./thread.ts";
import { folded, type Placed, parts, toldIn } from "./turn-parts.ts";

const NOTES: Record<Exclude<Note, "retry">, Word> = {
  failed: "出错了",
  interrupted: "已停止",
  limit: "已达上限，任务停止",
  cut: "单次回复超出长度上限，任务已停止",
  refused: "未继续",
  ended: "pure 意外退出",
  unstarted: "任务启动失败",
};

const Row = memo(function Row({ item, live }: { item: Item; live: boolean }): ReactNode {
  const { t, lang } = useWords();
  switch (item.kind) {
    case "text":
      return <Prose text={item.text} live={live} />;
    case "note":
      if (item.tone === "bad") return <Failure note={item} />;
      if (item.note === "retry") return <p className="note">{retryIn(item.detail, !!item.over, t, lang)}</p>;
      return (
        <p className="note">
          {t(NOTES[item.note])}
          {item.detail && <span>{item.detail}</span>}
          {(item.note === "interrupted" || item.note === "limit" || item.note === "cut") && <GoOn note={item} />}
        </p>
      );
    case "packed":
      return (
        <p className="note">
          {t(item.failed ? "对话未能压缩" : "对话已压缩")}
          <span>{item.failed ?? (lang === "zh" ? `原来 ${short(item.before)} tokens` : `from ${short(item.before)} tokens`)}</span>
        </p>
      );
    case "unread":
      return <Unread worker={item.worker} texts={item.texts} />;
    default:
      return null; // the turn draws what the user said and the end, a run the thoughts and steps
  }
});

/** Files shown on the card before the rest is only counted. */
const SHOWN = 6;

/** What the turn changed, at its end. */
function Changed({ files, unlisted }: { files: readonly Touched[]; unlisted: number }): ReactNode {
  const { t, lang } = useWords();
  const all = files.length + unlisted;
  const more = all - Math.min(files.length, SHOWN);
  const open = () => void review("task");
  return (
    <section className="changed" aria-label={t("改动")}>
      <div className="sum">
        <span>{lang === "zh" ? `${all} 个文件有改动` : `${all} ${all === 1 ? "file" : "files"} changed`}</span>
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

interface TurnProps {
  turn: Turn;
  live: boolean;
  going: boolean;
  last: boolean;
  unfold: boolean;
  /** What goes on has its steps in the line below (steps/running-line.tsx), so they have none here. */
  below: boolean;
  /** So many rows of the series in the line below stand here, above the plan. */
  risen: number;
  /** The series that the user has open, by its number. */
  opened: number;
  /** The item from which on all of it came while nobody looked; 0 when that is in no part of it. */
  news: number;
}

const sameItems = (a: Item[], b: Item[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * While it runs, all of it shows as it comes. Then what a new try had parted is one line of steps, unless the reader has
 * opened something meanwhile: what one looks at is not taken away. `live`: it is what the task works on now. `going`: it is part of
 * the task that runs, whose plan and workers stand below all of it (after/task-footer.tsx). `last`: no other comes after it. `unfold`:
 * nothing folds, and the lines stay open.
 */
export const TurnView = memo(
  function TurnView({ turn, live, going, last, unfold, below, risen, opened, news }: TurnProps): ReactNode {
    const { t, lang } = useWords();
    const [kept, setKept] = useState(unfold);
    const { user, items, notes, end, after } = turn;
    const project = useProject() ?? "";
    const drawn = drawnIn(items);
    const documents = useMemo(() => (going ? [] : documentsIn(items, project)), [items, project, going]);
    const all = parts(items);
    if (!kept && all.some((p) => p.id === opened)) setKept(true);
    const shown: Placed[] = going || kept ? all : folded(all);
    const said = toldIn(items);
    // The plan and the workers stand above the last words, which tell what came of them.
    const words = shown.findLastIndex((p) => p.item?.kind === "text");
    const at = words < shown.length - 1 || words < 0 ? shown.length : words;
    const fresh = news ? shown.findIndex((p) => p.id >= news && !p.away) : -1;
    const rows = shown.map((p, n) => {
      const newest = live && n === shown.length - 1;
      if (p.item?.kind === "note") return <Row key={p.id} item={p.item} live={false} />;
      const beneath = newest && below;
      const row = (
        <Motion key={p.id} on={!p.away && !(beneath && p.run && !risen)} kind="grow">
          {p.run ? (
            <Run
              items={beneath ? cutAfter(p.run.filter(worded), risen)[0] : newest ? p.run.filter(settled) : p.run}
              unfold={unfold || (!beneath && p.id === opened)}
            />
          ) : (
            <Row item={p.item} live={newest} />
          )}
        </Motion>
      );
      // Right below what the user said themselves it would tell them nothing.
      return n === fresh && shown.slice(0, n).some((q) => !q.away) ? [<NewsLine key="news" />, row] : row;
    });
    return (
      <>
        {user?.pictures && <Thumbs pictures={user.pictures} />}
        {user && <Mine text={besidePictures(user.text, user.pictures)} side={user.side} told={user.told} />}
        {(user?.missed || user?.reply !== undefined) && (
          <Reply text={user.reply ?? user.saying ?? (user.missed ? "" : null)} missed={user.missed} side={user.side} />
        )}
        {user?.unread && <p className="missed">{t("它已结束，未读到这条消息")}</p>}
        <div
          className="came"
          data-news={news > 0 || undefined}
          onClickCapture={(e) => going && (e.target as Element).closest("[aria-expanded]") && setKept(true)}
        >
          {rows.slice(0, at)}
          {user?.todos && !going && <Plan key="plan" todos={user.todos} last={last} />}
          {user?.team && !going && <Team key="team" mates={user.team} />}
          {rows.slice(at)}
        </div>
        {notes.map((i) => (
          <Row key={i.id} item={i} live={false} />
        ))}
        {drawn && <DrawnCard names={drawn} />}
        {documents.length > 0 && <DocumentCards documents={documents} project={project} />}
        {end?.files && <Changed files={end.files} unlisted={end.more ?? 0} />}
        {end && (said || end.took > 0) && (
          <div className="end">
            {said && <CopyButton text={said} />}
            {end.at > 0 && <time>{clock(end.at, Date.now(), lang)}</time>}
            {end.took > 0 && <span>{(lang === "zh" ? "用时 " : "Took ") + duration(end.took, lang)}</span>}
          </div>
        )}
        {after.map((i) => (
          <Row key={i.id} item={i} live={false} />
        ))}
      </>
    );
  },
  (a, b) =>
    a.live === b.live &&
    a.going === b.going &&
    a.last === b.last &&
    a.below === b.below &&
    a.risen === b.risen &&
    a.opened === b.opened &&
    a.news === b.news &&
    a.turn.user === b.turn.user &&
    a.turn.end === b.turn.end &&
    sameItems(a.turn.items, b.turn.items) &&
    sameItems(a.turn.notes, b.turn.notes) &&
    sameItems(a.turn.after, b.turn.after),
);
