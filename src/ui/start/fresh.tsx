// The page of a new task: the word in the water, ways to begin, the folder to work in and the message box.
import type { DragEvent, ReactNode } from "react";
import { Composer } from "../compose/composer.tsx";
import { useWords } from "../context.ts";
import { Icon, type IconName } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { baseName } from "../side/sidebar.tsx";
import { type } from "../state/messages.ts";
import type { State } from "../state/state.ts";
import { addProject, newTask } from "../state/tasks.ts";
import type { Word } from "../words.ts";
import { Sea } from "./word.tsx";

/** Ways to begin. A click writes one into the message box; it is not sent. */
const IDEAS: [Word, IconName][] = [
  ["带我看懂这个项目", "book"],
  ["审查还没提交的改动", "eye"],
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
      <div className="ideas">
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
      <div className="frame">
        <div className="where">
          {projects.length ? (
            <Menu label={t("项目")} text={baseName(state.project ?? "")} icon="folder">
              {(close) => (
                <>
                  {projects.map((p) => (
                    <Entry
                      key={p}
                      name={baseName(p)}
                      note={p}
                      on={p === state.project}
                      pick={() => {
                        close();
                        newTask(p);
                      }}
                    />
                  ))}
                  <Entry
                    name={t("打开文件夹")}
                    on={false}
                    pick={() => {
                      close();
                      void addProject();
                    }}
                  />
                </>
              )}
            </Menu>
          ) : (
            <button type="button" className="pick" onClick={() => void addProject()}>
              <Icon name="folder" size={15} />
              {t("选择文件夹")}
            </button>
          )}
        </div>
        <Composer state={state} />
      </div>
    </div>
  );
}
