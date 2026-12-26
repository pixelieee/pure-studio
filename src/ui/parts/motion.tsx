// Things that come and go. A part that leaves stays until its CSS transition has ended, then it is removed;
// where the system asks for less motion there is no transition, and it goes at once.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/**
 * Shows its children while `on`. `kind` names the way in and out (see css/motion.css): `grow` opens
 * downwards, `slide` opens sideways, `float` lies over the page. A part that is there from the start does not animate in.
 * `gone` is called once it has left.
 */
export function Motion({
  on,
  kind,
  gone,
  children,
}: {
  on: boolean;
  kind: "grow" | "slide" | "float";
  gone?: () => void;
  children: ReactNode;
}): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(on);
  const [still, setStill] = useState(on);
  const [last, setLast] = useState(children);
  if (on && !here) setHere(true);
  if (on && last !== children) setLast(children);
  useLayoutEffect(() => {
    if (on || !here || !box.current) return;
    let current = true;
    const leave = () => {
      setHere(false);
      setStill(false);
      gone?.();
    };
    const moves = box.current.getAnimations().map((a) => a.finished);
    if (!moves.length) leave();
    else void Promise.allSettled(moves).then(() => current && leave());
    return () => {
      current = false;
    };
  }, [on, here, gone]);
  if (!on && !here) return null;
  return (
    <div ref={box} className={`${kind}${still ? " still" : ""}${on ? "" : " leaving"}`} inert={!on}>
      {on ? children : last}
    </div>
  );
}
