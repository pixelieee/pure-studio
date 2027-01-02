// The frame of every form in which the user writes something of their own: an agent, a server, a hook.
import { type ClipboardEventHandler, type FormEvent, type ReactNode, useState } from "react";
import { useWords } from "../../context.ts";
import { Trouble } from "./parts.tsx";

/** All of a form that opens can be seen, with its buttons. */
const intoView = (form: HTMLElement | null): void => form?.scrollIntoView({ block: "nearest" });

/** `ready`: it can be saved as it is. `save`: whether that went well; the form closes then. `error`: why it did not. */
export function WritingForm({
  label,
  ready,
  error,
  close,
  save,
  paste,
  children,
}: {
  label: string;
  ready: boolean;
  error: string;
  close: () => void;
  save: () => Promise<boolean>;
  paste?: ClipboardEventHandler;
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const [busy, setBusy] = useState(false);
  /** Only what was refused here is shown, not what went wrong before. */
  const [tried, setTried] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    if (await save()) return close();
    setBusy(false);
    setTried(true);
  };
  return (
    <form
      ref={intoView}
      className="form writing"
      aria-label={label}
      onSubmit={(e) => void submit(e)}
      onPaste={paste}
      onKeyDown={(e) => {
        // A menu in it closes first.
        if (e.key !== "Escape" || (e.target as HTMLElement).closest(".menu")) return;
        e.stopPropagation();
        close();
      }}
    >
      {children}
      {tried && <Trouble>{error}</Trouble>}
      <div className="buttons">
        <button type="button" className="plain" onClick={close}>
          {t("取消")}
        </button>
        <button type="submit" className="main" disabled={!ready || busy}>
          {t("保存")}
        </button>
      </div>
    </form>
  );
}

/** What it is called. `doubled`: something else has that name. */
export function NameField({
  name,
  doubled,
  example,
  mono = false,
  set,
}: {
  name: string;
  doubled: boolean;
  example: string;
  mono?: boolean;
  set: (name: string) => void;
}): ReactNode {
  const { t } = useWords();
  return (
    <label className="field">
      <span>
        {t("名称")}
        {doubled && <em>{t("名称已被使用")}</em>}
      </span>
      <input
        className={mono ? "mono" : undefined}
        value={name}
        placeholder={example}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={doubled || undefined}
        // biome-ignore lint/a11y/noAutofocus: the user just asked for this form
        autoFocus
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
