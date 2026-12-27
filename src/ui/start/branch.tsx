// The branch that a new task would work on, beside the name of its project, and the way to another one.
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Branches, Switched } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Middle } from "../parts/middle.tsx";
import { reason, restful, usePart } from "../state/state.ts";
import type { Word } from "../words.ts";

/** The last answers, by project: what was known is shown until git has said it again. */
const known = new Map<string, Branches | null>();

const REFUSED: Record<Exclude<Switched["kind"], "done" | "failed">, Word> = {
  name: "分支不能叫这个名字",
  taken: "已经有同名的分支",
  unsaved: "没提交的改动会被覆盖，先提交再切换",
};

/** One field finds a branch, or gives a new one its name. */
function Choices({ project, all, close }: { project: string; all: Branches; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const [find, setFind] = useState("");
  const [why, setWhy] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const busy = usePart((s) => s.tasks.some((k) => k.project === project && !!k.state?.session && !restful(k)));
  const shown = all.names.filter((b) => b.name.toLowerCase().includes(find.trim().toLowerCase()));
  // As everywhere: words become one name.
  const fresh = find.trim().replace(/\s+/g, "-");
  const makes = !!fresh && !all.names.some((b) => b.name === fresh);
  const go = async (name: string, make: boolean) => {
    const is = await window.studio.switchBranch(project, name, make).catch((e): Switched => ({ kind: "failed", why: reason(e) }));
    if (is.kind !== "done") return setWhy(is.kind === "failed" ? is.why : t(REFUSED[is.kind]));
    close();
    // The files are others now: everything looks again, as after a change that was made elsewhere.
    dispatchEvent(new Event("focus"));
  };
  return (
    <>
      <input
        ref={field}
        type="text"
        placeholder={t("搜索或新建分支")}
        aria-label={t("搜索或新建分支")}
        value={find}
        onChange={(e) => {
          setFind(e.target.value);
          setWhy("");
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || busy || !fresh) return;
          const first = shown.find((b) => !b.elsewhere);
          if (first) void go(first.name, false);
          else if (makes) void go(fresh, true);
        }}
      />
      <div className="list scroll">
        {shown.map(({ name, elsewhere }) => (
          <Entry
            key={name}
            name={<Middle text={name} keep={12} />}
            tip={elsewhere ? `${name}\n${elsewhere}` : name}
            on={name === all.branch && !all.loose}
            off={elsewhere ? t("在另一个文件夹里") : busy && name !== all.branch}
            pick={() => (name === all.branch ? close() : void go(name, false))}
          />
        ))}
      </div>
      {makes && (
        <>
          {!!shown.length && <hr />}
          <Entry
            icon="plus"
            name={<span className="cut">{lang === "zh" ? `新建分支“${fresh}”` : `New branch “${fresh}”`}</span>}
            off={busy}
            pick={() => void go(fresh, true)}
          />
        </>
      )}
      {(why || busy) && <p className="hint">{why || t("任务运行时不能切换分支")}</p>}
    </>
  );
}

/** Nothing where there is no repository. Without a branch it is the commit. */
export function Branch({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const [, drawn] = useState(0);
  useEffect(() => {
    let current = true;
    const look = () =>
      void window.studio
        .branches(project)
        .catch(() => null)
        .then((all) => {
          if (JSON.stringify(known.get(project)) === JSON.stringify(all)) return;
          known.set(project, all);
          if (current) drawn((n) => n + 1);
        });
    look();
    // Whoever comes back to the window may have changed it elsewhere.
    addEventListener("focus", look);
    return () => {
      current = false;
      removeEventListener("focus", look);
    };
  }, [project]);
  const all = known.get(project);
  if (!all) return null;
  return (
    <Menu
      label={t("切换分支")}
      className="branch"
      text={
        <>
          <PaneIcon name="branch" size={14} />
          <Middle text={all.branch} keep={12} />
        </>
      }
    >
      {(close) => <Choices project={project} all={all} close={close} />}
    </Menu>
  );
}
