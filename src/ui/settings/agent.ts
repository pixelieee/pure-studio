// What the pages about the agent's extensions ask it. The answers live as long as the page.
import { useCallback, useEffect, useState } from "react";
import { askAgent } from "../state/processes.ts";
import { reason } from "../state/state.ts";

export interface Answer<T> {
  /** Null until the first answer. */
  data: T | null;
  error: string;
  busy: boolean;
  /** Ask for something that changes it; its reply is the new answer. False when it was refused. */
  send: (message: Record<string, unknown>) => Promise<boolean>;
}

/** The answer to a request, asked anew when the project changes. */
export function useAgent<T>(message: Record<string, unknown>, project: string | null): Answer<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const send = useCallback(async (m: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    try {
      setData((await askAgent(m)) as T);
      return true;
    } catch (e) {
      setError(reason(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  const first = JSON.stringify(message);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project has other answers
  useEffect(() => {
    setData(null);
    void send(JSON.parse(first));
  }, [first, project, send]);
  return { data, error, busy, send };
}
