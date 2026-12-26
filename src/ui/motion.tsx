// Things that come and go. A part that leaves stays until its CSS transition has ended, then it is removed;
// where the system asks for less motion there is no transition, and it goes at once.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/**
 * Shows its children while `on`. `kind` names the way in and out (see "Motion" in app.css): `grow` opens
 * downwards, `slide` opens sideways. A part that is there from the start does not animate in.
 */
export function Motion({ on, kind, children }: { on: boolean; kind: "grow" | "slide"; children: ReactNode }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(on);
  const [still] = useState(on);
  const [last, setLast] = useState(children);
  if (on && !here) setHere(true);
  if (on && last !== children) setLast(children);
  useLayoutEffect(() => {
    if (on || !here || !box.current) return;
    let current = true;
    const moves = box.current.getAnimations().map((a) => a.finished);
    if (!moves.length) setHere(false);
    else void Promise.allSettled(moves).then(() => current && setHere(false));
    return () => {
      current = false;
    };
  }, [on, here]);
  if (!on && !here) return null;
  return (
    <div ref={box} className={`${kind}${still ? " still" : ""}${on ? "" : " leaving"}`} inert={!on}>
      {on ? children : last}
    </div>
  );
}
