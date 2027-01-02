// The card on which the user says whether something may be done: what it is, whole, and yes, what else yes can mean, or
// no with a reason. Whoever asks, pure or the app itself, does it here.
import { type ReactNode, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { keysOf } from "../../keys.ts";
import { exact, exactLine } from "../../parts/exact.ts";
import { Icon, type IconName } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { message } from "./card.ts";
import { useCardKeys } from "./card-keys.ts";

/** Something else that yes can mean. */
export interface Further {
  name: string;
  note?: string;
  pick: () => void;
}

export function AllowCard({
  icon,
  picture,
  title,
  beside,
  children,
  rest = [],
  why,
  choice,
  yes = "允许一次",
  once = true,
  more = [],
  reasons = true,
  decide,
}: {
  icon: IconName;
  /** Stands in place of the icon: a data URL. */
  picture?: string | undefined;
  title: string;
  /** Stands after the title. */
  beside?: ReactNode;
  /** What it is about, whole. */
  children?: ReactNode;
  /** What else there is to know, by name. */
  rest?: readonly (readonly [name: string, value: string])[];
  why?: string | undefined;
  /** Where the user says which of several things the yes is for. */
  choice?: ReactNode;
  yes?: "允许一次" | "允许";
  /** Whether there is a plain yes. Without it there is only what `more` offers: no button and no key for any of that. */
  once?: boolean;
  more?: readonly Further[];
  /** Whether a no can be told with a reason; else it is one click. */
  reasons?: boolean;
  decide: (allow: boolean, reason?: string) => void;
}): ReactNode {
  const { t } = useWords();
  const card = useRef<HTMLElement>(null);
  const [no, setNo] = useState(false);
  const leaving = (then: () => void) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    then();
  };
  const keys = useCardKeys(card, () => once && leaving(() => decide(true)));
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="asking">
        {picture ? (
          <img className="emblem" src={picture} alt="" />
        ) : (
          <span className="badge">
            <Icon name={icon} />
          </span>
        )}
        <h2>{title}</h2>
        {beside}
      </div>
      <div className="told scroll">
        {children}
        {rest.length > 0 && (
          <dl className="rest">
            {rest.map(([name, value], i) => (
              <div key={i}>
                <dt>{exactLine(name)}</dt>
                <dd>{exact(value)}</dd>
              </div>
            ))}
          </dl>
        )}
        {why && <p className="why">{exact(why)}</p>}
      </div>
      {choice}
      {no ? (
        <form
          className="buttons"
          onSubmit={(e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason")).trim();
            leaving(() => decide(false, reason));
          }}
        >
          <input
            // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
            autoFocus
            name="reason"
            autoComplete="off"
            aria-label={t("告诉 agent 应该怎么做（可选）")}
            placeholder={t("告诉 agent 应该怎么做（可选）")}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setNo(false);
            }}
          />
          <button type="submit" className="plain">
            {t("拒绝")}
          </button>
        </form>
      ) : (
        <div className="buttons">
          <button type="button" className="plain no" onClick={() => (reasons ? setNo(true) : leaving(() => decide(false)))}>
            {t("拒绝")}
          </button>
          <span className="split">
            {once && (
              <button type="button" className="main once" title={keysOf("允许一次")} onClick={() => leaving(() => decide(true))}>
                {t(yes)}
              </button>
            )}
            {more.length > 0 && (
              <Menu
                label={t("更多允许方式")}
                {...(once ? { className: "main other-yes" } : { text: t("更多允许方式"), className: "plain" })}
              >
                {(close) =>
                  more.map(({ name, note, pick }, i) => (
                    <Entry
                      key={i}
                      name={name}
                      {...(note && { note })}
                      on={false}
                      pick={() => {
                        close();
                        leaving(pick);
                      }}
                    />
                  ))
                }
              </Menu>
            )}
          </span>
        </div>
      )}
    </section>
  );
}
