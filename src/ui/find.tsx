// Ctrl+K: one box that finds a task in any project, archived ones too, what was said in it, and everything the window can do.
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "./context.ts";
import { keysOf } from "./keys.ts";
import { Icon, type IconName } from "./parts/icons.tsx";
import { nameAmong } from "./parts/path.ts";
import { fits, pagesFor } from "./settings/pages.ts";
import { openAt, searchTalks, type TalkHit } from "./state/search.ts";
import { save } from "./state/settings.ts";
import { front, type State } from "./state/state.ts";
import { addProject, newTask, openSaved, show } from "./state/tasks.ts";
import { closeFind, openSettings, openTab, review } from "./state/view.ts";
import { age, type T, type Word } from "./words.ts";

interface Hit {
  key: string;
  name: string;
  /** Said in grey behind the name, and searched too. */
  note: string;
  icon?: IconName;
  /** It is what was typed by another name, which is not on screen. */
  meant?: boolean;
  /** The words that were found, with what stands around them. */
  line?: ReactNode;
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
    ...state.tasks.toReversed().map((k) => ({ key: k.id, name: k.title, note: nameAmong(k.project, projects), run: () => show(k.id) })),
    ...saved.map(({ s, p }) => ({
      key: s.id,
      name: s.title,
      note: `${nameAmong(p, projects)} · ${away.has(s.id) ? t("已归档") : age(s.updated, time, lang)}`,
      run: () => void openSaved(s, p),
    })),
  ];
}

function commands(state: State, t: T, text: string): Hit[] {
  const one = (name: string, icon: IconName, run: () => void, note = "", meant = false): Hit => ({
    key: `${name} ${note}`,
    name,
    icon,
    note,
    meant,
    run,
  });
  const typed = text.toLowerCase();
  const isMeant = (w: Word) => !!typed && fits(w, typed, t);
  return [
    one(t("新任务"), "plus", () => newTask(), keysOf("新任务")),
    ...(front(state)
      ? [
          one(t("查看改动"), "right", () => void review(), keysOf("查看改动")),
          one(t("查找文件"), "folder", () => openTab("files"), keysOf("查找文件")),
          one(t("浏览器"), "web", () => openTab("web", true), keysOf("新网页")),
          one(t("新终端"), "term", () => openTab("terminal", true), keysOf("新终端")),
        ]
      : []),
    one(t("打开文件夹"), "folder", () => void addProject()),
    // All of them only for who looks for one.
    ...pagesFor(!!state.config).flatMap(({ pages }) =>
      pages.flatMap((p) => [
        ...(text || ["general", "models", "keys"].includes(p.id)
          ? [one(t(p.name), p.icon, () => openSettings(p.id), t("设置"), isMeant(p.name))]
          : []),
        ...(text ? p.rows.map((r) => one(t(r), p.icon, () => openSettings(p.id, r), `${t("设置")} · ${t(p.name)}`, isMeant(r))) : []),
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
  const found = hits.filter((h) => h.meant || words.every((w) => `${h.name} ${h.note}`.toLowerCase().includes(w)));
  const first = (h: Hit) => h.name.toLowerCase().startsWith(typed);
  return [...found.filter(first), ...found.filter((h) => !first(h))];
}

/** Typing pauses this long before the conversations are searched, in ms, and one letter finds too much. */
const PAUSE = 180;
const FEW = 2;

/** What was said that has the words, of the text last searched for. */
function useTalks(text: string): TalkHit[] {
  const [found, setFound] = useState<TalkHit[]>([]);
  useEffect(() => {
    if (text.length < FEW) return setFound([]);
    let over = false;
    const timer = setTimeout(async () => {
      const hits = await searchTalks(text);
      if (!over) setFound(hits ?? []);
    }, PAUSE);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [text]);
  return found;
}

/** Without the signs of Markdown, which nobody reads in one line. */
const bare = (text: string): string => text.replace(/\*\*|`+/g, "");

/** The line with the words that were searched for marked in it. */
function Marked({ line, marks }: Pick<TalkHit, "line" | "marks">): ReactNode {
  const parts: ReactNode[] = [];
  let at = /^\s*(#{1,6}|[-*>])\s+/.exec(line)?.[0].length ?? 0;
  for (const [from, to] of marks) {
    parts.push(bare(line.slice(at, from)), <mark key={from}>{line.slice(from, to)}</mark>);
    at = to;
  }
  return [...parts, bare(line.slice(at))];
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
  // Last, as they come a moment later and must not move what the keys are on.
  const said = useTalks(text.trim()).map(
    (h): Hit => ({
      key: `said ${h.id}`,
      name: h.title,
      note: `${nameAmong(h.cwd, state.boot!.settings.projects)} · ${age(h.updated, Date.now(), lang)}`,
      line: <Marked line={h.line} marks={h.marks} />,
      run: () => void openAt(h, text),
    }),
  );
  const all = [...found, ...doing, ...said];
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
        className={h.line ? "hit two" : "hit"}
        aria-selected={from + i === at}
        onMouseMove={() => setAt(from + i)}
        onClick={() => pick(h)}
      >
        {h.icon && <Icon name={h.icon} />}
        <span className="cut">{h.name}</span>
        <small>{h.note}</small>
        {h.line && <span className="line cut">{h.line}</span>}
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
            placeholder={t("搜索任务、对话内容和命令")}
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
          {!!said.length && <h6>{t("对话内容")}</h6>}
          {rows(said, found.length + doing.length)}
          {!all.length && <p>{t("没有结果")}</p>}
        </div>
      </div>
    </dialog>
  );
}
