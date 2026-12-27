// The way to one of many changed files: how many there are, and behind that their names, with a field to search them.
import { type ReactNode, useState } from "react";
import type { FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Count } from "./count.tsx";

/** Fewer than these are seen at a glance. */
const MANY = 5;

/** `more`: new files that are not among them. */
export function FilesMenu({ files, more, go }: { files: FileChange[]; more: number; go: (path: string) => void }): ReactNode {
  const { lang } = useWords();
  if (files.length < MANY) return null;
  const all = files.length + more;
  const text = lang === "zh" ? `${all} 个文件` : `${all} files`;
  return (
    <Menu label={text} text={text}>
      {(close) => (
        <Names
          files={files}
          pick={(path) => {
            close();
            go(path);
          }}
        />
      )}
    </Menu>
  );
}

function Names({ files, pick }: { files: FileChange[]; pick: (path: string) => void }): ReactNode {
  const { t } = useWords();
  const [find, setFind] = useState("");
  const words = find.toLowerCase().split(/\s+/);
  const shown = files.filter((f) => words.every((w) => f.path.toLowerCase().includes(w)));
  return (
    <div className="changed">
      <input
        type="text"
        // biome-ignore lint/a11y/noAutofocus: the menu was opened to look for something
        autoFocus
        placeholder={t("搜索文件")}
        aria-label={t("搜索文件")}
        spellCheck={false}
        value={find}
        onChange={(e) => setFind(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !shown[0]) return;
          e.preventDefault();
          pick(shown[0].path);
        }}
      />
      <div className="list scroll">
        {shown.map((f) => (
          <Entry
            key={`${f.path} ${f.is}`}
            name={<FileName path={f.path} />}
            also={<Count {...f} />}
            tip={f.path}
            pick={() => pick(f.path)}
          />
        ))}
        {!shown.length && <p className="hint">{t("没有结果")}</p>}
      </div>
    </div>
  );
}
