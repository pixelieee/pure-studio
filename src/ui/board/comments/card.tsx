// A comment that was clicked on: what was said there and answered, and what can be done with it.
import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { type Comment, unsentIn } from "../../../shared/comments.ts";
import { useWords } from "../../context.ts";
import { useKept } from "../../pane/kept.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { clock } from "../../words.ts";
import { Goes } from "./goes.tsx";

/** About how large it is at most, for finding its place, in px. */
export const CARD = { width: 300, height: 360 };

export function CommentCard({
  task,
  comment,
  agent,
  lost,
  waits,
  style,
  goes,
  setGoes,
  reply,
  sendAlong,
  done,
  drop,
  leave,
}: {
  task: string;
  comment: Comment;
  /** What the one who answers is called. */
  agent: string;
  lost: boolean;
  /** What is not sent yet goes with the next message. */
  waits: boolean;
  style: CSSProperties;
  goes: boolean;
  setGoes: (goes: boolean) => void;
  reply: (text: string) => void;
  sendAlong: () => void;
  done: (done: boolean) => void;
  drop: () => void;
  leave: () => void;
}): ReactNode {
  const { t, lang } = useWords();
  const [words, setWords] = useKept(`reply ${task} ${comment.id}`, "");
  const list = useRef<HTMLDivElement>(null);
  const { said } = comment;
  // biome-ignore lint/correctness/useExhaustiveDependencies: what was said last is seen, each time there is more
  useEffect(() => void list.current!.scrollTo({ top: list.current!.scrollHeight }), [said.length]);
  const say = () => {
    if (!words.trim()) return;
    reply(words.trim());
    setWords("");
  };
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") leave();
    else if (e.key === "Enter" && !e.shiftKey && (e.target as Element).localName === "textarea") say();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys of what is in it
    <div className="remark comment-card" style={style} onKeyDown={key}>
      <div className="about">
        <span className="cut" title={comment.named}>
          {comment.named}
        </span>
        <IconButton
          name={comment.done ? "undo" : "ok"}
          size={15}
          label={t(comment.done ? "重新打开评论" : "标记为已处理")}
          onClick={() => done(!comment.done)}
        />
        <IconButton name="trash" size={14} label={t("删除评论")} onClick={drop} />
        <IconButton name="x" size={15} label={t("关闭")} onClick={leave} />
      </div>
      {lost && <p className="lost">{t("所评论的元素当前不在页面中，此处是添加评论时的位置。")}</p>}
      <div className="said scroll" ref={list}>
        {said.map((s, i) => (
          <div key={i}>
            <small>
              <b>{s.by === "user" ? t("你") : agent}</b> {clock(s.time, Date.now(), lang)}
              {s.by === "user" && !s.sent && ` · ${t(waits ? "随下一条消息发送" : "未发送")}`}
            </small>
            <p>{s.text}</p>
          </div>
        ))}
        {!waits && unsentIn(comment).length > 0 && (
          <button type="button" className="along" onClick={sendAlong}>
            {t("加入下一条消息")}
          </button>
        )}
      </div>
      <div className="writes-it">
        <textarea rows={1} aria-label={t("回复")} placeholder={t("回复")} value={words} onChange={(e) => setWords(e.target.value)} />
        <button type="button" className="send" aria-label={t("回复")} title={t("回复")} disabled={!words.trim()} onClick={say}>
          <Icon name="up" size={15} />
        </button>
      </div>
      {words && <Goes on={goes} set={setGoes} />}
    </div>
  );
}
