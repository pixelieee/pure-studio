// The memory: what the agent would remember, and the lines that every conversation begins with, for all projects and for this one.
import { type FormEvent, type ReactNode, useState } from "react";
import type { Level, Memory } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { fullness, linesOf, saidIn } from "../../memory/lines.ts";
import { Suggested } from "../../memory/suggestion.tsx";
import { exactLine } from "../../parts/exact.ts";
import { IconButton } from "../../parts/icons.tsx";
import { changeMemory } from "../../state/memory.ts";
import { forgetLine } from "../../state/undo.ts";
import type { Word } from "../../words.ts";
import { Group, Reveal } from "../rows.tsx";
import { Trouble, Waiting } from "./parts.tsx";

const TITLES: Record<Level, Word> = { global: "对所有项目", project: "这个项目" };

/** The last row, where one more line is written. */
function Adding({ project, level }: { project: string; level: Level }): ReactNode {
  const { t } = useWords();
  const [text, setText] = useState("");
  const [refused, setRefused] = useState("");
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const came = await changeMemory(project, { type: "remember", level, text });
    if ("refused" in came) setRefused(came.refused);
    else setText("");
  };
  return (
    <form className="setting remembered add-name" onSubmit={(e) => void add(e)}>
      <input
        aria-label={`${t(TITLES[level])} · ${t("添加一条")}`}
        placeholder={t("添加一条")}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setRefused("");
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !text) return;
          e.stopPropagation(); // the first Esc empties it, the next one leaves
          setText("");
          setRefused("");
        }}
      />
      {refused ? (
        <span className="hint bad" role="alert">
          {refused}
        </span>
      ) : (
        text.trim() && (
          <button type="submit" className="yes">
            {t("记住")}
          </button>
        )
      )}
    </form>
  );
}

export function MemoryPage({ project, memory, error }: { project: string; memory: Memory | undefined; error: string }): ReactNode {
  const { t } = useWords();
  if (!memory) return <Waiting error={error} />;
  const { files, suggestions, limit, off } = memory;
  return (
    <>
      {off && <p className="none">{t("记忆已在 pure 的设置里关闭，对话不会用到这些。")}</p>}
      {suggestions.length > 0 && (
        <Group title={t("建议")}>
          {suggestions.map((s) => (
            <Suggested key={s.id} one={s} change={(message) => changeMemory(project, message)} />
          ))}
        </Group>
      )}
      {files.map(({ level, path, text, bytes, problem }) => {
        const full = fullness(bytes, limit);
        return (
          <Group
            key={level}
            title={t(TITLES[level])}
            aside={
              <span className="right kept">
                {full > 0 && <span className="hint">{full > 100 ? t("超出上限，后面的不会用到") : `${t("已用")} ${full}%`}</span>}
                {bytes > 0 && <Reveal path={path} />}
              </span>
            }
          >
            {linesOf(text).map((line, i) => (
              <div key={`${i} ${line}`} className="setting remembered">
                <span className="said" title={saidIn(line).day}>
                  {exactLine(saidIn(line).text)}
                </span>
                <IconButton name="x" size={14} label={t("移除")} onClick={() => void forgetLine(project, level, line)} />
              </div>
            ))}
            {problem && full <= 100 ? <Trouble>{`${path} ${problem}`}</Trouble> : <Adding project={project} level={level} />}
          </Group>
        );
      })}
    </>
  );
}
