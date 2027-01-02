// Pictures in the conversation and in the message box: small, and whole on a click.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { Enlarge } from "./enlargeable.tsx";

/** With `drop`, each can be taken out again. */
export function Thumbs({ pictures, drop }: { pictures: readonly string[]; drop?: (i: number) => void }): ReactNode {
  const { t } = useWords();
  if (!pictures.length) return null;
  return (
    <div className="thumbs">
      {pictures.map((p, i) => (
        <div key={i}>
          <Enlarge src={p} className="thumb">
            <img src={p} alt={t("图")} />
          </Enlarge>
          {drop && <IconButton name="x" size={12} label={t("移除图片")} onClick={() => drop(i)} />}
        </div>
      ))}
    </div>
  );
}
