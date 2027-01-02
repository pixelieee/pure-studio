// Another skill: from an agent of this computer, from a folder, or written by the agent. What would be brought in is shown
// first, with every file: the agent will follow it, and may run what comes with it.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FoundSkill, SkillSource } from "../../../shared/bridge.ts";
import { bodyOf } from "../../../shared/skill-head.ts";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { Motion } from "../../parts/motion.tsx";
import { reason } from "../../state/state.ts";
import { Prose } from "../../talk/prose/prose.tsx";

function One({ skill, chosen, choose }: { skill: FoundSkill; chosen: boolean; choose: (on: boolean) => void }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const why = skill.there ? t("已存在") : skill.twin ? t("和上面一个重名") : skill.big ? t("文件太多或太大") : "";
  const more = skill.files.filter((f) => f !== "SKILL.md");
  return (
    <div className={why ? "gift is-off" : "gift"}>
      <div className="site">
        <input type="checkbox" aria-label={skill.name} checked={chosen} disabled={!!why} onChange={(e) => choose(e.target.checked)} />
        <button type="button" className="tells" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="cut">{skill.name}</span>
          <small className="cut">{why || (!open && skill.description)}</small>
        </button>
        <span className={open ? "chev is-open" : "chev"}>
          <Icon name="next" size={14} />
        </span>
      </div>
      <Motion on={open} kind="grow">
        <div className="written">
          {skill.description && <p>{skill.description}</p>}
          <Prose text={bodyOf(skill.text)} />
          {more.length > 0 && (
            <>
              <h3>{lang === "zh" ? `还有 ${more.length} 个文件` : `${more.length} more ${more.length === 1 ? "file" : "files"}`}</h3>
              <ul className="mono">
                {more.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Motion>
    </div>
  );
}

export function BringSkills({ write, done, close }: { write: () => void; done: (n: number) => void; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  const [from, setFrom] = useState<SkillSource[]>([]);
  const [found, setFound] = useState<FoundSkill[] | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [works, setWorks] = useState(false);
  const [trouble, setTrouble] = useState("");
  useLayoutEffect(() => box.current?.showModal(), []);
  useEffect(() => {
    window.studio.skillSources().then(setFrom, (e) => setTrouble(reason(e)));
  }, []);
  const during = async (work: () => Promise<void>) => {
    setTrouble("");
    setWorks(true);
    await work().catch((e) => setTrouble(reason(e)));
    setWorks(false);
  };
  const look = (source?: number) =>
    during(async () => {
      const all = await window.studio.findSkills(source);
      if (all?.length) setFound(all);
      else if (all) setTrouble(t("这个文件夹里没有技能（SKILL.md）"));
    });
  const bring = () =>
    during(async () => {
      const came = await window.studio.bringSkills([...chosen]);
      done(came);
      if (came === chosen.size) return close();
      back();
      setTrouble(
        lang === "zh"
          ? `${chosen.size - came} 个没有导入：文件夹已经有了，或者读不到了`
          : `${chosen.size - came} not imported: the folder exists already, or can't be read`,
      );
    });
  const back = () => {
    setFound(null);
    setChosen(new Set());
    setTrouble("");
  };
  const free = found?.flatMap((s, i) => (s.there || s.twin || s.big ? [] : i)) ?? [];
  const all = free.length > 0 && free.every((i) => chosen.has(i));
  const n = chosen.size;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc
    <dialog
      ref={box}
      className={found ? "sure bring is-wide" : "sure bring"}
      aria-label={t("添加技能")}
      onClose={close}
      onClick={(e) => e.target === box.current && close()}
    >
      <div>
        <h2>{t("添加技能")}</h2>
        {found ? (
          <>
            <p>{t("agent 会按技能执行，也可能运行其中的脚本。可以先打开查看内容。")}</p>
            <div className="sites gifts scroll">
              {free.length > 1 && (
                <label className="site">
                  <input type="checkbox" checked={all} onChange={() => setChosen(new Set(all ? [] : free))} />
                  {t("全选")}
                </label>
              )}
              {found.map((s, i) => (
                <One
                  key={`${i} ${s.name}`}
                  skill={s}
                  chosen={chosen.has(i)}
                  choose={(on) => setChosen(new Set(on ? [...chosen, i] : [...chosen].filter((x) => x !== i)))}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            {from.map((s, i) => (
              <button key={s.name} type="button" className="row origin" disabled={works} onClick={() => void look(i)}>
                {s.name}
                <span className="hint">{lang === "zh" ? `${s.count} 个技能` : `${s.count} ${s.count === 1 ? "skill" : "skills"}`}</span>
              </button>
            ))}
            <button type="button" className="row origin" disabled={works} onClick={() => void look()}>
              <Icon name="folder" />
              {t("从文件夹导入…")}
            </button>
            <button type="button" className="row origin" disabled={works} onClick={write}>
              <Icon name="pen" />
              {t("让 agent 写一个")}
            </button>
          </>
        )}
        {trouble && (
          <p className="trouble" role="alert">
            {trouble}
          </p>
        )}
        <div className="buttons">
          {found && (
            <button type="button" className="plain by-hand" disabled={works} onClick={back}>
              {t("返回")}
            </button>
          )}
          <button type="button" className="plain" onClick={close}>
            {t("取消")}
          </button>
          {found && (
            <button type="button" className="main" disabled={!n || works} onClick={() => void bring()}>
              {!n ? t("导入") : lang === "zh" ? `导入 ${n} 个技能` : `Import ${n} ${n === 1 ? "skill" : "skills"}`}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
