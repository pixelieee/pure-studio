// Saying something about what one pointed at: words of the conversation, or a thing in a web page. What it is stands
// above, and the field below it is there to be written in from the start.
import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";

/** About how large it is, for finding its place, in px. */
export const REMARK = { width: 340, height: 124 };

/**
 * `was`: what is written already. `writes` hears of every change, `done` gets the words, "" for none, and `leave` ends it
 * without them.
 */
export function Remark({
  about,
  picture,
  was = "",
  style,
  writes,
  does,
  done,
  leave,
  children,
}: {
  about: string;
  picture?: string | undefined;
  was?: string;
  style: CSSProperties;
  writes?: (words: string) => void;
  /** What its button does; without that it puts the words into the message. */
  does?: string;
  done: (words: string) => void;
  leave: () => void;
  /** What stands below the field. */
  children?: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const [words, setWords] = useState(was);
  const ready = useRef(false);
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") leave();
    else if (e.key === "Enter" && !e.shiftKey) done(words.trim());
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className="remark" style={style}>
      <div className="about">
        {picture && <img src={picture} alt="" />}
        <span className="quoted">{about}</span>
      </div>
      <div className="writes-it">
        <textarea
          ref={(box) => {
            if (!box || ready.current) return;
            ready.current = true;
            box.focus({ preventScroll: true });
            box.setSelectionRange(box.value.length, box.value.length);
          }}
          rows={1}
          aria-label={t("评论")}
          placeholder={t("添加评论")}
          value={words}
          onChange={(e) => {
            setWords(e.target.value);
            writes?.(e.target.value);
          }}
          onKeyDown={key}
        />
        <button type="button" className="send" aria-label={t("添加")} title={does ?? t("添加到消息")} onClick={() => done(words.trim())}>
          <Icon name="up" size={15} />
        </button>
      </div>
      {children}
    </div>
  );
}
