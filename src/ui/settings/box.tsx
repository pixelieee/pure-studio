// The settings lie over the window as a box of their own: what the user was at stays in sight behind it, and is there
// again when it closes.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Fence } from "../parts/fence.tsx";
import { IconButton } from "../parts/icons.tsx";
import type { State } from "../state/state.ts";
import { leaveSettings } from "../state/view.ts";
import { SettingsNav } from "./nav.tsx";
import { Settings } from "./settings.tsx";

export function SettingsBox({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDialogElement>(null);
  /** The page that is drawn: it stays until the box has gone. */
  const [page, setPage] = useState(state.settings);
  if (state.settings && state.settings !== page) setPage(state.settings);
  const open = !!state.settings;
  useLayoutEffect(() => {
    const dialog = box.current;
    if (!dialog || dialog.open === open) return;
    if (open) {
      dialog.showModal();
      dialog.focus(); // and not its first field
      return;
    }
    dialog.close();
    let current = true;
    void Promise.allSettled(dialog.getAnimations().map((a) => a.finished)).then(() => current && setPage(null));
    return () => {
      current = false;
    };
  }, [open]);
  if (!page) return null;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it; the key for that is Esc, which goes to what is open in it first
    <dialog
      ref={box}
      className="prefs"
      tabIndex={-1}
      closedby="none"
      aria-label={t("设置")}
      onClick={(e) => e.target === box.current && leaveSettings()}
    >
      <div>
        <SettingsNav page={page} state={state} />
        <Fence key={page}>
          <Settings state={state} page={page} />
        </Fence>
        <IconButton name="x" label={t("关闭")} onClick={leaveSettings} />
      </div>
    </dialog>
  );
}
