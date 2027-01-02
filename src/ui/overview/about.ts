// What the overview says about the place a task works in: git tells the branch, the agent what it reads and is
// connected to. Asked when the card opens; what was known the last time is shown until then.
import { useEffect, useState } from "react";
import { type Instructions, type Memory, type Server, theirs } from "../../shared/config.ts";
import { ask } from "../state/agents/calls.ts";
import { askAgent } from "../state/agents/processes.ts";
import type { Task } from "../state/state.ts";

export interface About {
  /** Or the commit, where there is no branch. "" outside of a repository. */
  branch: string;
  /** The instruction files that the agent reads. */
  files: string[];
  servers: Server[];
  /** What the agent remembers can be looked at. */
  memory: boolean;
  /** So many things it would remember wait for the user. */
  suggested: number;
}

const NOTHING: About = { branch: "", files: [], servers: [], memory: false, suggested: 0 };

/** The last answers, by project, and whether it is pure. */
const known = new Map<string, About>();

export function useAbout({ id, project, live, guest, thread }: Task): About {
  /** Beside the conversation it stays: when a turn is over it is asked again. */
  const { running } = thread;
  // What the agent of another maker reads and is connected to is not known here.
  const others = !!guest;
  const place = others ? `others in ${project}` : project;
  const [about, setAbout] = useState(known.get(place) ?? NOTHING);
  const [times, setTimes] = useState(0);
  // Another branch may be there by then, also one that was chosen in this window.
  useEffect(() => {
    const again = () => setTimes((n) => n + 1);
    addEventListener("focus", again);
    return () => removeEventListener("focus", again);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `running` and `times` are when, not what
  useEffect(() => {
    let current = true;
    // Its own process knows what it is connected to. One that rests is not started for this.
    const agent = (type: string): Promise<unknown> => (live ? ask(id, { type }) : askAgent({ type }));
    const tell = (part: Partial<About>) => {
      const now = { ...(known.get(place) ?? NOTHING), ...part };
      known.set(place, now);
      if (current) setAbout(now);
    };
    // Each on its own: an older agent refuses what it does not know, and a folder may have no repository.
    window.studio.aboutCommit(project, []).then(
      ({ branch }) => tell({ branch }),
      () => tell({ branch: "" }),
    );
    if (!others) {
      agent("instructions").then(
        (a) => tell({ files: (a as Instructions).files.map((f) => f.path) }),
        () => tell({ files: [] }),
      );
      agent("mcp").then(
        (a) => tell({ servers: theirs((a as { servers: Server[] }).servers) }),
        () => tell({ servers: [] }),
      );
      agent("memory").then(
        (a) => tell({ memory: !(a as Memory).off, suggested: (a as Memory).suggestions.length }),
        () => tell({ memory: false }),
      );
    }
    return () => {
      current = false;
    };
  }, [id, project, place, live, others, running, times]);
  return about;
}
