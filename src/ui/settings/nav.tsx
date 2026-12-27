// The sidebar of the settings: a search, and the pages by group.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { GoneNote } from "../side/gone.tsx";
import type { Page, State } from "../state/state.ts";
import { leaveSettings, openSettings } from "../state/view.ts";
import { pagesFor, searched } from "./pages.ts";

export function SettingsNav({ page, state }: { page: Page; state: State }): ReactNode {
  const { t } = useWords();
  const { config, waiting, gone } = state;
  /** What the agent would remember, and asks about. */
  const asks = state.memory[state.project ?? ""]?.suggestions.length ?? 0;
  /** How much on a page waits for the user. */
  const count = (id: Page): number => (id === "servers" || id === "hooks" ? waiting[id] : id === "memory" ? asks : 0);
  const [text, setText] = useState("");
  const hits = text.trim() ? searched(text, config, t) : null;
  return (
    <nav className="rise" aria-label={t("设置")}>
      <button type="button" className="row strong" onClick={leaveSettings}>
        <Icon name="back" />
        {t("返回")}
      </button>
      <label className="seek">
        <Icon name="find" size={14} />
        <input
          type="search"
          aria-label={t("搜索设置")}
          placeholder={t("搜索设置")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            const first = hits?.[0];
            if (e.key === "Enter" && !e.nativeEvent.isComposing && first) openSettings(first.page.id, first.row);
            if (e.key !== "Escape" || !text) return;
            e.stopPropagation(); // the first Esc empties it, the next one leaves
            setText("");
          }}
        />
      </label>
      {hits ? (
        <div>
          {hits.map(({ page: p, row }) => (
            <button key={`${p.id} ${row}`} type="button" className="row icons" onClick={() => openSettings(p.id, row)}>
              <Icon name={p.icon} />
              <span className="cut">{t(row ?? p.name)}</span>
              {row && <span className="tail age">{t(p.name)}</span>}
            </button>
          ))}
          {!hits.length && <p className="nothing">{t("没有结果")}</p>}
        </div>
      ) : (
        <div>
          {pagesFor(config).map(({ group, pages }) => (
            <section key={group}>
              <h6>{t(group)}</h6>
              {pages.map(({ id, name, icon }) => (
                <button key={id} type="button" className="row icons" aria-current={id === page} onClick={() => openSettings(id)}>
                  <Icon name={icon} />
                  {t(name)}
                  <span className="fill" />
                  {count(id) > 0 && (
                    <span className={id === "memory" ? "wait calm" : "wait"} title={t(id === "memory" ? "待确认" : "待批准")}>
                      {count(id)}
                    </span>
                  )}
                </button>
              ))}
            </section>
          ))}
        </div>
      )}
      <GoneNote gone={gone} kind="grow" />
    </nav>
  );
}
