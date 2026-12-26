// The water of the new-task page, taken from the logo: its body, and the glass line of its surface. By day the colours
// are the logo's; at night they are turned dark, and only the light on the glass stays bright.
import fs from "node:fs";

/** Left edge, width, and the heights where the surface and the body stand in assets/icon.svg. */
const [X, W] = [89, 842];
const PARTS = { surface: [488, 52, "c"], water: [540, 391, "b"] };

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a, b, part) => a.map((v, i) => v + (b[i] - v) * part);
const NIGHT = rgb("#131519");
const DEEP = rgb("#2f7cc6");

/** The bluer by day, the brighter at night; where the water by day is white, there is none to see. */
const dark = (c) => mix(NIGHT, DEEP, Math.min(1, Math.max(0, 243 - c[0]) / 130));

/** The stops of one gradient at night. In the surface, what comes after its first dark line is light on glass. */
function night(gradient, part) {
  let glass = false;
  return gradient.replace(/offset="([\d.]+)" stop-color="(#[0-9a-f]{6})"/g, (_, at, colour) => {
    const c = rgb(colour);
    if (part === "water") return `offset="${at}" stop-color="${hex(dark(c))}"`;
    glass ||= c[0] < 225;
    const lit = glass && Number(at) < 0.8 && c[0] > 160;
    return `offset="${at}" stop-color="${hex(lit ? mix(dark(c), [214, 234, 255], ((c[0] - 160) / 95) * 0.85) : dark(c))}"`;
  });
}

/** Write surface.svg and water.svg, and the two for the night, into `dir`. */
export function writeWater(dir) {
  const logo = fs.readFileSync("assets/icon.svg", "utf8");
  for (const [part, [top, height, name]] of Object.entries(PARTS)) {
    const of = (pattern) => [...logo.matchAll(pattern)].map((m) => m[0]);
    const colours = of(new RegExp(`<linearGradient id="${name}\\d+"[^>]*>.*?</linearGradient>`, "g"));
    const fades = of(new RegExp(`<linearGradient id="${name}\\d+f".*?</mask>`, "g"));
    const layers = of(new RegExp(`<path fill="url\\(#${name}\\d+\\)"[^>]*/>`, "g"));
    if (!colours.length || layers.length !== colours.length) throw new Error(`no ${part} in the logo`);
    const picture = (g) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="${X} ${top} ${W} ${height}" preserveAspectRatio="none"><defs>${[...g, ...fades].join("")}</defs>${layers.join("")}</svg>`;
    fs.writeFileSync(`${dir}/${part}.svg`, picture(colours));
    fs.writeFileSync(`${dir}/${part}-night.svg`, picture(colours.map((g) => night(g, part))));
  }
}
