// What the pages about the agent's extensions ask it. The answers live as long as the page.
import { useCallback, useEffect, useState } from "react";
import { useWords } from "../../context.ts";
import { askAgent, renew } from "../../state/agents/processes.ts";
import { reason } from "../../state/state.ts";
import { countWaiting } from "../../state/waiting.ts";

export interface Answer<T> {
  /** Null until the first answer. */
  data: T | null;
  error: string;
  busy: boolean;
  /** Ask for something that changes it; its reply is the new answer. False when it was refused. */
  send: (message: Record<string, unknown>) => Promise<boolean>;
}

/** A request that writes something down, which the tasks that are open must take in too. */
const WRITES = /^(save|remove|enable|approve|revoke|set)_/;
/** What pure says when another program has written the file since it was read. */
const STALE = "has changed since it was read";

/** The answer to a request, asked anew when the project changes. `again`: what reads the file anew, if that is another request. */
export function useAgent<T>(message: Record<string, unknown>, project: string | null, again?: string): Answer<T> {
  const { t } = useWords();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const first = JSON.stringify(message);
  const send = useCallback(
    async (m: Record<string, unknown>) => {
      setBusy(true);
      setError("");
      try {
        setData((await askAgent(m)) as T);
        if (WRITES.test(String(m.type))) {
          renew();
          void countWaiting();
        }
        return true;
      } catch (e) {
        setError(reason(e));
        // The next try is about the file as it is now.
        if (reason(e).includes(STALE))
          await askAgent(again ? { type: again } : JSON.parse(first)).then(
            (d) => setData(d as T),
            () => {},
          );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [first, again],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project has other answers
  useEffect(() => {
    setData(null);
    void send(JSON.parse(first));
  }, [first, project, send]);
  return { data, error: error.includes(STALE) ? t("文件刚在别处改过，已经重新读取，请再保存一次。") : error, busy, send };
}
