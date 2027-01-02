// The page of a new task: the word in the water, ways to begin, the folder to work in and the message box.
import type { DragEvent, ReactNode } from "react";
import { Composer } from "../compose/composer.tsx";
import { useWords } from "../context.ts";
import { Broken } from "../parts/broken.tsx";
import { Icon, type IconName } from "../parts/icons.tsx";
import { Menu } from "../parts/menu.tsx";
import { ProjectEntries } from "../side/project-entries.tsx";
import { ProjectName } from "../side/project-name.tsx";
import type { State } from "../state/state.ts";
import { type } from "../state/tasks/messages.ts";
import { addProject, newTask } from "../state/tasks/tasks.ts";
import { openSettings } from "../state/view.ts";
import type { Word } from "../words.ts";
import { Branch } from "./branch.tsx";
import { Sea } from "./word.tsx";

/** Ways to begin. A click writes one into the message box; it is not sent. */
const IDEAS: [Word, IconName][] = [
  ["介绍这个项目的结构", "book"],
  ["审查未提交的改动", "eye"],
  ["找一个不稳定的测试，查清原因", "find"],
];

/** A folder that is dropped anywhere on the page becomes the project; pictures go on to the message box. */
function dropped(e: DragEvent): void {
  const folder = [...e.dataTransfer.items].find((i) => i.webkitGetAsEntry()?.isDirectory)?.getAsFile();
  if (!folder) return;
  e.preventDefault();
  e.stopPropagation();
  void addProject(folder);
}

/** The service that was chosen can't be used, and the agent takes no other in its place. */
function NoService({ why }: { why: string }): ReactNode {
  const { t } = useWords();
  return (
    <div className="unready">
      <Broken says={t("选中的模型服务无法使用")} detail={why} covered>
        <div className="remedies">
          <button type="button" onClick={() => openSettings("models")}>
            {t("模型服务")}
          </button>
        </div>
      </Broken>
    </div>
  );
}

export function Fresh({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const projects = state.boot?.settings.projects ?? [];
  // Until the agent has said whether it has a key, the first window shows neither question.
  if (!projects.length && !state.asked) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a place to drop a folder on; the button does the same
    <div
      className="fresh begin"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDropCapture={dropped}
      onDrop={(e) => e.preventDefault()}
    >
      <h1 className="unseen">{t("接下来做什么")}</h1>
      <Sea />
      {!state.chosen && state.fresh?.problem ? (
        <NoService why={state.fresh.problem} />
      ) : (
        <div className="ideas" inert={!!state.draft.trim() || state.pictures.length > 0}>
          {IDEAS.map(([idea, icon]) => (
            <button
              key={idea}
              type="button"
              onClick={() => {
                type(t(idea));
                document.getElementById("message")?.focus();
              }}
            >
              <Icon name={icon} />
              {t(idea)}
            </button>
          ))}
        </div>
      )}
      <div className="frame">
        <div className="where">
          {projects.length ? (
            <Menu label={t("项目")} text={<ProjectName path={state.project ?? ""} />} icon="folder">
              {(close) => (
                <ProjectEntries
                  projects={projects}
                  now={state.project}
                  pick={(p) => {
                    close();
                    newTask(p);
                  }}
                  add={() => {
                    close();
                    void addProject();
                  }}
                />
              )}
            </Menu>
          ) : (
            <button type="button" className="pick" onClick={() => void addProject()}>
              <Icon name="folder" size={15} />
              {t("选择文件夹")}
            </button>
          )}
          {state.project && <Branch key={state.project} project={state.project} />}
        </div>
        <Composer state={state} />
      </div>
    </div>
  );
}
