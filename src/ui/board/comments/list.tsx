// All comments of the board beside it: a click goes to the place of one.
import type { ReactNode } from "react";
import type { Comment } from "../../../shared/comments.ts";
import { useWords } from "../../context.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { numberOf } from "./acts.ts";

export function CommentList({
  comments,
  gone,
  open,
  all,
  setAll,
  go,
  leave,
}: {
  comments: readonly Comment[];
  /** Whether the shape that it is about is not on the board any more. */
  gone: (c: Comment) => boolean;
  open: string;
  /** Those that are done are shown as well. */
  all: boolean;
  setAll: (all: boolean) => void;
  go: (c: Comment) => void;
  leave: () => void;
}): ReactNode {
  const { t } = useWords();
  const some = comments.some((c) => c.done);
  const shown = comments.filter((c) => all || !c.done || c.news || c.id === open);
  return (
    <section className="comment-list" aria-label={t("评论")}>
      <h3>
        {t("评论")}
        <IconButton name="x" size={15} label={t("关闭")} onClick={leave} />
      </h3>
      {!comments.length && <p>{t("选择评论工具，然后点击白板上的位置，即可添加评论。")}</p>}
      {!!comments.length && !shown.length && <p>{t("评论均已处理。")}</p>}
      <div className="scroll">
        {shown.map((c) => (
          <button key={c.id} type="button" aria-current={c.id === open} className={c.done ? "is-done" : ""} onClick={() => go(c)}>
            <i className={`pin ${c.news ? "has-news" : ""}`}>{c.done ? <Icon name="ok" size={12} /> : numberOf(c)}</i>
            <span>
              <span className="cut">{c.said[0]?.text}</span>
              <small className="cut">{gone(c) ? t("所在图形已移除") : c.named}</small>
            </span>
          </button>
        ))}
      </div>
      {some && (
        <div className="sends-it">
          <button
            type="button"
            role="switch"
            className="switch"
            aria-checked={all}
            aria-label={t("显示已处理")}
            onClick={() => setAll(!all)}
          />
          <span>{t("显示已处理")}</span>
        </div>
      )}
    </section>
  );
}
