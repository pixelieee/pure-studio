// Something the agent would remember: its words, whom it is for, and yes or no. Only the click on yes writes it down.
import { type ReactNode, useState } from "react";
import { BOARD_SERVER } from "../../shared/board-tools.ts";
import type { Level, Suggestion } from "../../shared/config.ts";
import { useWords } from "../context.ts";
import { exactLine } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import type { Changed } from "../state/memory.ts";
import type { T, Word } from "../words.ts";

const LEVELS: [Level, Word][] = [
  ["project", "这个项目"],
  ["global", "所有项目"],
];

/** "mcp:docs" is a server that the user knows as "docs"; after ten of them pure says "and more". */
const source = (s: string, t: T): string => {
  const name = s.replace(/^mcp:/, "");
  if (name === BOARD_SERVER) return t("白板");
  return s === "and more" ? "…" : exactLine(name);
};

export function Suggested({
  one: { id, level, text, outside },
  marked = false,
  change,
}: {
  one: Suggestion;
  /** Its icon says what it is, where no title does. */
  marked?: boolean;
  /** Asks pure for a change, and says what came of it. */
  change: (message: Record<string, unknown>) => Promise<Changed>;
}): ReactNode {
  const { t } = useWords();
  const [whom, setWhom] = useState(level);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState("");
  const send = async (message: Record<string, unknown>) => {
    setBusy(true);
    const came = await change({ ...message, id });
    setRefused("refused" in came ? came.refused : "");
    setBusy(false);
  };
  return (
    <div className="suggested">
      {marked && <Icon name="bookmark" size={15} />}
      <p>
        {exactLine(text)}
        {outside.length > 0 && (
          <small>
            {t("这次对话读过外部内容")} · {outside.map((s) => source(s, t)).join(" · ")}
          </small>
        )}
        {refused && (
          <small className="bad" role="alert">
            {refused}
          </small>
        )}
      </p>
      <span className="right">
        <Menu label={t("为谁记住")} text={t(LEVELS.find(([l]) => l === whom)![1])}>
          {(close) =>
            LEVELS.map(([l, name]) => (
              <Entry
                key={l}
                name={t(name)}
                on={l === whom}
                pick={() => {
                  close();
                  setWhom(l);
                }}
              />
            ))
          }
        </Menu>
        <button type="button" disabled={busy} onClick={() => void send({ type: "drop_memory" })}>
          {t("不用")}
        </button>
        <button type="button" className="yes" disabled={busy} onClick={() => void send({ type: "accept_memory", level: whom, text })}>
          {t("记住")}
        </button>
      </span>
    </div>
  );
}
