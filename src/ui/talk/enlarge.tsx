// A picture that shows whole over the window on a click, among the others of the conversation.
import { type ReactNode, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Gallery, type Seen } from "./gallery.tsx";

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
  /** The pictures around it as they were on the click, and which one it is. */
  const [among, setAmong] = useState<{ all: readonly Seen[]; own: number } | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        title={t("放大")}
        data-enlarges
        onClick={({ currentTarget }) => {
          const all = [...(currentTarget.closest(".talk, .say")?.querySelectorAll("[data-enlarges]") ?? [currentTarget])];
          setAmong({
            all: all.map((b) => ({ src: b.querySelector("img")?.src ?? "", onWhite: !!b.closest(".svg") })),
            own: all.indexOf(currentTarget),
          });
          whole.current?.showModal();
          turned?.(true);
        }}
      >
        {children}
      </button>
      <dialog
        ref={whole}
        className="whole"
        aria-label={t("图")}
        onClose={() => {
          setAmong(null);
          turned?.(false);
        }}
      >
        {among && (
          // The one that was clicked on may be another by now: a program's window goes on.
          <Gallery
            all={among.all.with(among.own, { ...among.all[among.own]!, src })}
            first={among.own}
            close={() => whole.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}
