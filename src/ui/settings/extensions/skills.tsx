// The skills: which there are, which of them the agent may use, and how to get another one.
import { type ReactNode, useState } from "react";
import type { Skill } from "../../../shared/config.ts";
import { useWords } from "../../context.ts";
import { type } from "../../state/tasks/messages.ts";
import { newTask } from "../../state/tasks/tasks.ts";
import { Reveal } from "../rows.tsx";
import { useAgent } from "./ask-agent.ts";
import { BringSkills } from "./bring-skills.tsx";
import { Row, Sources, Toggle, Trouble, Waiting } from "./parts.tsx";

export function Skills({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { data, error, busy, send } = useAgent<{ skills: Skill[]; problems?: string[] }>({ type: "skills", reload: true }, project);
  const [adds, setAdds] = useState(false);
  if (!data) return <Waiting error={error} />;
  /** A skill is a text; the agent writes it better than a form could ask for it. */
  const write = () => {
    newTask();
    type(t("在 ~/.pure/skills 里新建一个技能，用来"));
  };
  return (
    <>
      <Trouble>{error}</Trouble>
      <Sources
        project={project}
        all={data.skills}
        none={t("把常用流程写成技能，agent 会在需要时使用，你也可以用 / 调用。")}
        add={() => setAdds(true)}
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
      {adds && <BringSkills write={write} done={() => void send({ type: "skills", reload: true })} close={() => setAdds(false)} />}
      {data.problems?.map((p) => (
        <Trouble key={p}>{p}</Trouble>
      ))}
    </>
  );
}
