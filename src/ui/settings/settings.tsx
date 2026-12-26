// The settings, one page at a time. Only what works is listed.
import { type ReactNode, useEffect, useRef } from "react";
import { ModeMenu } from "../compose/pickers.tsx";
import { useWords } from "../context.ts";
import { ANYWHERE, inTask, ON_TASK, type Shortcut } from "../keys.ts";
import { Menu } from "../parts/menu.tsx";
import { Middle } from "../parts/middle.tsx";
import { baseName } from "../parts/path.ts";
import { ProjectEntries } from "../side/project-entries.tsx";
import { aim, loadConfig, setDefaultMode } from "../state/settings.ts";
import type { Page, State } from "../state/state.ts";
import { sought } from "../state/view.ts";
import type { Word } from "../words.ts";
import { Agents } from "./agents.tsx";
import { Archived } from "./archived.tsx";
import { Context, Guarded } from "./config.tsx";
import { Hooks } from "./extensions/hooks.tsx";
import { InstructionFiles } from "./extensions/instructions.tsx";
import { Servers } from "./extensions/servers.tsx";
import { Skills } from "./extensions/skills.tsx";
import { General } from "./general.tsx";
import { pageOf } from "./pages.ts";
import { Group } from "./rows.tsx";
import { Services } from "./services.tsx";
import { UsagePage } from "./usage.tsx";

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
      {state.config && <Guarded config={state.config} />}
    </>
  );
}

const Keys = ({ title, list }: { title?: Word; list: Shortcut[] }): ReactNode => {
  const { t } = useWords();
  return (
    <Group {...(title ? { title: t(title) } : {})}>
      {list.map((k) => (
        <div key={k.name} className="setting">
          <span>{t(k.name)}</span>
          <span className="keys">
            {k.keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </span>
        </div>
      ))}
    </Group>
  );
};

/** Whose instructions, skills, servers and hooks are shown; the next task starts there too. */
function Projects({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { projects } = state.boot!.settings;
  if (projects.length < 2 || !state.project) return null;
  return (
    <Menu label={t("项目")} text={<Middle text={baseName(state.project)} />} icon="folder">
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

export function Settings({ state, page }: { state: State; page: Page }): ReactNode {
  const { t } = useWords();
  const { config } = state;
  const project = state.project ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project may set it otherwise
  useEffect(() => void loadConfig(), [project]);
  const { name, byProject } = pageOf(page);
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
    <div className="page scroll" key={page} ref={box}>
      <div className="title-row">
        <h1>{t(name)}</h1>
        {byProject && <Projects state={state} />}
      </div>
      {state.trouble && (
        <p className="trouble" role="alert">
          {state.trouble}
        </p>
      )}
      {page === "general" && <General state={state} />}
      {page === "keys" && (
        <>
          <Keys list={ANYWHERE} />
          <Keys title="当前任务" list={ON_TASK} />
          <Keys title="对话中" list={inTask(state.boot!.settings.enter)} />
        </>
      )}
      {page === "archived" && <Archived state={state} />}
      {page === "agents" && config && <Agents state={state} config={config} project={project} />}
      {page === "models" && <Services state={state} />}
      {page === "access" && <Access state={state} />}
      {page === "context" && config && <Context config={config} />}
      {page === "usage" && <UsagePage state={state} />}
      {page === "instructions" && <InstructionFiles project={project} />}
      {page === "skills" && <Skills project={project} />}
      {page === "servers" && <Servers project={project} />}
      {page === "hooks" && <Hooks project={project} />}
    </div>
  );
}
