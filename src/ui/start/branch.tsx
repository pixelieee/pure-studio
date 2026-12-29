// The branch that a new task would work on, beside the name of its project, and the way to another one.
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { Branches, Switched } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Middle } from "../parts/middle.tsx";
import { gitSays } from "../review/git-says.ts";
import { reason, restful, usePart } from "../state/state.ts";
import type { Word } from "../words.ts";

/** The last answers, by project: what was known is shown until git has said it again. */
const known = new Map<string, Branches | null>();

const REFUSED: Record<Exclude<Switched["kind"], "done" | "failed">, Word> = {
  name: "分支不能叫这个名字",
  taken: "已经有同名的分支",
  unsaved: "未提交的改动会被覆盖，请先提交再切换",
};

/** Asks git again. What it says is known from then on, also when nobody waits for it. */
const read = async (project: string): Promise<Branches | null> => {
  const all = await window.studio.branches(project).catch(() => null);
  known.set(project, all);
  return all;
};

/** Those with these words in their name: the one that is called so comes first, then those that begin so. */
function matching(names: Branches["names"], words: string): Branches["names"] {
  const find = words.trim().toLowerCase();
  const rank = (name: string) => (name === find ? 0 : name.startsWith(find) ? 1 : 2);
  return names
    .filter((b) => b.name.toLowerCase().includes(find))
    .sort((a, b) => (find ? rank(a.name.toLowerCase()) - rank(b.name.toLowerCase()) : 0));
}

/** One field finds a branch, or gives a new one its name. `look`: read them again. */
function Choices({
  project,
  all,
  look,
  close,
}: {
  project: string;
  all: Branches;
  look: () => Promise<Branches | null>;
  close: () => void;
}): ReactNode {
  const { t, lang } = useWords();
  const [find, setFind] = useState("");
  const [why, setWhy] = useState("");
  const latest = useRef<Promise<Branches | null>>(null);
  useEffect(() => {
    // A branch may have been made elsewhere since.
    latest.current = look();
  }, [look]);
  const busy = usePart((s) => s.tasks.some((k) => k.project === project && !!k.state?.session && !restful(k)));
  const shown = matching(all.names, find);
  // As everywhere: words become one name.
  const fresh = find.trim().replace(/\s+/g, "-");
  const makes = !!fresh && !all.names.some((b) => b.name === fresh);
  /** Where Enter leads among these branches. */
  const target = (names: Branches["names"]) => matching(names, find).find((b) => !b.elsewhere)?.name ?? `+${fresh}`;
  const first = fresh && !busy ? target(all.names) : "";
  const enter = async () => {
    // Nothing is done that was not to be seen: when there are others by now, they are shown first.
    const now = await latest.current;
    if (!now || target(now.names) !== first) return;
    if (!first.startsWith("+")) await go(first, false);
    else if (makes) await go(fresh, true);
  };
  const go = async (name: string, make: boolean) => {
    const is = await window.studio.switchBranch(project, name, make).catch((e): Switched => ({ kind: "failed", why: reason(e) }));
    if (is.kind !== "done") return setWhy(is.kind === "failed" ? gitSays(is.why) : t(REFUSED[is.kind]));
    close();
    // The files are others now: everything looks again, as after a change that was made elsewhere.
    dispatchEvent(new Event("focus"));
  };
  return (
    <>
      <input
        type="text"
        placeholder={t("搜索或新建分支")}
        aria-label={t("搜索或新建分支")}
        value={find}
        onChange={(e) => {
          setFind(e.target.value);
          setWhy("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && first) void enter();
        }}
      />
      <div className="list scroll branches">
        {shown.map(({ name, elsewhere }) => (
          <Entry
            key={name}
            name={<Middle text={name} keep={12} />}
            tip={elsewhere ? `${name}\n${elsewhere}` : name}
            on={name === all.branch && !all.loose}
            next={name === first}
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
            next={first === `+${fresh}`}
            pick={() => void go(fresh, true)}
          />
        </>
      )}
      {(why || busy) && <p className="hint">{why || t("任务运行时不能切换分支")}</p>}
    </>
  );
}

/** The branches of a project as far as they are known, and the way to read them again. */
function useBranches(project: string): { all: Branches | null | undefined; look: () => Promise<Branches | null> } {
  const [, drawn] = useState("");
  const look = useCallback(async () => {
    const all = await read(project);
    drawn(JSON.stringify(all));
    return all;
  }, [project]);
  return { all: known.get(project), look };
}

/** The field and the branches alone, for a menu that is there already. */
export function BranchChoices({ project, close }: { project: string; close: () => void }): ReactNode {
  const { all, look } = useBranches(project);
  useEffect(() => {
    void look();
  }, [look]);
  return all ? <Choices project={project} all={all} look={look} close={close} /> : null;
}

/** Nothing where there is no repository. Without a branch it is the commit. */
export function Branch({ project }: { project: string }): ReactNode {
  const { t } = useWords();
  const { all, look } = useBranches(project);
  useEffect(() => {
    void look();
    // Whoever comes back to the window may have changed it elsewhere.
    addEventListener("focus", look);
    // Or in a terminal of this window: a command that is over leaves a prompt, and then it is quiet.
    let quiet = 0;
    const off = window.studio.onShell(() => {
      clearTimeout(quiet);
      quiet = window.setTimeout(look, 400);
    });
    return () => {
      clearTimeout(quiet);
      off();
      removeEventListener("focus", look);
    };
  }, [look]);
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
      {(close) => <Choices project={project} all={all} look={look} close={close} />}
    </Menu>
  );
}
