// One thing asked and what came of it: the message, the work, the answer, and how it ended.
import { memo, type ReactNode, useState } from "react";
import type { FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Team } from "../crew/team.tsx";
import { FileName } from "../pane/file-name.tsx";
import { Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { Count, total } from "../review/review.tsx";
import { review } from "../state/view.ts";
import { clock, duration, tally, type Word } from "../words.ts";
import { Failure } from "./failure.tsx";
import { CopyButton, Prose } from "./prose.tsx";
import { Mine, Reply } from "./reply.tsx";
import { type Quiet, Run } from "./steps.tsx";
import type { Item, Note, Turn } from "./thread.ts";
import { Thumbs } from "./thumbs.tsx";

const NOTES: Record<Note, Word> = {
  failed: "失败",
  retry: "网络不稳，正在重试",
  interrupted: "已停止",
  limit: "已达上限，任务停止",
  refused: "未继续",
  ended: "pure 意外退出",
};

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

/** A thought that still goes on shows below the line that says so (now.tsx). */
const settled = (i: Quiet) => i.kind === "steps" || i.took > 0;

function Rows({ items, live }: { items: readonly Item[]; live: boolean }): ReactNode {
  const parts = gathered(items);
  return parts.map((p, n) =>
    Array.isArray(p) ? (
      <Run key={p[0]!.id} items={live && n === parts.length - 1 ? p.filter(settled) : p} />
    ) : (
      <Row key={p.id} item={p} live={live && n === parts.length - 1} />
    ),
  );
}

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

/** While it runs all of it shows; then the work folds behind one line, and the answer stays below it. */
export const TurnView = memo(
  function TurnView({ turn, live, unfold }: { turn: Turn; live: boolean; unfold: boolean }): ReactNode {
    const { t, lang } = useWords();
    const [open, setOpen] = useState(unfold);
    const { user, work, answer, notes, end } = turn;
    const said = answer.map((i) => (i.kind === "text" ? i.text : "")).join("\n\n");
    const took = end?.took ? (lang === "zh" ? "用时 " : "Took ") + duration(end.took, lang) : "";
    const steps = () => work.flatMap((i) => (i.kind === "steps" ? i.steps : []));
    const folds = !live && work.length > 0;
    return (
      <>
        {user?.pictures && <Thumbs pictures={user.pictures} />}
        {user?.text && <Mine text={user.text} side={user.side} />}
        {(user?.missed || user?.reply !== undefined) && (
          <Reply text={user.reply ?? (user.missed ? "" : null)} missed={user.missed} side={user.side} />
        )}
        <div className={folds ? "past" : "present"}>
          {folds && (
            <button type="button" className="fold" onClick={() => setOpen(!open)} aria-expanded={open}>
              <span>{(user?.team && shared(user.team.length, lang)) || took || tally(steps(), lang) || t("过程")}</span>
              <Icon name="next" size={14} />
            </button>
          )}
          <Motion on={live || open} kind="grow">
            <div className="work">
              <Rows items={work} live={live && !answer.length} />
            </div>
          </Motion>
        </div>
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
