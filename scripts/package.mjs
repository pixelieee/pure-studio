// Builds the installer of this system into out/: npm run package [-- --dir] [-- --x64 --arm64]
//   --dir    only the unpacked app
//   --x64, --arm64    for these processors; without, for the one of this computer
// The tools are in packaging/, with a lock file of their own, and the agent is built from the commit in packaging/pure.json.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "out");
const at = (...parts) => path.join(root, ...parts);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const flags = process.argv.slice(2);
const unknown = flags.find((f) => !["--dir", "--x64", "--arm64"].includes(f));
if (unknown) throw new Error(`unknown flag ${unknown}`);
const wanted = flags.filter((f) => f !== "--dir").map((f) => f.slice(2));
const cpus = wanted.length ? wanted : [process.arch];

const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"] });
/** npm is a .cmd on Windows, which needs a shell: its program is run with this Node instead. */
const npm = (args, cwd) => {
  const cli = process.env.npm_execpath ?? path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (process.platform === "win32" || process.env.npm_execpath) run(process.execPath, [cli, ...args], cwd);
  else run("npm", args, cwd);
};
const fresh = (dir) => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
/** Nothing that only helps to write or debug the code. */
const ships = (file) => !/\.(map|pdb|tsbuildinfo|[cm]?ts)$|\.test\.js$/.test(file);

/** A folder with the agent in `pure`, as its standalone build packs it, from the pinned commit; built once for each. */
function pure() {
  const { repository, commit } = readJson(at("packaging", "pure.json"));
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("packaging/pure.json: the commit has to be a full one");
  const done = path.join(out, `pure-${commit}`);
  if (fs.existsSync(done)) return done;
  const source = fresh(path.join(out, "pure-source"));
  const git = (...args) => run("git", args, source);
  git("init", "-q");
  git("fetch", "-q", "--depth", "1", repository, commit);
  git("checkout", "-q", "FETCH_HEAD");
  npm(["ci", "--ignore-scripts", "--no-audit", "--no-fund"], source);
  npm(["run", "build"], source);
  run(process.execPath, ["scripts/standalone.mjs", "packed"], source);
  const [file] = fs.readdirSync(path.join(source, "packed")).filter((f) => f.endsWith(".tgz"));
  run("tar", ["-xzf", path.join("packed", file)], source);
  const packed = path.join(source, "package");
  // Whole or not at all: a name that is there means that it is done.
  const next = `${done}.part`;
  fs.rmSync(next, { recursive: true, force: true });
  fs.cpSync(packed, path.join(next, "pure"), { recursive: true, filter: ships });
  fs.renameSync(next, done);
  fs.rmSync(source, { recursive: true, force: true });
  return done;
}

/** What goes into the archive: the built app, and the one package that can't be built into it. */
function layOut() {
  const app = fresh(path.join(out, "app"));
  const { name, productName, version, description, license, type, main, dependencies } = readJson(at("package.json"));
  const manifest = { name, productName, version, description, license, type, main, author: "Pure Studio" };
  const pty = { "node-pty": dependencies["node-pty"] };
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ ...manifest, dependencies: pty }, null, 2));
  fs.cpSync(at("dist"), path.join(app, "dist"), { recursive: true, filter: ships });
  const from = at("node_modules", "node-pty");
  const to = path.join(app, "node_modules", "node-pty");
  for (const part of ["package.json", "LICENSE", "lib"])
    fs.cpSync(path.join(from, part), path.join(to, part), { recursive: true, filter: ships });
  // Linux has none that is built: npm rebuild node-pty makes it.
  if (process.platform === "linux")
    fs.cpSync(path.join(from, "build", "Release", "pty.node"), path.join(to, "build", "Release", "pty.node"));
  else
    for (const cpu of cpus) {
      const native = path.join("prebuilds", `${process.platform}-${cpu}`);
      fs.cpSync(path.join(from, native), path.join(to, native), { recursive: true, filter: ships });
      if (process.platform === "darwin") fs.chmodSync(path.join(to, native, "spawn-helper"), 0o755);
    }
  return app;
}

/** The licences of all that is built in, which have to go with it. */
function licences() {
  const { packages } = readJson(at("package-lock.json"));
  const fonts = (name) => name.startsWith("node_modules/@fontsource");
  const texts = [["Pure Studio", fs.readFileSync(at("LICENSE"), "utf8")]];
  for (const file of fs.readdirSync(at("assets", "licences")))
    texts.push([path.parse(file).name, fs.readFileSync(at("assets", "licences", file), "utf8")]);
  for (const [name, { dev, version, license }] of Object.entries(packages)) {
    if (!name || (dev && !fonts(name)) || !fs.existsSync(at(name))) continue;
    const file = fs.readdirSync(at(name)).find((f) => /^(licen[cs]e|copying)/i.test(f));
    texts.push([
      `${name.replace(/^.*node_modules\//, "")} ${version}`,
      file ? fs.readFileSync(at(name, file), "utf8") : `Licence: ${license}`,
    ]);
  }
  const file = path.join(out, "licences.txt");
  fs.writeFileSync(file, texts.map(([name, text]) => `${name}\n${"-".repeat(name.length)}\n\n${text.trim()}\n`).join("\n\n"));
  return file;
}

fs.mkdirSync(out, { recursive: true });
run(process.execPath, ["scripts/build.mjs"]);
if (!fs.existsSync(at("packaging", "node_modules"))) npm(["ci", "--ignore-scripts", "--no-audit", "--no-fund"], at("packaging"));
const parts = { app: layOut(), pure: pure(), licences: licences(), out: path.join(out, "packages") };
fresh(parts.out);
// Only now, as it may just have been installed.
const { Arch, build, Platform } = await import("../packaging/node_modules/electron-builder/out/index.js");
const { configOf } = await import("../packaging/config.mjs");
const electron = readJson(at("package.json")).devDependencies.electron;
const files = await build({
  projectDir: root,
  targets: Platform.current().createTarget(flags.includes("--dir") ? "dir" : null, ...cpus.map((cpu) => Arch[cpu])),
  config: configOf({ ...parts, electron }),
});
for (const file of files) console.log(`${path.relative(root, file)}  ${(fs.statSync(file).size / 1024 / 1024).toFixed(1)} MB`);
