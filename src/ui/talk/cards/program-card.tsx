// What is asked about a desktop program, on the same card as all else: whether the task may use it, which is asked once,
// and a step that perhaps can't be undone, each time.
import type { ReactNode } from "react";
import type { ProgramQuestion } from "../../../shared/computer.ts";
import type { OwnAsk } from "../../../shared/own-asks.ts";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { answerOwn } from "../../state/own-asks.ts";
import { touched, touchIn } from "../labels/computer-label.ts";
import { nameIn } from "../labels/program-name.ts";
import { AllowCard } from "./permission-card.tsx";

export function ProgramAsk({ task, ask }: { task: string; ask: OwnAsk & ProgramQuestion }): ReactNode {
  const { t, lang } = useWords();
  const zh = lang === "zh";
  const name = exactLine(nameIn(ask.program, t, ask.name));
  const card = {
    icon: "app" as const,
    picture: ask.icon,
    decide: (allow: boolean, reason?: string) => answerOwn(task, ask, allow, reason),
  };
  if (ask.kind === "program") {
    const title = ask.looks
      ? zh
        ? `允许在这个任务里查看${name}的窗口吗？`
        : `Look at ${name} in this task?`
      : zh
        ? `允许在这个任务里使用${name}吗？`
        : `Use ${name} in this task?`;
    const reach = ask.reach && t(ask.reach === "files" ? "它能改动你的所有文件。" : "它能改动这台电脑的设置。");
    return <AllowCard {...card} title={title} rest={ask.odd ? [[t("文件位置"), ask.program]] : []} why={reach || ask.warning} yes="允许" />;
  }
  const [verb, what] = touched(touchIn(ask.does), t).map(exactLine);
  return (
    <AllowCard
      {...card}
      title={zh ? `允许在${name}里${verb}${what}吗？` : `${verb} ${what} in ${name}?`}
      rest={[
        [t("窗口"), ask.window],
        ...(ask.receiver ? [[t("收件人"), ask.receiver] as const] : []),
        ...ask.fields.filter(({ value }) => value !== ask.receiver).map(({ name, value }) => [name, value] as const),
      ]}
      why={t("这一步可能无法撤销。")}
    />
  );
}
