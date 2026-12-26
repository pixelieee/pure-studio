// Pictures in the conversation and in the message box: small, and whole on a click.
import { type ReactNode, useRef } from "react";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";

function Thumb({ src }: { src: string }): ReactNode {
  const { t } = useWords();
  const whole = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="thumb" title={t("放大")} onClick={() => whole.current?.showModal()}>
        <img src={src} alt={t("图")} />
      </button>
      <dialog ref={whole} className="whole" aria-label={t("图")}>
        <button type="button" title={t("关闭")} onClick={() => whole.current?.close()}>
          <img src={src} alt={t("图")} />
        </button>
      </dialog>
    </>
  );
}

/** With `drop`, each can be taken out again. */
export function Thumbs({ pictures, drop }: { pictures: readonly string[]; drop?: (i: number) => void }): ReactNode {
  const { t } = useWords();
  if (!pictures.length) return null;
  return (
    <div className="thumbs">
      {pictures.map((p, i) => (
        <div key={i}>
          <Thumb src={p} />
          {drop && <IconButton name="x" size={12} label={t("去掉图片")} onClick={() => drop(i)} />}
        </div>
      ))}
    </div>
  );
}
