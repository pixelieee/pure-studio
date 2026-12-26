// Builds the app into dist/: the main process, the preload bridge (sandboxed, so CommonJS) and the window.
import fs from "node:fs";
import { build } from "esbuild";
import { waterOf } from "./water.mjs";

fs.rmSync("dist", { recursive: true, force: true });
const water = waterOf();
const common = { bundle: true, sourcemap: true, logLevel: "warning", target: "es2023" };
await Promise.all([
  build({
    ...common,
    entryPoints: ["src/main/main.ts"],
    outfile: "dist/main.js",
    platform: "node",
    format: "esm",
    external: ["electron", "node-pty"],
  }),
  build({
    ...common,
    entryPoints: ["src/main/preload.ts"],
    outfile: "dist/preload.cjs",
    platform: "node",
    format: "cjs",
    external: ["electron"],
  }),
  build({
    ...common,
    entryPoints: ["src/ui/app.tsx"],
    outdir: "dist",
    platform: "browser",
    format: "esm",
    // Parts loaded only when they are needed, such as the one that draws diagrams.
    splitting: true,
    chunkNames: "parts/[name]-[hash]",
    jsx: "automatic",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"', LOGO_WATER: JSON.stringify(water) },
  }),
  // Its pictures and typefaces are copied beside it, below.
  build({
    ...common,
    target: undefined,
    sourcemap: false,
    entryPoints: ["src/ui/app.css"],
    outdir: "dist",
    external: ["*.svg", "*.woff2"],
  }),
]);
fs.copyFileSync("src/ui/index.html", "dist/index.html");
fs.copyFileSync("node_modules/@xterm/xterm/css/xterm.css", "dist/xterm.css");
for (const file of ["icon.svg", "icon.png"]) fs.copyFileSync(`assets/${file}`, `dist/${file}`);
for (const [name, svg] of Object.entries(water)) fs.writeFileSync(`dist/${name}.svg`, svg);
for (const face of ["geist", "geist-mono"])
  fs.copyFileSync(`node_modules/@fontsource-variable/${face}/files/${face}-latin-wght-normal.woff2`, `dist/${face}.woff2`);
