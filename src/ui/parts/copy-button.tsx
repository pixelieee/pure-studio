// The button that copies a text and says so.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { copyText } from "./copy.ts";
import { IconButton } from "./icons.tsx";

export function CopyButton({ text }: { text: string }): ReactNode {
  const { t } = useWords();
  const [done, setDone] = useState(false);
  const copy = async () => {
    if (!(await copyText(text))) return;
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <IconButton name={done ? "ok" : "copy"} label={t(done ? "已复制" : "复制")} onClick={() => void copy()} size={15} className="quiet" />
  );
}
