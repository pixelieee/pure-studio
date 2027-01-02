// Draws assets/icon.svg into the icon files of the three systems, in packaging/icons, and into assets/icon.png for the
// window. Run it when the drawing changes:
//   npx electron packaging/icons.mjs
// The files are kept in the repository, as Electron needs a screen to draw and the machines that build have none.
import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow } from "electron";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(import.meta.dirname, "icons");
const WINDOWS = [16, 20, 24, 32, 40, 48, 64, 128, 256];
/** The kinds of picture in an .icns file that are PNG, by their size. */
const MAC = { ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512 };
/** On a Mac icons have a margin, so that all are of one size to the eye. */
const BODY = 824 / 1024;

async function main() {
  const window = new BrowserWindow({ show: false });
  await window.loadURL("about:blank");
  const svg = fs.readFileSync(path.join(root, "assets", "icon.svg")).toString("base64");

  /** The drawing as a PNG with sides of `size`, of which it fills the part `body`. */
  async function draw(size, body = 1) {
    const url = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error("the drawing can't be read"));
    image.onload = () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: ${size}, height: ${size} });
      const side = Math.round(${size * body}), edge = Math.round((${size} - side) / 2);
      canvas.getContext("2d").drawImage(image, edge, edge, side, side);
      resolve(canvas.toDataURL("image/png"));
    };
    image.src = "data:image/svg+xml;base64,${svg}";
  })`);
    return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  }

  const pictures = await Promise.all(WINDOWS.map((size) => draw(size)));
  const head = Buffer.alloc(6 + 16 * WINDOWS.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(WINDOWS.length, 4);
  let at = head.length;
  WINDOWS.forEach((size, i) => {
    const entry = 6 + 16 * i;
    head[entry] = head[entry + 1] = size % 256; // 0 stands for 256
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(pictures[i].length, entry + 8);
    head.writeUInt32LE(at, entry + 12);
    at += pictures[i].length;
  });

  const parts = [];
  for (const [kind, size] of Object.entries(MAC)) {
    const picture = await draw(size, BODY);
    const top = Buffer.alloc(8);
    top.write(kind, "latin1");
    top.writeUInt32BE(picture.length + 8, 4);
    parts.push(top, picture);
  }
  const body = Buffer.concat(parts);
  const top = Buffer.alloc(8);
  top.write("icns", "latin1");
  top.writeUInt32BE(body.length + 8, 4);

  fs.mkdirSync(path.join(out, "linux"), { recursive: true });
  fs.writeFileSync(path.join(out, "icon.ico"), Buffer.concat([head, ...pictures]));
  fs.writeFileSync(path.join(out, "icon.icns"), Buffer.concat([top, body]));
  fs.writeFileSync(path.join(root, "assets", "icon.png"), await draw(256));
  for (const size of [32, 128, 256, 512]) fs.writeFileSync(path.join(out, "linux", `${size}x${size}.png`), await draw(size));
}

// Not a top-level await: Electron is ready only after this module has run to its end.
void app
  .whenReady()
  .then(main)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app.quit());
