// The settings, one page at a time. Only what works is listed.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { ModeMenu } from "../compose/pickers.tsx";
import { useWords } from "../context.ts";
import { Menu } from "../parts/menu.tsx";
import { Soon } from "../parts/soon.tsx";
import { ProjectEntries } from "../side/project-entries.tsx";
import { ProjectName } from "../side/project-name.tsx";
import { loadMemory } from "../state/memory.ts";
import { aim, loadConfig, setBrowse, setDefaultMode } from "../state/settings.ts";
import type { Page, State } from "../state/state.ts";
import { sought } from "../state/view.ts";
import { toldPlainly } from "../talk/after/failure-text.ts";
import type { Word } from "../words.ts";
import { Agents } from "./agents/agents.tsx";
import { Archived } from "./archived.tsx";
import { Context, Guarded } from "./config.tsx";
import { Hooks } from "./extensions/hooks.tsx";
import { InstructionFiles } from "./extensions/instructions.tsx";
import { MemoryPage } from "./extensions/memory.tsx";
import { Waiting } from "./extensions/parts.tsx";
import { Servers } from "./extensions/servers.tsx";
import { Skills } from "./extensions/skills.tsx";
import { General } from "./general.tsx";
import { Services } from "./models/services.tsx";
import { pageOf } from "./pages.ts";
import { Group, Switch } from "./rows.tsx";
import { Shortcuts } from "./shortcuts.tsx";
import { UsagePage } from "./usage/usage.tsx";

function Access({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  return (
    <>
      <Group title={t("新任务")} foot={t("读文件从不询问。每个任务还可以在输入框里单独改。")}>
        <div className="setting">
          <span>{t("权限模式")}</span>
          <ModeMenu
            className="plain"
            now={state.boot!.settings.mode}
            scope="它会直接运行命令，不再询问你。以后的新任务都会这样；改受保护的文件时仍会问。"
            pick={setDefaultMode}
          />
        </div>
      </Group>
      <Group title={t("浏览器")}>
        <Switch name={t("Agent 使用内置浏览器")} on={state.boot!.settings.browse} set={setBrowse} />
      </Group>
      {state.config ? <Guarded config={state.config} /> : state.config === undefined && <Soon />}
    </>
  );
}

/** Whose instructions, skills, servers and hooks are shown; the next task starts there too. */
function Projects({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { projects } = state.boot!.settings;
  if (projects.length < 2 || !state.project) return null;
  return (
    <Menu label={t("项目")} text={<ProjectName path={state.project} />} icon="folder">
      {(close) => (
        <ProjectEntries
          projects={projects}
          now={state.project}
          pick={(p) => {
            close();
            aim(p);
          }}
        />
      )}
    </Menu>
  );
}

/** The pages that only the agent can fill. `unread`: why what is remembered could not be read, or "". */
function OfAgent({ state, page, project, unread }: { state: State; page: Page; project: string; unread: string }): ReactNode {
  const { config, untold } = state;
  const waiting = <Waiting error={untold?.why ?? ""} />;
  switch (page) {
    case "agents":
      return config ? <Agents state={state} config={config} project={project} /> : waiting;
    case "context":
      return config ? <Context config={config} /> : waiting;
    case "memory":
      return config ? <MemoryPage project={project} memory={state.memory[project]} error={unread} /> : waiting;
    case "usage":
      return <UsagePage state={state} />;
    case "instructions":
      return <InstructionFiles project={project} />;
    case "skills":
      return <Skills project={project} />;
    case "servers":
      return <Servers project={project} />;
    case "hooks":
      return <Hooks project={project} />;
    default:
      return null;
  }
}

export function Settings({ state, page }: { state: State; page: Page }): ReactNode {
  const { t } = useWords();
  const { config } = state;
  const project = state.project ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project may set it otherwise
  useEffect(() => void loadConfig(), [project]);
  const remembers = !!config?.memory;
  const [unread, setUnread] = useState("");
  const reads = page === "memory";
  // For the count beside its name, and again for who looks: a task may have suggested more meanwhile.
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when the page is opened
  useEffect(() => {
    if (!remembers || !project) return;
    let current = true;
    setUnread("");
    void loadMemory(project).then((why) => current && setUnread(why));
    return () => {
      current = false;
    };
  }, [remembers, project, reads]);
  const { name, byProject, config: ofAgent, memory: ofMemory } = pageOf(page);
  // It was opened before the agent had said that it does not have it.
  const older = (ofAgent && config === null && state.untold?.older) || (ofMemory && config && !config.memory);
  const box = useRef<HTMLDivElement>(null);
  // Lead to the row that was searched for. Some rows are there only once the agent has answered.
  useEffect(() => {
    if (!state.sought) return;
    const rows = [...box.current!.querySelectorAll(".setting, h2")];
    const row = rows.find((r) => r.textContent.startsWith(t(state.sought as Word)));
    if (!row) return;
    row.scrollIntoView({ block: "center" });
    row.classList.add("sought");
    sought();
  });
  return (
    <div className="sheet" key={page}>
      <div className="top title-row">
        <h1>{t(name)}</h1>
        {byProject && <Projects state={state} />}
      </div>
      <div className="page scroll" ref={box}>
        {state.trouble && (
          <p className="trouble" role="alert">
            {toldPlainly(state.trouble, t)}
          </p>
        )}
        {page === "general" && <General state={state} />}
        {page === "keys" && <Shortcuts settings={state.boot!.settings} />}
        {page === "archived" && <Archived state={state} />}
        {older ? <p className="none">{t("这个版本的 pure 还没有这一项")}</p> : <OfAgent {...{ state, page, project, unread }} />}
        {page === "models" && <Services state={state} />}
        {page === "access" && <Access state={state} />}
      </div>
    </div>
  );
}
