// Asks before something that takes work away. The way out comes first and so has the focus: Enter is not a yes.
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useWords } from "../context.ts";

/** `yes` names what `act` does. `mild`: nothing is lost by it. */
export function Sure({
  title,
  text,
  yes,
  mild = false,
  act,
  close,
}: {
  title: string;
  text: string;
  yes: string;
  mild?: boolean;
  act: () => void;
  close: () => void;
}): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => box.current?.showModal(), []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc
    <dialog
      ref={box}
      className={mild ? "sure mild" : "sure"}
      role="alertdialog"
      aria-label={title}
      onClose={close}
      onClick={(e) => e.target === box.current && close()}
    >
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="buttons">
          <button type="button" className="plain" onClick={close}>
            {t("取消")}
          </button>
          <button
            type="button"
            className="main"
            onClick={() => {
              close();
              act();
            }}
          >
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  );
}
