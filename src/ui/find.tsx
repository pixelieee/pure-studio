// Ctrl+K: one box that finds a task in any project, archived ones too, and everything the window can do.
import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "./context.ts";
import { Icon, type IconName } from "./parts/icons.tsx";
import { pagesFor } from "./settings/pages.ts";
import { baseName } from "./side/sidebar.tsx";
import { save } from "./state/settings.ts";
import { front, type State } from "./state/state.ts";
import { addProject, newTask, openSaved, show } from "./state/tasks.ts";
import { closeFind, openSettings, review } from "./state/view.ts";
import { age, type T } from "./words.ts";

interface Hit {
  key: string;
  name: string;
  /** Said in grey behind the name, and searched too. */
  note: string;
  icon?: IconName;
  run: () => void;
}

/** Tasks shown while nothing is typed, and at most. */
const RECENT = 6;
const MOST = 40;

function tasks(state: State, t: T, lang: "zh" | "en"): Hit[] {
  const { projects, archived } = state.boot!.settings;
  const here = new Set(state.tasks.map((k) => k.state?.session));
  const away = new Set(archived);
  const time = Date.now();
  const saved = projects
    .flatMap((p) => (state.saved[p] ?? []).filter((s) => !here.has(s.id)).map((s) => ({ s, p })))
    .sort((a, b) => Number(away.has(a.s.id)) - Number(away.has(b.s.id)) || b.s.updated - a.s.updated);
  return [
    ...state.tasks.toReversed().map((k) => ({ key: k.id, name: k.title, note: baseName(k.project), run: () => show(k.id) })),
    ...saved.map(({ s, p }) => ({
      key: s.id,
      name: s.title,
      note: `${baseName(p)} · ${away.has(s.id) ? t("已归档") : age(s.updated, time, lang)}`,
      run: () => void openSaved(s, p),
    })),
  ];
}

function commands(state: State, t: T, text: string): Hit[] {
  const one = (name: string, icon: IconName, run: () => void, note = ""): Hit => ({ key: `${name} ${note}`, name, icon, note, run });
  return [
    one(t("新任务"), "plus", () => newTask(), "Ctrl N"),
    ...(front(state) ? [one(t("查看改动"), "right", () => void review(), "Ctrl Shift D")] : []),
    one(t("打开文件夹"), "folder", () => void addProject()),
    // All of them only for who looks for one.
    ...pagesFor(!!state.config).flatMap(({ pages }) =>
      pages.flatMap((p) => [
        ...(text || ["general", "models", "keys"].includes(p.id) ? [one(t(p.name), p.icon, () => openSettings(p.id), t("设置"))] : []),
        ...(text ? p.rows.map((r) => one(t(r), p.icon, () => openSettings(p.id, r), `${t("设置")} · ${t(p.name)}`)) : []),
      ]),
    ),
    one(t("浅色"), "sun", () => save({ theme: "light" }), t("主题")),
    one(t("深色"), "moon", () => save({ theme: "dark" }), t("主题")),
  ];
}

/** Every word typed has to be there; a name that begins with the text comes first. */
function matching(hits: Hit[], text: string): Hit[] {
  const typed = text.trim().toLowerCase();
  const words = typed.split(/\s+/);
  const found = hits.filter((h) => words.every((w) => `${h.name} ${h.note}`.toLowerCase().includes(w)));
  const first = (h: Hit) => h.name.toLowerCase().startsWith(typed);
  return [...found.filter(first), ...found.filter((h) => !first(h))];
}

/** Closed without a choice: on with the message. */
const leave = () => {
  closeFind();
  document.getElementById("message")?.focus();
};

export function Find({ state }: { state: State }): ReactNode {
  const { t, lang } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  // Before the first frame: what is typed right after the shortcut must not go astray.
  useLayoutEffect(() => box.current?.showModal(), []);
  const found = matching(tasks(state, t, lang), text).slice(0, text.trim() ? MOST : RECENT);
  const doing = matching(commands(state, t, text.trim()), text);
  const all = [...found, ...doing];
  const pick = (hit: Hit | undefined) => {
    if (!hit) return;
    closeFind();
    hit.run();
  };
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && all.length) {
      const next = (at + step + all.length) % all.length;
      setAt(next);
      document.getElementById(`hit${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") pick(all[at]);
    else if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) leave();
    else return;
    e.preventDefault();
  };
  const rows = (hits: Hit[], from: number) =>
    hits.map((h, i) => (
      // The box keeps the focus and has the keys; the pointer needs only the click.
      // biome-ignore lint/a11y/useKeyWithClickEvents: see above
      // biome-ignore lint/a11y/useFocusableInteractive: see above
      <div
        key={h.key}
        id={`hit${from + i}`}
        role="option"
        className="hit"
        aria-selected={from + i === at}
        onMouseMove={() => setAt(from + i)}
        onClick={() => pick(h)}
      >
        {h.icon && <Icon name={h.icon} />}
        <span className="cut">{h.name}</span>
        <small>{h.note}</small>
      </div>
    ));
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc
    <dialog ref={box} className="find" aria-label={t("搜索")} onClose={leave} onClick={(e) => e.target === box.current && leave()}>
      <div>
        <label>
          <Icon name="find" />
          <input
            role="combobox"
            aria-label={t("搜索")}
            aria-expanded="true"
            aria-controls="hits"
            aria-activedescendant={all.length ? `hit${at}` : undefined}
            placeholder={t("搜索任务和命令")}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
            onKeyDown={key}
          />
        </label>
        <div id="hits" role="listbox" aria-label={t("搜索")} className="scroll">
          {!!found.length && <h6>{t("任务")}</h6>}
          {rows(found, 0)}
          {!!doing.length && <h6>{t("命令")}</h6>}
          {rows(doing, found.length)}
          {!all.length && <p>{t("没有找到")}</p>}
        </div>
      </div>
    </dialog>
  );
}
