// A page of the board laid out once more, out of sight and without its scripts, for what has to be measured or changed in it.

/** `html`: what it looks like at first (first-look.ts). `f` gets the document, with its fonts there; afterwards it is gone. */
export async function laidOut<T>(html: string, w: number, h: number, f: (drawn: Document) => T): Promise<T> {
  const place = document.createElement("div");
  place.className = "first-look";
  place.inert = true;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  [frame.width, frame.height] = [String(w), String(h)];
  const loaded = new Promise((r) => {
    frame.onload = r;
  });
  frame.srcdoc = html;
  place.append(frame);
  document.body.append(place);
  try {
    await loaded;
    await frame.contentDocument!.fonts.ready;
    return f(frame.contentDocument!);
  } finally {
    place.remove();
  }
}
