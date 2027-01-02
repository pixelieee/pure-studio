// Writing an agent of the user's own: when it is used, what it may use, and what it should do.
import { type ReactNode, useState } from "react";
import type { SubAgent } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { Seg } from "../../parts/seg.tsx";
import { NameField, WritingForm } from "../extensions/writing-form.tsx";

const READING = ["read", "ls", "glob", "grep"];
const onlyReads = (tools: readonly string[]) => tools.every((t) => READING.includes(t));

/** `was`: the agent as it is, when one is changed. `taken`: names that another one has. */
export function AgentForm({
  was,
  taken,
  error,
  close,
  save,
}: {
  was: SubAgent | null;
  taken: readonly string[];
  error: string;
  close: () => void;
  save: (agent: Partial<SubAgent>) => Promise<boolean>;
}): ReactNode {
  const { t } = useWords();
  const [name, setName] = useState(was?.name ?? "");
  const [description, setDescription] = useState(was?.description ?? "");
  const [prompt, setPrompt] = useState(was?.prompt ?? "");
  // A choice of tools made elsewhere stays as it is until another one is picked.
  const [tools, setTools] = useState(was?.tools);
  const doubled = name !== was?.name && taken.includes(name);
  const ready = /^[a-z0-9_-]+$/.test(name) && !doubled && !!description.trim() && !!prompt.trim();
  const keep = () => {
    const { model, effort } = was ?? {};
    return save({
      name,
      description: description.trim(),
      prompt: prompt.trim(),
      ...(tools && { tools }),
      ...(model && { model }),
      ...(effort && { effort }),
    });
  };
  return (
    <WritingForm label={was?.name ?? t("添加 agent")} ready={ready} error={error} close={close} save={keep}>
      <NameField name={name} doubled={doubled} example="reviewer" mono set={(v) => setName(v.toLowerCase().replace(/\s+/g, "-"))} />
      <label className="field">
        <span>{t("适用场景")}</span>
        <input
          value={description}
          placeholder={t("审查改动，找出问题和漏掉的测试")}
          autoComplete="off"
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="field">
        <span>{t("能用的工具")}</span>
        <Seg
          label={t("能用的工具")}
          value={!tools ? "all" : onlyReads(tools) ? "reads" : null}
          options={[
            ["all", t("全部工具")],
            ["reads", t("只读")],
          ]}
          pick={(v) => setTools(v === "all" ? undefined : READING)}
        />
      </div>
      <label className="field">
        <span>{t("工作说明")}</span>
        <textarea className="scroll" value={prompt} rows={5} spellCheck={false} onChange={(e) => setPrompt(e.target.value)} />
      </label>
    </WritingForm>
  );
}
