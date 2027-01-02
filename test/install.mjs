// Installs the packed app for Windows, tries it, installs it once more over itself, removes it, and tells what each step
// left on the computer: node test/install.mjs <installer> [folder for a picture]
// It writes to the start menu and the registry of whoever runs it, so it runs only where a machine is thrown away.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

if (process.platform !== "win32" || !process.env.GITHUB_ACTIONS) throw new Error("only on a Windows machine of GitHub Actions");
const installer = path.resolve(process.argv[2]);
const { APPDATA, LOCALAPPDATA, USERPROFILE } = process.env;
const KEYS = [
  "HKCU\\Software",
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
  "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
];
const FOLDERS = [
  LOCALAPPDATA,
  path.join(LOCALAPPDATA, "Programs"),
  APPDATA,
  path.join(APPDATA, "Microsoft", "Windows", "Start Menu", "Programs"),
  "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
  path.join(USERPROFILE, "Desktop"),
  USERPROFILE,
  process.env.ProgramFiles,
];

/** Nothing for a key that is not there: a new user has no list of programs yet. */
function query(key) {
  const { status, stdout, stderr } = spawnSync("reg", ["query", key], { encoding: "utf8" });
  if (status !== 0 && !stderr.includes("unable to find")) throw new Error(`reg query ${key}: ${stderr}`);
  return stdout.split(/\r?\n/);
}
/** All places where an installer may leave something. */
const places = () =>
  new Set([
    ...KEYS.flatMap((key) => query(key).filter((line) => line.startsWith("HKEY_"))),
    ...FOLDERS.flatMap((dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => path.join(dir, name)) : [])),
  ]);
/** What the machine's own Firefox makes when it first runs, which it does by itself at some time. */
const OTHERS = /\\Mozilla$/;
const added = (before) => [...places()].filter((place) => !before.has(place) && !OTHERS.test(place));
const tell = (what, list) => console.log(`${what}:\n${list.map((l) => `  ${l}`).join("\n") || "  nothing"}`);
const run = (program, args) => execFileSync(program, args, { stdio: "inherit" });

const before = places();
run(installer, ["/S"]);
const installed = added(before);
tell("Installing added", installed);
const entry = installed.find((place) => /\\Uninstall\\/.test(place));
assert.ok(entry?.startsWith("HKEY_CURRENT_USER"), "it stands among the programs of this user");
const values = Object.fromEntries(
  query(entry).flatMap((line) => {
    const m = /^\s+(\S+)\s+REG_\w+\s+(.*)$/.exec(line);
    return m ? [[m[1], m[2]]] : [];
  }),
);
tell(
  "Its entry says",
  Object.entries(values).map(([name, value]) => `${name} = ${value}`),
);
const [, uninstaller] = /^"([^"]+)"/.exec(values.QuietUninstallString);
const folder = path.dirname(uninstaller);
assert.ok(folder.toLowerCase().startsWith(LOCALAPPDATA.toLowerCase()), "it lies in the folder of this user");

run(process.execPath, ["test/installed.mjs", path.join(folder, "Pure Studio.exe"), ...process.argv.slice(3)]);

// What a user has by then.
const data = path.join(APPDATA, "Pure Studio");
fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, "settings.json"), "{}");

run(installer, ["/S"]);
assert.ok(fs.existsSync(path.join(folder, "Pure Studio.exe")), "installing over it leaves it in its place");

run(uninstaller, ["/currentuser", "/S"]);
// It goes on from a copy of itself, as no program can remove its own file.
const end = Date.now() + 60_000;
while (fs.existsSync(folder) || added(before).some((place) => place === entry)) {
  if (Date.now() > end) break;
  await new Promise((r) => setTimeout(r, 200));
}
const left = added(before);
tell("Removing it left", left);
assert.deepEqual(left, [data], "only the data of the user stays");
assert.ok(fs.existsSync(path.join(data, "settings.json")));
