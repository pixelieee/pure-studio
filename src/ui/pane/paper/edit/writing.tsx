// A Markdown file as a document that is edited where it stands. What is changed is in the file a moment later.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../../../context.ts";
import { pathOf } from "../../../talk/prose/near-path.ts";
import type { Head } from "../heads.ts";
import { Outline, useReading } from "../outline.tsx";
import { type Spot, spotIn, toSpot } from "../spot.ts";
import { type Acts, Bar } from "./bar.tsx";
import type { Here } from "./does.ts";
import type { Editor } from "./editor.ts";
import { Keeper, type Trouble } from "./keeper.ts";

const load = () => Promise.all([import("./editor.ts"), import("./does.ts")]);
/** What could not be written when its document was left, until it is edited again. */
const drafts = new Map<string, { base: string; text: string }>();

interface Now {
  here: Here;
  steps: { back: boolean; again: boolean };
  heads: Head[];
}

/**
 * `was`: the file as it was read; `stamp`: another one says that it may have changed; `left` gets the text that is in the file once
 * the document is no longer edited. `latest`: gives its text as it is now, while it is edited.
 */
export function Writing(p: {
  project: string;
  path: string;
  was: string;
  stamp: string;
  spot: { current: Spot | null };
  left: (text: string) => void;
  latest: { current: (() => string) | null };
}): ReactNode {
  const { project, path, was, stamp, spot, left, latest } = p;
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const keeper = useRef<Keeper | null>(null);
  const acts = useRef<Acts | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const { here, go, scrolled, arrived } = useReading(box);
  const first = useRef({ was, left, label: path });

  useLayoutEffect(() => {
    const list = box.current!;
    const name = `${project} ${path}`;
    let editor: Editor | undefined;
    let over = false;
    void load().then(([{ edit, headsIn }, does]) => {
      if (over) return;
      const folder = path.slice(0, Math.max(0, path.lastIndexOf("/")));
      const picture = async (src: string) => {
        const at = /^(?![a-z][a-z\d+.-]+:|\/\/)/i.test(src) && pathOf(src, folder);
        const file = at ? await window.studio.read(project, at).catch(() => null) : null;
        return file?.kind === "picture" ? file.url : null;
      };
      const mine = edit(list, first.current.was, {
        label: first.current.label,
        picture,
        changed: () => keeper.current?.changed(),
        moved: (at, steps, doc) => setNow({ here: at, steps, heads: headsIn(doc) }),
      });
      editor = mine;
      latest.current = mine.text;
      keeper.current = new Keeper(
        drafts.get(name)?.base ?? first.current.was,
        {
          read: async () => {
            const file = await window.studio.read(project, path);
            return file.kind === "text" ? file.text : null;
          },
          write: (before, text) => window.studio.write(project, path, before, text),
        },
        mine,
        setTrouble,
      );
      acts.current = {
        look: (l) => mine.does(does.look(l)),
        list: (l) => mine.does(does.list(l)),
        make: (m) => mine.does(does.make(m)),
        link: (href) => mine.does(does.linkTo(href)),
        undo: mine.undo,
        redo: mine.redo,
      };
      const draft = drafts.get(name);
      if (draft) {
        drafts.delete(name);
        mine.take(draft.text);
      }
      toSpot(list, spot.current);
      if (draft) void keeper.current.look();
    });
    const keep = () => void keeper.current?.keep();
    addEventListener("pagehide", keep);
    return () => {
      over = true;
      removeEventListener("pagehide", keep);
      const [mine, last] = [keeper.current, editor];
      if (!mine || !last) return;
      spot.current = spotIn(list);
      keeper.current = null;
      latest.current = null;
      const { left: tell } = first.current;
      const text = last.text();
      if (!mine.trouble) tell(text);
      last.end();
      void mine.keep().then(() => {
        if (mine.trouble) drafts.set(name, { base: mine.base, text });
        tell(mine.base);
      });
    };
  }, [project, path, spot, latest]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: another stamp looks again
  useEffect(() => void keeper.current?.look(), [stamp]);

  return (
    <>
      {trouble && (
        <div className="clash" role="alert">
          <span>{t(SAYS[trouble])}</span>
          {trouble === "changed" && (
            <button type="button" className="plain" onClick={() => void keeper.current?.choose(true)}>
              {t("载入新内容")}
            </button>
          )}
          {trouble !== "gone" && (
            <button
              type="button"
              className="plain"
              onClick={() => void (trouble === "changed" ? keeper.current?.choose(false) : keeper.current?.keep())}
            >
              {t(trouble === "changed" ? "保留我的修改" : "重试")}
            </button>
          )}
        </div>
      )}
      <Outline heads={now?.heads ?? []} here={here} go={go} />
      <div className="files paper is-edited scroll" ref={box} onScroll={scrolled} onScrollEnd={arrived} />
      {now && acts.current && <Bar here={now.here} steps={now.steps} acts={acts.current} />}
    </>
  );
}

const SAYS = {
  changed: "文件已被其他程序修改",
  gone: "文件已不存在",
  shut: "无法保存这个文件",
} as const;
