// The desktop program that an agent uses at this moment: a small picture of its window as it is, with the agent's
// pointer where it does something, a way to that window, and an end to it. The user's own pointer stays theirs.
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import type { ComputerNow, ComputerPicture } from "../../../shared/computer.ts";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { Icon } from "../../parts/icons.tsx";
import { letGo } from "../../state/computer.ts";
import { nameIn } from "../labels/program-name.ts";
import { Enlarge } from "../pictures/enlargeable.tsx";

/** Between two pictures, in ms: a window that does not change costs one look and no picture. */
const EVERY = 400;
/** The longest side asked for, in pixels: for a sharp small picture, and for a whole one. */
const [SMALL, WHOLE] = [720, 1600];
/** So long, in ms, a click that could not bring the window up is answered. */
const ANSWER = 2500;
/** The room that the picture has, in px. */
const ROOM = { width: 360, height: 220 };

/** The window as it looks now, or null where it gives no picture. Nothing is asked for while `box` is out of sight, or this window is. */
function usePicture(task: string, side: number, box: RefObject<HTMLElement | null>): ComputerPicture | null {
  const [shown, setShown] = useState<ComputerPicture | null>(null);
  useEffect(() => {
    let [on, seen, stamp] = [true, true, ""];
    let timer: ReturnType<typeof setTimeout>;
    const eye = new IntersectionObserver(([entry]) => {
      seen = entry!.isIntersecting;
    });
    eye.observe(box.current!);
    const look = async () => {
      const next = seen && !document.hidden ? await window.studio.pictureProgram(task, stamp, side).catch(() => null) : "same";
      if (!on) return;
      if (next !== "same") {
        stamp = next?.stamp ?? "";
        setShown(next);
      }
      timer = setTimeout(look, EVERY);
    };
    void look();
    return () => {
      on = false;
      clearTimeout(timer);
      eye.disconnect();
    };
  }, [task, side, box]);
  return shown;
}

export function UsedProgram({ task, uses }: { task: string; uses: ComputerNow }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLElement>(null);
  const [whole, setWhole] = useState(false);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    if (!kept) return;
    const timer = setTimeout(() => setKept(false), ANSWER);
    return () => clearTimeout(timer);
  }, [kept]);
  const picture = usePicture(task, whole ? WHOLE : SMALL, box);
  const { at, program, name, icon, title } = uses;
  const width = picture && Math.min(ROOM.width, (ROOM.height * picture.width) / picture.height);
  // In a window that has another shape since then, the place is another one.
  const there = at && picture && Math.abs(at.wide / (picture.width / picture.height) - 1) < 0.02;
  return (
    <section ref={box} className="program">
      {picture && width && (
        <Enlarge src={picture.url} className="sight" turned={setWhole}>
          <img src={picture.url} alt={exactLine(title)} style={{ width, aspectRatio: picture.width / picture.height }} />
          {there && (
            <svg className="point" viewBox="0 0 16 16" aria-hidden="true" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}>
              <path d="M1 1l4.6 12.5 2.3-5.6 5.6-2.3z" />
            </svg>
          )}
        </Enlarge>
      )}
      <div className="hold">
        {icon ? <img src={icon} alt="" /> : <Icon name="app" size={16} />}
        <span className="cut" title={exactLine(title)}>
          {exactLine(nameIn(program, t, name))}
        </span>
        <button type="button" onClick={() => void window.studio.showProgram(task).then((came) => setKept(!came))}>
          {t(kept ? "未能显示" : "显示窗口")}
        </button>
        <button type="button" onClick={() => letGo(task)}>
          {t("停止")}
        </button>
      </div>
    </section>
  );
}
