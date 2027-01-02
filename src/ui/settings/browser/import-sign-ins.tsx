// Bringing sign-ins from another browser into the web pages: from where, which sites, and how it went.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { BroughtIn, SignInSite, SignInSources } from "../../../shared/bridge.ts";
import { useWords } from "../../context.ts";
import { Icon, Spinner } from "../../parts/icons.tsx";
import { reason, set } from "../../state/state.ts";
import { leaveSettings, openTab } from "../../state/view.ts";

/** The most of a file that is read, in bytes. */
const BIGGEST = 20_000_000;

function Sites({ sites, bring, close }: { sites: SignInSite[]; bring: (sites: string[]) => void; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const [find, setFind] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const seen = sites.filter((s) => s.site.includes(find.trim().toLowerCase()));
  const all = seen.length > 0 && seen.every((s) => chosen.has(s.site));
  const turn = (names: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const name of names) on ? next.add(name) : next.delete(name);
    setChosen(next);
  };
  const n = chosen.size;
  return (
    <>
      <label className="seek">
        <Icon name="find" size={14} />
        <input
          type="search"
          placeholder={t("搜索网站")}
          aria-label={t("搜索网站")}
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      </label>
      <div className="sites scroll">
        {seen.length > 1 && (
          <label className="site">
            <input
              type="checkbox"
              checked={all}
              onChange={() =>
                turn(
                  seen.map((s) => s.site),
                  !all,
                )
              }
            />
            {t("全选")}
          </label>
        )}
        {seen.map(({ site }) => (
          <label key={site} className="site">
            <input type="checkbox" checked={chosen.has(site)} onChange={(e) => turn([site], e.target.checked)} />
            <span className="cut">{site}</span>
          </label>
        ))}
        {!seen.length && <p>{t("没有结果")}</p>}
      </div>
      <div className="buttons">
        <button type="button" className="plain" onClick={close}>
          {t("取消")}
        </button>
        <button type="button" className="main" disabled={!n} onClick={() => bring([...chosen])}>
          {!n ? t("导入") : lang === "zh" ? `导入 ${n} 个网站` : `Import ${n} ${n === 1 ? "site" : "sites"}`}
        </button>
      </div>
    </>
  );
}

function Bring({
  from: { open, closed },
  done,
  close,
}: {
  from: SignInSources;
  done: (how: BroughtIn) => void;
  close: () => void;
}): ReactNode {
  const { t, lang } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [sites, setSites] = useState<SignInSite[] | null>(null);
  const [works, setWorks] = useState(false);
  const [trouble, setTrouble] = useState("");
  useLayoutEffect(() => {
    box.current?.showModal();
    // However it goes away, what was read is not kept.
    return () => window.studio.dropSignIns();
  }, []);
  const read = async (from: () => Promise<SignInSite[]>, none: string) => {
    setTrouble("");
    setWorks(true);
    try {
      const found = await from();
      if (found.length) setSites(found);
      else setTrouble(none);
    } catch (e) {
      setTrouble(reason(e));
    }
    setWorks(false);
  };
  const ofFile = async (picked: File): Promise<SignInSite[]> =>
    picked.size > BIGGEST ? [] : window.studio.readSignIns({ text: await picked.text() });
  const bring = (names: string[]) => {
    setWorks(true);
    window.studio
      .bringSignIns(names)
      .then(done, (e) => set({ trouble: reason(e) }))
      .finally(close);
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc
    <dialog
      ref={box}
      className="sure bring"
      aria-label={t("导入登录状态")}
      onClose={close}
      onClick={(e) => e.target === box.current && close()}
    >
      <div>
        <h2>{t("导入登录状态")}</h2>
        <p>{t("网页标签会登录你选的网站，agent 也能在上面以你的身份操作。")}</p>
        {sites ? (
          <Sites sites={sites} bring={bring} close={close} />
        ) : (
          <>
            {open.map((name, i) => (
              <button
                key={name}
                type="button"
                className="row origin"
                disabled={works}
                onClick={() => void read(() => window.studio.readSignIns({ browser: i }), t("这个浏览器里没有登录状态"))}
              >
                <Icon name="web" />
                {name}
              </button>
            ))}
            {!open.length && !closed.length && <p className="hint">{t("没有找到其他浏览器")}</p>}
            <input
              ref={file}
              type="file"
              hidden
              accept=".txt,.json"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (picked) void read(() => ofFile(picked), t("这个文件里没有还能用的 cookie"));
              }}
            />
            {trouble && (
              <p className="trouble" role="alert">
                {trouble}
              </p>
            )}
            {closed.length > 0 && (
              <div className="origin sealed">
                <span>
                  {closed.join(lang === "zh" ? "、" : ", ")}
                  <small>{t("不允许其他程序读取。在网页标签里登录一次就会保留。")}</small>
                </span>
                <button
                  type="button"
                  className="plain"
                  disabled={works}
                  onClick={() => {
                    close();
                    leaveSettings();
                    openTab("web", true);
                  }}
                >
                  {t("去登录")}
                </button>
              </div>
            )}
            <div className="buttons">
              <button type="button" className="plain by-hand" disabled={works} onClick={() => file.current?.click()}>
                {t("用 cookie 文件…")}
              </button>
              {works && <Spinner />}
              <button type="button" className="plain" onClick={close}>
                {t("取消")}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

/** The row of the settings that begins it. */
export function SignIns(): ReactNode {
  const { t, lang } = useWords();
  const [from, setFrom] = useState<SignInSources | null>(null);
  const [went, setWent] = useState<BroughtIn | null>(null);
  const said = went && (lang === "zh" ? `已导入 ${went.sites} 个网站` : `Imported ${went.sites} ${went.sites === 1 ? "site" : "sites"}`);
  const partly = went?.partly.length ? went.partly.join(lang === "zh" ? "、" : ", ") : "";
  return (
    <div className="setting">
      <span className="said">
        {t("导入登录状态")}
        {partly ? (
          <small role="status">{lang === "zh" ? `可能还要重新登录：${partly}` : `You may have to sign in again: ${partly}`}</small>
        ) : (
          <small>{t("从这台电脑上的其他浏览器")}</small>
        )}
      </span>
      <span className="right">
        {said && (
          <span className="hint" role="status">
            {said}
          </span>
        )}
        <button
          type="button"
          className="plain"
          onClick={() => {
            setWent(null);
            window.studio.signInSources().then(setFrom, (e) => set({ trouble: reason(e) }));
          }}
        >
          {t("导入…")}
        </button>
      </span>
      {from && <Bring from={from} done={setWent} close={() => setFrom(null)} />}
    </div>
  );
}
