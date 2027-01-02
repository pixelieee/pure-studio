// The instructions: what the user tells the agent for every project, and the files that a project brings.
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Instructions, OwnInstructions } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import type { Word } from "../../words.ts";
import { Group, Reveal } from "../rows.tsx";
import { useAgent } from "./ask-agent.ts";
import { Row, Trouble, Waiting } from "./parts.tsx";

/** Why a file is not read; the others are not worth a word. */
const SKIPPED: Record<string, Word> = {
  shadowed: "未读取：同一目录有 AGENTS.md",
  budget: "未读取：前面的文件已达上限",
  "too-large": "未读取：文件太大",
  "outside-root": "未读取：不在项目内",
  unreadable: "无法读取",
};

/** The user's own, written here. */
function Own({ data, error, busy, send }: ReturnType<typeof useAgent<OwnInstructions>> & { data: OwnInstructions }): ReactNode {
  const { t } = useWords();
  const [text, setText] = useState(data.text);
  // The file as it is now comes in, but never over what was typed and not saved yet.
  const before = useRef(data.text);
  useEffect(() => {
    const was = before.current;
    before.current = data.text;
    setText((now) => (now === was ? data.text : now));
  }, [data.text]);
  const changed = text !== data.text;
  return (
    <section>
      <h2>{t("对所有项目")}</h2>
      <textarea
        className="wording scroll"
        aria-label={t("对所有项目")}
        placeholder={t("比如：用中文回答；提交前先跑测试。")}
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="wording-foot">
        <span className="hint mono cut" title={data.file}>
          {data.file}
        </span>
        {changed && (
          <>
            <button type="button" className="plain" onClick={() => setText(data.text)}>
              {t("取消")}
            </button>
            <button
              type="button"
              className="main"
              disabled={busy}
              onClick={() => void send({ type: "save_user_instructions", text, version: data.version })}
            >
              {t("保存")}
            </button>
          </>
        )}
      </div>
      <Trouble>{error}</Trouble>
    </section>
  );
}

export function InstructionFiles({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error } = useAgent<Instructions>({ type: "instructions" }, project);
  // A pure that can't write them does not know the question.
  const own = useAgent<OwnInstructions>({ type: "user_instructions" }, null);
  if (!data) return <Waiting error={error} />;
  const short = (path: string) => (path.startsWith(project) ? path.slice(project.length + 1) : path);
  const all = [
    ...data.files.map((f) => ({ ...f, note: f.truncated ? t("过长，只读取开头部分") : "" })),
    ...data.skipped
      .filter((f) => SKIPPED[f.reason])
      .map((f) => ({ path: f.path, source: f.path.startsWith(project) ? "project" : "user", note: t(SKIPPED[f.reason]!) })),
  ].filter((f) => f.source === "project" || !own.data);
  return (
    <>
      {own.data && <Own {...own} data={own.data} />}
      <Group title={t("这个项目")}>
        {all.map((f) => (
          <Row key={f.path} mono name={short(f.path)} note={f.note}>
            <Reveal project={f.source === "project" ? project : undefined} path={f.path} />
          </Row>
        ))}
        {!all.length && <p className="empty">{t("还没有。项目里的 AGENTS.md，每次对话开始时它都会先读。")}</p>}
      </Group>
    </>
  );
}
