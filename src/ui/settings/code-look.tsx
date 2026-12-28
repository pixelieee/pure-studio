// How code looks: its font, how large it is, and its colours by day and at night, each shown on a small change.
import { type FormEvent, type ReactNode, useState } from "react";
import { CODE_SIZES, type Settings } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { CALLED, PALETTES, type Palette, paletteOf, sheetOf } from "../parts/code-colours.ts";
import { codeFonts, drawnWith, familyOf, hasFont } from "../parts/code-font.ts";
import { Entry, Menu } from "../parts/menu.tsx";
import type { Row } from "../review/diff.ts";
import { Lines } from "../review/lines.tsx";
import { save } from "../state/settings.ts";
import { Choice } from "./rows.tsx";

const USUAL = 12.5;

/** Has what tells one font for code from another: signs that look alike, an arrow, and Chinese beside Latin. */
const SAMPLE: Row[] = [
  { kind: "same", line: 7, text: "const MAX = 10; // 0O 1lI 你好" },
  { kind: "del", line: 8, text: "return list.slice(0, 5);" },
  { kind: "add", line: 8, text: 'return list.slice(0, MAX) ?? "";' },
];

/** The name of a font that is not in the list. */
function OtherFont({ now, done }: { now: string; done: (font: string | null) => void }): ReactNode {
  const { t } = useWords();
  const [missing, setMissing] = useState(false);
  const keep = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("font")).trim();
    if (name && !hasFont(name)) setMissing(true);
    else done(name);
  };
  return (
    <form className="setting" onSubmit={keep} onInput={() => setMissing(false)}>
      <span className="said">
        {t("代码字体")}
        {missing && <small className="bad">{t("这台电脑没有安装这个字体")}</small>}
      </span>
      <input
        // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
        autoFocus
        className="other-font"
        name="font"
        defaultValue={now}
        spellCheck={false}
        aria-label={t("代码字体")}
        placeholder="JetBrains Mono"
        onBlur={() => done(null)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          done(null);
        }}
      />
    </form>
  );
}

/** The palette for one time of day, over what it looks like. */
function Palettes({
  night,
  now,
  font,
  pick,
}: {
  night: boolean;
  now: Palette;
  font: string | null;
  pick: (p: Palette) => void;
}): ReactNode {
  const { t } = useWords();
  /** The one that the user is at in the open menu. */
  const [tint, setTint] = useState<Palette | null>(null);
  const nameOf = (p: Palette): string => {
    const called = CALLED[p];
    return typeof called === "string" ? called : t(called.word);
  };
  const time = t(night ? "深色" : "浅色");
  return (
    <div>
      <div className="hours">
        <span>{time}</span>
        <Menu label={`${t("代码配色")} · ${time}`} text={nameOf(now)} className="plain" onClose={() => setTint(null)}>
          {(close) =>
            PALETTES.map((p) => (
              <Entry
                key={p}
                name={nameOf(p)}
                on={p === now}
                near={() => setTint(p)}
                pick={() => {
                  close();
                  pick(p);
                }}
              />
            ))
          }
        </Menu>
      </div>
      <div
        className={`sample lines ${night ? "by-night" : "by-day"}`}
        role="img"
        aria-label={t("代码示例")}
        data-code={sheetOf(tint ?? now, night)}
        style={font === null ? undefined : drawnWith(font)}
      >
        <Lines rows={SAMPLE} path="a.ts" />
      </div>
    </div>
  );
}

export function CodeLook({ settings }: { settings: Settings }): ReactNode {
  const { t } = useWords();
  const { codeFont, codeSize, codeColours, nightColours } = settings;
  /** The font that the user is at in the open menu. */
  const [tried, setTried] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const fonts = [...new Set(["", ...codeFonts(), codeFont])];
  const OTHER = "\n"; // no font is called so
  return (
    <>
      {other ? (
        <OtherFont
          now={codeFont}
          done={(font) => {
            setOther(false);
            if (font !== null) void save({ codeFont: font });
          }}
        />
      ) : (
        <Choice
          name={t("代码字体")}
          value={codeFont}
          options={[...fonts.map((f): [string, string] => [f, f || "Geist Mono"]), [OTHER, t("其他字体…")]]}
          pick={(v) => (v === OTHER ? setOther(true) : save({ codeFont: v }))}
          drawn={(v) => (v === OTHER ? {} : familyOf(v))}
          near={(v) => setTried(v === OTHER ? null : v)}
        />
      )}
      <Choice
        name={t("代码字号")}
        value={codeSize}
        options={CODE_SIZES.map((s) => [s, s === USUAL ? t("标准") : `${s} px`])}
        pick={(v) => save({ codeSize: v })}
      />
      <div className="setting palettes">
        <span>{t("代码配色")}</span>
        <Palettes night={false} now={paletteOf(codeColours)} font={tried} pick={(p) => save({ codeColours: p })} />
        <Palettes night now={paletteOf(nightColours)} font={tried} pick={(p) => save({ nightColours: p })} />
      </div>
    </>
  );
}
