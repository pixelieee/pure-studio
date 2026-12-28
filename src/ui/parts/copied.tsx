// What an entry of a menu copied: the menu is gone by then, so the window says for a moment that it is done.
import { type ReactNode, useSyncExternalStore } from "react";
import { useWords } from "../context.ts";
import { copyText } from "./copy.ts";
import { Icon } from "./icons.tsx";
import { Motion } from "./motion.tsx";
import { useOver } from "./over.ts";

const TIME = 1800;
type Said = "" | "done" | "refused";
let said: Said = "";
let last: Said = "done";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const say = (next: Said): void => {
  said = next;
  if (next) last = next;
  for (const l of listeners) l();
};

export async function copyAndSay(text: string): Promise<void> {
  const done = await copyText(text);
  clearTimeout(timer);
  say(done ? "done" : "refused");
  timer = setTimeout(() => say(""), TIME);
}

const watch = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function CopiedNote(): ReactNode {
  const { t } = useWords();
  const now = useSyncExternalStore(watch, () => said);
  useOver(!!now);
  return (
    <div className="copied" role="status">
      <Motion on={!!now} kind="float">
        <p>
          <Icon name={last === "done" ? "ok" : "alert"} size={15} />
          {t(last === "done" ? "已复制" : "没能复制，请再试一次")}
        </p>
      </Motion>
    </div>
  );
}
