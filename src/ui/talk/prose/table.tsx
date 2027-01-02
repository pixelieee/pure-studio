// A table, as wide as there is room, and on a click over all of the window.
import { type ReactNode, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { PaneIcon } from "../../pane/pane-icons.tsx";
import { IconButton } from "../../parts/icons.tsx";

export function Table({ children }: { children: ReactNode }): ReactNode {
  const { t } = useWords();
  const whole = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="tabled">
      <div className="table">
        <table>{children}</table>
      </div>
      <button
        type="button"
        className="round"
        aria-label={t("放大表格")}
        title={t("放大表格")}
        onClick={() => {
          setOpen(true);
          whole.current?.showModal();
        }}
      >
        <PaneIcon name="wide" size={14} />
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it */}
      <dialog
        ref={whole}
        className="whole"
        aria-label={t("表格")}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onClose={() => setOpen(false)}
      >
        {open && (
          <div className="sheet-whole">
            <div className="table scroll">
              <table>{children}</table>
            </div>
            <IconButton name="x" label={t("关闭")} onClick={() => whole.current?.close()} />
          </div>
        )}
      </dialog>
    </div>
  );
}
