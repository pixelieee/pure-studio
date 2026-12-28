// Asks before a conversation is compacted: the agent goes on with a summary, and there is no way back.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { compact } from "../state/settings.ts";
import { Sure } from "./sure.tsx";

export function SureOfPacking({ task, close }: { task: string; close: () => void }): ReactNode {
  const { t } = useWords();
  return (
    <Sure
      title={t("压缩这段对话？")}
      text={t("agent 之后只凭摘要继续，前面的细节可能丢失。不能撤销。")}
      yes={t("压缩")}
      act={() => void compact(task)}
      close={close}
    />
  );
}
