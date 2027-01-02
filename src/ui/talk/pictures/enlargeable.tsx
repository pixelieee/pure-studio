// A picture that shows whole over the window on a click, among the others of the conversation.
import { type ReactNode, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Gallery, type Seen } from "./gallery.tsx";

/** `turned`: it is shown whole now, or no more. `away`: it is not seen here, only among the others. */
export function Enlarge({
  src,
  className,
  turned,
  away,
  children,
}: {
  src: string;
  className: string;
  turned?: (whole: boolean) => void;
  away?: boolean;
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
        hidden={away}
        onClick={({ currentTarget }) => {
          const places = [...(currentTarget.closest(".talk, .say")?.querySelectorAll("[data-enlarges]") ?? [currentTarget])];
          // One that a line shows in small may be in what the line has opened too.
          const all = new Map<string, Seen>();
          for (const b of places) {
            const { src = "" } = b.querySelector("img") ?? {};
            if (!all.has(src)) all.set(src, { src, onWhite: !!b.closest(".svg") });
          }
          setAmong({ all: [...all.values()], own: [...all.keys()].indexOf(currentTarget.querySelector("img")?.src ?? "") });
          whole.current?.showModal();
          turned?.(true);
        }}
      >
        {children}
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it */}
      <dialog
        ref={whole}
        className="whole"
        aria-label={t("图")}
        // Beside the picture and its tools is the window behind it.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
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
