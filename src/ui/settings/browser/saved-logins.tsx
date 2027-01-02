// The logins that the user saves for agents to fill in: a site, a name and a password each. A password goes from its field
// to the main process, once, and is not kept in the window.
import { type FormEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { loginSiteOf, shortOf } from "../../../shared/address.ts";
import type { SavedLogin } from "../../../shared/bridge.ts";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { Sure } from "../../parts/sure.tsx";
import { reason, set } from "../../state/state.ts";
import type { Word } from "../../words.ts";
import { Field } from "../models/key-form.tsx";
import { Group } from "../rows.tsx";

function Adding({ done, close }: { done: () => void; close: () => void }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  const [trouble, setTrouble] = useState<Word | null>(null);
  const [works, setWorks] = useState(false);
  useLayoutEffect(() => box.current?.showModal(), []);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const said = new FormData(e.currentTarget);
    const [name, password] = [String(said.get("name")).trim(), String(said.get("password"))];
    const site = loginSiteOf(String(said.get("site")).trim());
    if (!site) return setTrouble("只能保存 https 网站或本机地址");
    if (!name || !password.trim()) return setTrouble("请填写账号和密码");
    setWorks(true);
    window.studio.saveLogin({ site, name }, password).then(
      () => {
        done();
        close();
      },
      () => {
        setTrouble("保存失败");
        setWorks(false);
      },
    );
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc
    <dialog
      ref={box}
      className="sure bring"
      aria-label={t("添加登录信息")}
      onClose={close}
      onClick={(e) => e.target === box.current && close()}
    >
      <div>
        <h2>{t("添加登录信息")}</h2>
        <form className="form" onSubmit={save} onInput={() => setTrouble(null)}>
          <Field label="网站" name="site" wrong={trouble === "只能保存 https 网站或本机地址"} placeholder="example.com" />
          <Field label="账号" name="name" />
          <Field label="密码" name="password" type="password" />
          {trouble && (
            <p className="trouble" role="alert">
              {t(trouble)}
            </p>
          )}
          <div className="buttons">
            <button type="button" className="plain" onClick={close}>
              {t("取消")}
            </button>
            <button type="submit" className="main" disabled={works}>
              {t("保存")}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

/** A group of the settings: what is saved, with the way to add one and to remove each. */
export function SavedLogins(): ReactNode {
  const { t, lang } = useWords();
  const [saved, setSaved] = useState<{ can: boolean; logins: SavedLogin[] } | null>(null);
  const [adds, setAdds] = useState(false);
  const [drops, setDrops] = useState<SavedLogin | null>(null);
  const read = () => void window.studio.savedLogins().then(setSaved, (e) => set({ trouble: reason(e) }));
  useEffect(read, []);
  const { can = true, logins = [] } = saved ?? {};
  return (
    <Group title={t("保存的登录信息")}>
      <div className="setting">
        <span>{t(can ? "agent 每次填写前都会询问你，密码对模型隐藏" : "这台电脑无法加密保存密码")}</span>
        <button type="button" className="plain" disabled={!saved || !can} onClick={() => setAdds(true)}>
          {t("添加")}
        </button>
      </div>
      {logins.map((l) => (
        <div key={`${l.site} ${l.name}`} className="setting">
          <span className="said">
            {exactLine(shortOf(l.site))}
            <small>{exactLine(l.name)}</small>
          </span>
          <button type="button" className="plain" onClick={() => setDrops(l)}>
            {t("移除")}
          </button>
        </div>
      ))}
      {adds && <Adding done={read} close={() => setAdds(false)} />}
      {drops && (
        <Sure
          title={lang === "zh" ? `移除 ${shortOf(drops.site)} 的登录信息？` : `Remove the login for ${shortOf(drops.site)}?`}
          text={exactLine(drops.name)}
          yes={t("移除")}
          act={() => void window.studio.dropLogin(drops).then(read, (e) => set({ trouble: reason(e) }))}
          close={() => setDrops(null)}
        />
      )}
    </Group>
  );
}
