// The page of the shortcuts: all of them in groups, found by name or key, and each with keys of the user's own.
import { type KeyboardEvent, type ReactNode, useState } from "react";
import type { Settings } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { GROUPS, holderOf, inPage, keysFor, type Shortcut, usualOf } from "../keys.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { capsOf, chordIn, isMac, textOf } from "../parts/press.ts";
import { Sure } from "../parts/sure.tsx";
import { save } from "../state/settings.ts";
import { Group } from "./rows.tsx";

/** Editing a text, and what every program of the system answers to. */
const TAKEN = /^(Ctrl\+([ACVXQ]|Shift\+Z)|Alt\+F4|(Ctrl|Alt|Control)\+Space)$/;
/** Without one of these the keys would write, or walk through the page. */
const HELD = /^((Ctrl|Control|Alt)\+.+|(Shift\+)?F\d+)$/;

/** Keep the chords, and tell the pages of the web which keys are not theirs. */
function keep(keys: Settings["keys"]): void {
  save({ keys });
  window.studio.keepKeys(inPage());
}

/** Give a shortcut its chord; the one that had it goes without. */
function give(keys: Settings["keys"], k: Shortcut, chord: string, from?: Shortcut): void {
  const { [k.id]: _, ...others } = keys;
  keep({ ...others, ...(from && { [from.id]: "" }), ...(chord !== usualOf(k) && { [k.id]: chord }) });
}

const Caps = ({ chord }: { chord: string }): ReactNode => capsOf(chord).map((key) => <kbd key={key}>{key}</kbd>);

function Row({ k, keys }: { k: Shortcut; keys: Settings["keys"] }): ReactNode {
  const { t, lang } = useWords();
  const [listens, setListens] = useState(false);
  /** The keys that were pressed and are not to be had, or not without asking. */
  const [asked, setAsked] = useState<{ chord: string; why: string; from?: Shortcut } | null>(null);
  const chord = keysFor(k);
  const name = t(k.name);
  if (k.fixed)
    return (
      <div className="setting">
        <span>{name}</span>
        <span className="keys">
          <Caps chord={chord} />
        </span>
      </div>
    );
  const want = (next: string) => {
    const from = holderOf(next, k);
    if (TAKEN.test(next)) return setAsked({ chord: next, why: t("这组按键另有用途") });
    if (from)
      return setAsked({
        chord: next,
        why: lang === "zh" ? `已用于${t(from.name)}` : `is used for ${t(from.name)}`,
        ...(!from.fixed && { from }),
      });
    setAsked(null);
    setListens(false);
    give(keys, k, next);
  };
  const press = (e: KeyboardEvent) => {
    if (!listens) return;
    // Nothing else hears of it, not even the shortcut that has these keys now.
    e.preventDefault();
    e.stopPropagation();
    const next = chordIn(e.nativeEvent);
    if (!next || e.repeat) return;
    if (next === "Esc") return stop();
    if (next === "Backspace" || next === "Delete") {
      stop();
      return give(keys, k, "");
    }
    if (HELD.test(next)) want(next);
    else setAsked({ chord: next, why: t(isMac() ? "要和 ⌘、⌃ 或 ⌥ 一起按" : "要和 Ctrl 或 Alt 一起按") });
  };
  const stop = () => {
    setListens(false);
    setAsked(null);
  };
  const from = asked?.from;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears that the focus leaves the buttons in it
    <div className="setting" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && stop()}>
      <span className="said">
        {name}
        {asked ? (
          <small role="alert">
            {textOf(asked.chord)} {asked.why}
          </small>
        ) : (
          listens && <small>{t("Esc 取消，Backspace 去掉快捷键")}</small>
        )}
      </span>
      <span className="right">
        {from && asked && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              stop();
              give(keys, k, asked.chord, from);
            }}
          >
            {t("改用在这里")}
          </button>
        )}
        {k.id in keys && !listens && <IconButton name="undo" label={t("恢复默认")} onClick={() => want(usualOf(k))} />}
        <button
          type="button"
          className={listens ? "keys takes listens" : "keys takes"}
          aria-label={`${name} ${textOf(chord) || t("没有快捷键")}`}
          onClick={() => setListens(true)}
          onKeyDown={press}
        >
          {listens ? t("按下新的按键") : chord ? <Caps chord={chord} /> : <span className="hint">{t("没有快捷键")}</span>}
        </button>
      </span>
    </div>
  );
}

export function Shortcuts({ settings: { keys } }: { settings: Settings }): ReactNode {
  const { t } = useWords();
  const [find, setFind] = useState("");
  const [asks, setAsks] = useState(false);
  const plain = (text: string) => text.toLowerCase().replace(/[\s+]/g, "");
  const wanted = plain(find);
  const fits = (k: Shortcut) => plain(t(k.name)).includes(wanted) || plain(textOf(keysFor(k))).includes(wanted);
  const groups = GROUPS.map((g) => ({ ...g, list: g.list.filter(fits) })).filter((g) => g.list.length);
  return (
    <>
      <div className="over-list">
        <label className="seek">
          <Icon name="find" size={14} />
          <input
            type="search"
            placeholder={t("搜索快捷键")}
            aria-label={t("搜索快捷键")}
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        </label>
        {!!Object.keys(keys).length && (
          <button type="button" className="plain" onClick={() => setAsks(true)}>
            {t("全部恢复默认")}
          </button>
        )}
      </div>
      {groups.map(({ title, list }) => (
        <Group key={title} title={t(title)}>
          {list.map((k) => (
            <Row key={k.id} k={k} keys={keys} />
          ))}
        </Group>
      ))}
      {!groups.length && <p className="hint">{t("没有结果")}</p>}
      {asks && (
        <Sure
          title={t("全部恢复默认？")}
          text={t("你改过的快捷键都会变回原来的按键")}
          yes={t("全部恢复默认")}
          act={() => keep({})}
          close={() => setAsks(false)}
        />
      )}
    </>
  );
}
