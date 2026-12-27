// A picture that shows whole over the window on a click, and goes with the next one.
import { type ReactNode, useRef } from "react";
import { useWords } from "../context.ts";

/** `turned`: it is shown whole now, or no more. */
export function Enlarge({
  src,
  className,
  turned,
  children,
}: {
  src: string;
  className: string;
  turned?: (whole: boolean) => void;
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const whole = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        title={t("放大")}
        onClick={() => {
          whole.current?.showModal();
          turned?.(true);
        }}
      >
        {children}
      </button>
      <dialog ref={whole} className="whole" aria-label={t("图")} onClose={() => turned?.(false)}>
        <button type="button" title={t("关闭")} onClick={() => whole.current?.close()}>
          <img src={src} alt={t("图")} />
        </button>
      </dialog>
    </>
  );
}
