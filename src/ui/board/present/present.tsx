// Presents pages of the board: on the whole screen, or in a window for the audience while this one shows the speaker their notes.
import { type ReactNode, useState } from "react";
import type { Page } from "../pick.ts";
import { Presenter } from "./presenter.tsx";
import { slidesWith } from "./slides.ts";
import { Stage } from "./stage.tsx";
import { useTurns } from "./turns.ts";

export type Presents = (page: string, speaks?: boolean) => void;
interface Way {
  slides: readonly Page[];
  first: string;
  end: (last: string) => void;
}

function Whole({ slides, first, end }: Way): ReactNode {
  return <Stage turns={useTurns(slides, first, end)} into={document.body} whole />;
}
function Spoken({ slides, first, end }: Way): ReactNode {
  return <Presenter turns={useTurns(slides, first, end)} />;
}

/** `present` begins with a page, `speaks`: with the view for the speaker. `stage` is what is seen then. `then`: it is over, with the page that was shown last. */
export function usePresent(pages: readonly Page[], then: (last: string) => void): { present: Presents; stage: ReactNode } {
  const [on, setOn] = useState<{ first: string; speaks: boolean } | null>(null);
  const end = (last: string) => {
    setOn(null);
    then(last);
  };
  const Shows = on?.speaks ? Spoken : Whole;
  return {
    present: (first, speaks = false) => setOn({ first, speaks }),
    stage: on && <Shows slides={slidesWith(pages, on.first)} first={on.first} end={end} />,
  };
}
