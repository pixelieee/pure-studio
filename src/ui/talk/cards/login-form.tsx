// The card on which the user types a login for a page that the agent uses. What is typed goes from here to the page: not
// into the conversation, and to no model.
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { shortOf } from "../../../shared/address.ts";
import type { LoginPart, OwnAsk, TypedLogin } from "../../../shared/own-asks.ts";
import { useWords } from "../../context.ts";
import { exact } from "../../parts/exact.ts";
import { Icon } from "../../parts/icons.tsx";
import { answerOwn, signIn } from "../../state/own-asks.ts";
import { turnTab } from "../../state/view.ts";
import type { Word } from "../../words.ts";
import { Look } from "../steps/go-to-page.tsx";
import { message, unoccupied } from "./card.ts";

const NAMES: Record<LoginPart, Word> = { name: "账号", password: "密码", code: "验证码" };

/** `chosen`: the user has just asked for this form, so the keys go there. */
export function LoginForm({ task, ask, chosen }: { task: string; ask: OwnAsk & { kind: "login" }; chosen: boolean }): ReactNode {
  const { t, lang } = useWords();
  const { page, site, wants, as, keeps } = ask;
  const form = useRef<HTMLFormElement>(null);
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    if (chosen || unoccupied()) form.current?.querySelector("input")?.focus();
  }, [chosen]);
  const typed = (): TypedLogin => {
    const said = new FormData(form.current!);
    const parts = wants.map((w) => [w, String(said.get(w))]);
    return { ...Object.fromEntries(parts), keep: said.has("keep") };
  };
  const leaving = (then: () => void) => {
    if (form.current?.contains(document.activeElement)) message()?.focus();
    then();
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (whole) leaving(() => signIn(task, ask, typed()));
  };
  return (
    <form
      ref={form}
      className="ask"
      aria-label={t("待确认")}
      onSubmit={send}
      onInput={() => setWhole(wants.every((w) => typed()[w]?.trim()))}
    >
      <div className="asking">
        <span className="badge">
          <Icon name="web" />
        </span>
        <h2>{lang === "zh" ? `登录 ${shortOf(site)}` : `Sign in to ${shortOf(site)}`}</h2>
        <Look page={page} />
      </div>
      <div className="creds">
        {as && <p>{exact(as)}</p>}
        {wants.map((w) => (
          <input
            key={w}
            name={w}
            type={w === "password" ? "password" : "text"}
            inputMode={w === "code" ? "numeric" : undefined}
            autoComplete="off"
            spellCheck={false}
            aria-label={t(NAMES[w])}
            placeholder={t(NAMES[w])}
          />
        ))}
      </div>
      <p className="why">{t("仅填入这个网页，不会发送给模型")}</p>
      {keeps && (
        <label className="keep">
          <input type="checkbox" name="keep" />
          {t("加密保存到这台电脑")}
        </label>
      )}
      <div className="buttons">
        <button type="button" className="plain no" onClick={() => leaving(() => answerOwn(task, ask, false))}>
          {t("取消")}
        </button>
        <button
          type="button"
          className="plain"
          onClick={() => {
            turnTab(page);
            signIn(task, ask);
          }}
        >
          {t("我自己在网页里登录")}
        </button>
        <button type="submit" className="main" disabled={!whole}>
          {t("填入网页")}
        </button>
      </div>
    </form>
  );
}
