// The page of the shortcuts: all of them in groups, found by name or key, and each with keys of the user's own.
import { type KeyboardEvent, type ReactNode, useState } from "react";
import type { Settings } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { chordsFor, GROUPS, holderOf, inPage, type Shortcut, usualOf } from "../keys.ts";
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

/** So many chords one shortcut may have. */
const MOST = 3;

/** The keys with other chords for one shortcut: those it has anyway are not written down. */
function withThose(keys: Settings["keys"], k: Shortcut, chords: string[]): Settings["keys"] {
  const { [k.id]: _, ...others } = keys;
  const own = chords.join(" ");
  return own === usualOf(k) ? others : { ...others, [k.id]: own };
}

/** Give a shortcut its chords; the one that had the new one goes without it. */
function give(keys: Settings["keys"], k: Shortcut, chords: string[], from?: Shortcut): void {
  const left = from
    ? withThose(
        keys,
        from,
        chordsFor(from).filter((c) => !chords.includes(c)),
      )
    : keys;
  keep(withThose(left, k, chords));
}

const Caps = ({ chord }: { chord: string }): ReactNode => capsOf(chord).map((key) => <kbd key={key}>{key}</kbd>);

function Row({ k, keys }: { k: Shortcut; keys: Settings["keys"] }): ReactNode {
  const { t, lang } = useWords();
  const chords = chordsFor(k);
  /** Which of its chords the next keys take the place of; one more than it has is a new one. */
  const [listens, setListens] = useState<number | null>(null);
  /** The keys that were pressed and are not to be had, or not without asking. `list`: all it would have then. */
  const [asked, setAsked] = useState<{ chord: string; why: string; from?: Shortcut; list: string[] } | null>(null);
  const name = t(k.name);
  if (k.fixed)
    return (
      <div className="setting">
        <span>{name}</span>
        <span className="keys">
          <Caps chord={chords[0]!} />
        </span>
      </div>
    );
  const stop = () => {
    setListens(null);
    setAsked(null);
  };
  /** `next` is the new one in the list. */
  const want = (next: string, list: string[]) => {
    const from = holderOf(next, k);
    if (TAKEN.test(next)) return setAsked({ chord: next, list, why: t("这组按键另有用途") });
    if (from)
      return setAsked({
        chord: next,
        list,
        why: lang === "zh" ? `已用于${t(from.name)}` : `is used for ${t(from.name)}`,
        ...(!from.fixed && { from }),
      });
    stop();
    give(keys, k, list);
  };
  const without = (i: number) => chords.filter((_, n) => n !== i);
  const press = (e: KeyboardEvent, i: number) => {
    if (listens !== i) return;
    // Nothing else hears of it, not even the shortcut that has these keys now.
    e.preventDefault();
    e.stopPropagation();
    const next = chordIn(e.nativeEvent);
    if (!next || e.repeat) return;
    if (next === "Esc" || chords.includes(next)) return stop();
    if (next === "Backspace" || next === "Delete") {
      stop();
      return give(keys, k, without(i));
    }
    const list = [...chords.slice(0, i), next, ...chords.slice(i + 1)];
    if (HELD.test(next)) want(next, list);
    else setAsked({ chord: next, list, why: t(isMac() ? "要和 ⌘、⌃ 或 ⌥ 一起按" : "要和 Ctrl 或 Alt 一起按") });
  };
  const from = asked?.from;
  const rows = chords.length && listens !== chords.length ? chords : [...chords, ""];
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
          listens !== null && <small>{t("Esc 取消，Backspace 移除快捷键")}</small>
        )}
      </span>
      <span className="right">
        {from && asked && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              stop();
              give(keys, k, asked.list, from);
            }}
          >
            {t("改用在这里")}
          </button>
        )}
        {listens === null && k.id in keys && (
          <IconButton className="quiet" name="undo" label={t("恢复默认")} onClick={() => want(usualOf(k), [usualOf(k)])} />
        )}
        {listens === null && !!chords.length && chords.length < MOST && (
          <IconButton className="quiet" name="plus" label={t("再加一组快捷键")} onClick={() => setListens(chords.length)} />
        )}
        <span className="chords">
          {rows.map((chord, i) => (
            <span key={i}>
              {listens === null && chord && (
                <IconButton className="quiet" name="x" label={t("移除快捷键")} onClick={() => give(keys, k, without(i))} />
              )}
              <button
                type="button"
                // One that was just added is there to hear the keys.
                // biome-ignore lint/a11y/noAutofocus: the click on "+" asked for it
                autoFocus={listens === i}
                className={listens === i ? "keys takes listens" : "keys takes"}
                aria-label={`${name} ${textOf(chord) || t("没有快捷键")}`}
                title={t("修改快捷键")}
                onClick={() => setListens(i)}
                onKeyDown={(e) => press(e, i)}
              >
                {listens === i ? t("按下新的按键") : chord ? <Caps chord={chord} /> : <span className="hint">{t("没有快捷键")}</span>}
              </button>
            </span>
          ))}
        </span>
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
  const fits = (k: Shortcut) => plain(t(k.name)).includes(wanted) || chordsFor(k).some((c) => plain(textOf(c)).includes(wanted));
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
