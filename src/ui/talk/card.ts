// What the cards that wait for the user have in common. Pure but for the message box.

/** Who asks, when it is not the agent of the task itself. */
export const from = (agent: string): string => (agent === "agent" ? "" : agent.replace(/^agent\//, ""));

/** How long a card that has just come takes no key: one that was meant for the message box must not answer it. */
export const SETTLE_MS = 600;

export const message = (): HTMLTextAreaElement | null => document.querySelector("#message");

/** Whether the user is writing nothing just now, so that the keys may go to a card. */
export const unoccupied = (): boolean => {
  const at = document.activeElement;
  return at === document.body || (at === message() && !message()?.value);
};
