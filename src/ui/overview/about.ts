// What the overview says about the place a task works in: git tells the branch, the agent what it reads and is
// connected to. Asked when the card opens; what was known the last time is shown until then.
import { useEffect, useState } from "react";
import { type Instructions, type Server, theirs } from "../../shared/config.ts";
import { ask, askAgent } from "../state/processes.ts";
import type { Task } from "../state/state.ts";

export interface About {
  /** Or the commit, where there is no branch. "" outside of a repository. */
  branch: string;
  /** The instruction files that the agent reads. */
  files: string[];
  servers: Server[];
}

const NOTHING: About = { branch: "", files: [], servers: [] };

/** The last answers, by project. */
const known = new Map<string, About>();

export function useAbout({ id, project, live }: Task): About {
  const [about, setAbout] = useState(known.get(project) ?? NOTHING);
  useEffect(() => {
    let current = true;
    // Its own process knows what it is connected to. One that rests is not started for this.
    const agent = (type: string): Promise<unknown> => (live ? ask(id, { type }) : askAgent({ type }));
    const tell = (part: Partial<About>) => {
      const now = { ...(known.get(project) ?? NOTHING), ...part };
      known.set(project, now);
      if (current) setAbout(now);
    };
    // Each on its own: an older agent refuses what it does not know, and a folder may have no repository.
    window.studio.aboutCommit(project, []).then(
      ({ branch }) => tell({ branch }),
      () => tell({ branch: "" }),
    );
    agent("instructions").then(
      (a) => tell({ files: (a as Instructions).files.map((f) => f.path) }),
      () => tell({ files: [] }),
    );
    agent("mcp").then(
      (a) => tell({ servers: theirs((a as { servers: Server[] }).servers) }),
      () => tell({ servers: [] }),
    );
    return () => {
      current = false;
    };
  }, [id, project, live]);
  return about;
}
