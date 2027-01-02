// What was just done where nothing else shows it: something was copied by an entry of a menu, or a file was saved. The window
// says so for a moment.
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import { useWords } from "../context.ts";
import { copyText } from "./copy.ts";
import { Icon } from "./icons.tsx";
import { Motion } from "./motion.tsx";
import { useOver } from "./over.ts";

/** How long it is there, in ms; longer where there is something to click on. */
const TIME = 1800;
const LONG = 6000;
type Said = { does: "copied" | "refused" | "unsaved" | "making" } | { does: "saved"; name: string };
let said: Said | null = null;
let last: Said = { does: "copied" };
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const put = (next: Said | null): void => {
  said = next;
  if (next) last = next;
  for (const l of listeners) l();
};
const say = (next: Said, time = TIME): void => {
  clearTimeout(timer);
  put(next);
  timer = setTimeout(() => put(null), time);
};

export async function copyAndSay(text: string): Promise<void> {
  say({ does: (await copyText(text)) ? "copied" : "refused" });
}

/** What is to be saved is being made: said when it takes longer than this, in ms, until the call that this gives. */
const SOON = 300;
export function sayWorks(): () => void {
  let over = false;
  const soon = setTimeout(() => !over && say({ does: "making" }, 60_000), SOON);
  return () => {
    over = true;
    clearTimeout(soon);
    if (said?.does === "making") put(null);
  };
}

const watch = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const WORDS = { copied: "已复制", refused: "复制失败，请重试", unsaved: "保存失败，请重试", making: "正在准备文件…" } as const;

export function CopiedNote(): ReactNode {
  const { t, lang } = useWords();
  const now = useSyncExternalStore(watch, () => said);
  useEffect(() => window.studio.onSaved((name) => (name ? say({ does: "saved", name }, LONG) : say({ does: "unsaved" }, LONG))), []);
  useOver(!!now);
  const good = last.does === "copied" || last.does === "saved";
  return (
    <div className={`copied ${last.does === "copied" || last.does === "refused" ? "" : "at-pane"}`} role="status">
      <Motion on={!!now} kind="float">
        <p>
          {last.does !== "making" && <Icon name={good ? "ok" : "alert"} size={15} />}
          {last.does === "saved" ? (
            <>
              <span className="cut">{lang === "zh" ? `已保存 ${last.name}` : `Saved ${last.name}`}</span>
              <button
                type="button"
                className="link"
                onClick={() => {
                  put(null);
                  void window.studio.revealSaved();
                }}
              >
                {t("在文件夹中显示")}
              </button>
            </>
          ) : (
            t(WORDS[last.does])
          )}
        </p>
      </Motion>
    </div>
  );
}
