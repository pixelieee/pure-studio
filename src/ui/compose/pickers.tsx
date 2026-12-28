// The choices in the message box about what the agent may do: how much unasked, and whether it shares the work.
import { type ReactNode, useState } from "react";
import type { AgentState, Mode } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Icon, type IconName } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Sure } from "../parts/sure.tsx";
import { configure } from "../state/settings.ts";
import type { Word } from "../words.ts";

const MODES: [Mode, Word, Word, IconName][] = [
  ["ask", "手动批准", "改文件、运行命令前都会询问", "hand"],
  ["accept-edits", "自动编辑", "直接改文件，运行命令前询问", "pen"],
  ["plan", "计划模式", "只读文件、给出方案，不做改动", "list"],
  ["auto", "全自动", "不再询问，受保护的文件除外", "bolt"],
];

/** What the agent may do unasked. `scope` says what full auto means and for which tasks the choice counts. */
export function ModeMenu({
  now,
  scope,
  pick,
  className = "",
  icon = false,
  only,
  rules = false,
}: {
  now: Mode;
  scope: Word;
  /** Those that another agent has; without it all of them. */
  only?: readonly Mode[] | undefined;
  /** That agent's own settings may let some things through. */
  rules?: boolean | undefined;
  pick: (mode: Mode) => void;
  className?: string;
  icon?: boolean;
}): ReactNode {
  const { t } = useWords();
  // Full auto is asked about once more: nothing that lets it do everything happens with one click.
  const [sure, setSure] = useState(false);
  const [, name, , sign] = MODES.find(([m]) => m === now) ?? MODES[0]!;
  return (
    <>
      <Menu
        label={t("权限模式")}
        text={t(name)}
        className={`${className} ${now === "auto" ? "hot" : ""}`}
        {...(icon ? { icon: sign } : {})}
      >
        {(close) =>
          MODES.filter(([mode]) => !only || only.includes(mode)).map(([mode, title, note, sign]) => (
            <Entry
              key={mode}
              name={t(title)}
              icon={sign}
              tip={t(only && mode === "auto" ? "不再询问" : note)}
              {...(rules && mode === "ask" && { note: t("它自己的设置允许的除外") })}
              on={mode === now}
              pick={() => {
                close();
                if (mode === "auto" && now !== "auto") setSure(true);
                else pick(mode);
              }}
            />
          ))
        }
      </Menu>
      {sure && <Sure title={t("开启全自动？")} text={t(scope)} yes={t("开启")} act={() => pick("auto")} close={() => setSure(false)} />}
    </>
  );
}

/** One without modes has nothing to choose, and what it does unasked is not known here. */
export const ModePicker = ({ agent: { mode, guest } }: { agent: AgentState }): ReactNode =>
  guest?.modes.length === 0 ? null : (
    <ModeMenu
      icon
      now={mode}
      only={guest?.modes}
      rules={guest?.rules}
      scope={
        guest
          ? "它会直接改文件、运行命令，不再询问你。只对这个任务生效。"
          : "它会直接运行命令，不再询问你。只对这个任务生效；改受保护的文件时仍会问。"
      }
      pick={(mode) => void configure({ mode })}
    />
  );

/** Stands in the message box while the work may be shared among agents; a click ends that. It is turned on in the menu of the plus. */
export function SwarmOn({ running }: { running: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <button
      type="button"
      className="swarm"
      aria-label={t("关闭 Swarm")}
      title={t(running ? "任务结束后才能开关 Swarm" : "关闭 Swarm")}
      disabled={running}
      onClick={() => void configure({ swarm: false })}
    >
      <Icon name="crew" size={15} />
      {t("Swarm")}
      {!running && <Icon name="x" size={12} />}
    </button>
  );
}
