// The skills: which there are, which of them the agent may use, and how to get another one.
import type { ReactNode } from "react";
import type { Skill } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { type } from "../../state/messages.ts";
import { newTask } from "../../state/tasks.ts";
import { useAgent } from "../agent.ts";
import { Reveal } from "../rows.tsx";
import { Row, Sources, Toggle, Trouble, Waiting } from "./parts.tsx";

export function Skills({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error, busy, send } = useAgent<{ skills: Skill[]; problems?: string[] }>({ type: "skills", reload: true }, project);
  if (!data) return <Waiting error={error} />;
  /** A skill is a text; the agent writes it better than a form could ask for it. */
  const add = () => {
    newTask();
    type(t("在 ~/.pure/skills 里新建一个技能，用来"));
  };
  return (
    <>
      <Trouble>{error}</Trouble>
      <Sources
        project={project}
        all={data.skills}
        none={t("把常做的事写成技能，agent 需要时会自己用，你也可以用 / 叫它。")}
        add={add}
        row={(s) => (
          <Row key={s.path} name={s.name} note={s.description} off={s.enabled === false} brief>
            <Reveal project={s.source === "project" ? project : undefined} path={s.path} />
            <Toggle
              name={s.name}
              on={s.enabled !== false}
              busy={busy}
              set={(on) => void send({ type: "enable_skill", name: s.name, enabled: on })}
            />
          </Row>
        )}
      />
      {data.problems?.map((p) => (
        <Trouble key={p}>{p}</Trouble>
      ))}
    </>
  );
}
