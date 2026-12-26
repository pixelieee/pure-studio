// Putting text on the clipboard.

/** Whether it is there now: the system refuses a window that is not in front. */
export const copyText = (text: string): Promise<boolean> =>
  navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  );
