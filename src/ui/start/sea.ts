// Draws the water of the new-task page as it moves, on the graphics card. At rest the picture is the one that css/fresh.css
// shows without this. By day the word holds the water; at night the page does, and the word changes its colour in it.
import { PLACES, Slosh } from "./slosh.ts";
import { SHAPE, VIEW } from "./word.tsx";

/** The two pieces of the logo as they are at night, as SVG (scripts/build.mjs puts them here). */
declare const LOGO_WATER: Record<"water" | "surface", string>;

/** The glass line: its height in px of the page and its ends, as in css/fresh.css, and the same in its picture. */
const LINE = { height: 26, end: 45 };
const PICTURE = { width: 842, end: 90 };
/** By how many pixels the canvas grows. */
const STEP = 256;
/** With only the swell to show, a frame every so many ms is enough. */
const SLOW_MS = 45;
/** How long the window's speed is averaged; its place arrives in jumps. */
const SMOOTH_S = 0.045;
/** A window that is this many px wider in one frame was put there by the system, not dragged. */
const JUMP = 160;
/** The water feels that as a push of so many px per second. Further than FAR it only came back from the taskbar. */
const [SHOVE, FAR] = [1100, 9000];

const CORNERS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

const PIXEL = `#version 300 es
precision highp float;
uniform vec2 size;     // of the page, in px
uniform float ratio;   // pixels of the screen for one px
uniform float level;   // where the surface is at rest, from the top
uniform vec4 place;    // of the word: left, top, width, height
uniform float time, wind;
uniform float full;    // 1 where the page holds the water, 0 where only the word does
uniform vec2 high[${PLACES}];
uniform vec3 air, above, glint, below, deep;
uniform sampler2D body, line, word;
out vec4 colour;

vec2 cell(int i) { return high[clamp(i, 0, ${PLACES - 1})]; }
// The near and the far edge of the surface: a round curve through the places.
vec2 waves(float x) {
  float at = x * ${PLACES - 1}.0;
  int i = int(floor(at));
  float f = at - floor(at);
  vec2 a = cell(i - 1), b = cell(i), c = cell(i + 1), d = cell(i + 2);
  return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a)));
}
// Slow waves of about a px that are always there.
float swell(float x) {
  return 0.9 * sin(x / 170.0 - time * 0.9) + 0.6 * sin(x / 97.0 + time * 1.25 + 1.0) + 0.35 * sin(x / 53.0 - time * 1.7 + 4.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  vec2 edges = waves(p.x / size.x);
  float surface = level - edges.x - wind * swell(p.x);
  float slope = (waves((p.x + 16.0) / size.x).x - waves((p.x - 16.0) / size.x).x) / 32.0;
  float depth = p.y - surface;
  // The light in the water wanders, but not right under the glass line.
  float light = 9.0 * sin(p.x / 210.0 + time * 0.55 + depth / 160.0) + 5.0 * sin(p.x / 118.0 - time * 0.8 + depth / 90.0);
  // Deeper down the water moves less.
  float start = mix(surface, level, smoothstep(0.0, 220.0, depth)) + 13.75;
  float down = (p.y - start + wind * light * smoothstep(10.0, 120.0, depth)) / (size.y - start);
  vec3 water = texture(body, vec2(p.x / size.x, clamp(down, 0.002, 0.998))).rgb;
  // The ends of the glass line as they are, the rest drawn out.
  float end = ${LINE.end}.0, rest = ${PICTURE.end / PICTURE.width};
  float along = p.x < end ? p.x / end * rest
    : p.x > size.x - end ? 1.0 - (size.x - p.x) / end * rest
    : mix(rest, 1.0 - rest, (p.x - end) / (size.x - 2.0 * end));
  vec3 glass = texture(line, vec2(along, (depth + 12.25) / ${LINE.height}.0)).rgb;
  // Light from the left: a wave is brighter on that side, near the surface.
  water *= 1.0 + 0.16 * clamp(slope, -0.6, 0.6) * exp(-max(depth, 0.0) / 70.0);
  vec3 c = depth < -12.0 ? air : mix(glass, water, smoothstep(11.5, 13.5, depth));
  // Where the far edge stands higher than the near one, the surface is seen from below, through the glass.
  float behind = edges.y - edges.x;
  float seen = smoothstep(0.0, 6.0, behind) * smoothstep(-behind - 0.7, -behind + 0.7, depth) * (1.0 - smoothstep(-1.5, 0.0, depth));
  c = mix(c, mix(air, texture(body, vec2(p.x / size.x, 0.12)).rgb, 0.42), seen);
  c = mix(air, c, full);
  vec2 w = (p - place.xy) / place.zw;
  if (all(greaterThan(w, vec2(0.0))) && all(lessThan(w, vec2(1.0)))) {
    vec3 inside = mix(below, deep, clamp((depth + wind * light * 0.4 * smoothstep(4.0, 30.0, depth)) / (place.w * 0.487), 0.0, 1.0));
    inside *= 1.0 + 0.3 * clamp(slope, -0.6, 0.6) * exp(-max(depth, 0.0) / 30.0);
    inside = mix(glint, inside, clamp((depth - 1.5) * ratio + 0.5, 0.0, 1.0));
    c = mix(c, mix(above, inside, clamp(depth * ratio + 0.5, 0.0, 1.0)), texture(word, w).a);
  }
  // A little noise, so that the slow change of colour shows no steps.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  colour = vec4(c + grain / 255.0, 1.0);
}`;

/**
 * How many pixels the canvas has for so many that are needed. A new size costs more than a frame has time for, so it goes in
 * steps: what is too much lies outside the page, at the top and the right.
 */
const room = (has: number, needs: number): number => (has >= needs && has - needs < 2 * STEP ? has : Math.ceil(needs / STEP) * STEP);

const picture = async (svg: string): Promise<HTMLImageElement> => {
  const image = Object.assign(new Image(), { src: `data:image/svg+xml,${encodeURIComponent(svg)}` });
  await image.decode();
  return image;
};

const paper = (width: number, height: number): CanvasRenderingContext2D =>
  Object.assign(document.createElement("canvas"), { width: Math.ceil(width), height: Math.ceil(height) }).getContext("2d")!;

/** The program that draws, or null where there is no graphics card to do it. */
function painter(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    failIfMajorPerformanceCaveat: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, PIXEL],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's, not one of React's hooks
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const textures = ["body", "line", "word"].map((name, unit) => {
    gl.uniform1i(at(name), unit);
    return gl.createTexture();
  });
  const [time, wind, high] = [at("time"), at("wind"), at("high")];
  return {
    gl,
    set: (name: string, ...v: number[]) => gl[`uniform${v.length as 1 | 2 | 3 | 4}fv`](at(name), v),
    /** Give the program one of its pictures: 0 the water, 1 the glass line, 2 the word. */
    show: (unit: number, source: HTMLCanvasElement) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, textures[unit]!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    },
    draw: (t: number, w: number, cells: Float32Array) => {
      gl.uniform1f(time, t);
      gl.uniform1f(wind, w);
      gl.uniform2fv(high, cells);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

/** Let the water in `canvas` move with the window. `word` stands where the word is. Returns what ends it. */
export function startSea(canvas: HTMLCanvasElement, word: Element): () => void {
  const paint = painter(canvas);
  if (!paint) return () => {};
  const water = new Slosh();
  const shape = new Path2D(SHAPE);
  const night = matchMedia("(prefers-color-scheme: dark)");
  let glass: HTMLImageElement | null = null;
  let frame = 0;
  let over = false;
  let wide = 0;
  /** How many pixels wide the word was drawn. It and the glass line are drawn again only for a screen that shows more. */
  let sharp = 0;
  let pause = 0;
  let [last, time, wind] = [0, 0, 0];
  /** Its middle, so that a wall that is pulled moves the water too. */
  const middle = (): [number, number] => [window.screenX + window.outerWidth / 2, window.screenY + window.outerHeight / 2];
  /** The window's place, its speed, and the speed that the water knows of; to the right and down. */
  let place = middle();
  let outer = window.outerWidth;
  let [speed, felt] = [
    [0, 0],
    [0, 0],
  ];

  const draw = () => paint.draw(time, wind, water.surface());
  /** What depends on the size of the page. */
  const measure = () => {
    const box = canvas.parentElement!.getBoundingClientRect();
    if (!glass || !box.width || !box.height) return;
    const at = word.getBoundingClientRect();
    const ratio = devicePixelRatio;
    const [width, height] = [Math.round(box.width * ratio), Math.round(box.height * ratio)];
    const [roomX, roomY] = [room(canvas.width, width), room(canvas.height, height)];
    if (canvas.width !== roomX) canvas.width = roomX;
    if (canvas.height !== roomY) canvas.height = roomY;
    canvas.style.width = `${roomX / ratio}px`;
    canvas.style.height = `${roomY / ratio}px`;
    paint.gl.viewport(0, 0, width, height);
    paint.set("size", width / ratio, height / ratio);
    paint.set("ratio", ratio);
    paint.set("level", at.top + at.height / 2 - box.top);
    paint.set("place", at.left - box.left, at.top - box.top, at.width, at.height);
    water.resize(box.width, wide > 0 && Math.abs(box.width - wide) > JUMP);
    wide = box.width;
    if (at.width * ratio !== sharp) {
      sharp = at.width * ratio;
      const line = paper(((PICTURE.width * LINE.end) / PICTURE.end) * ratio, LINE.height * ratio);
      line.drawImage(glass, 0, 0, line.canvas.width, line.canvas.height);
      paint.show(1, line.canvas);
      const letters = paper(at.width * ratio, at.height * ratio);
      letters.scale(letters.canvas.width / VIEW.width, letters.canvas.height / VIEW.height);
      letters.translate(-VIEW.x, -VIEW.y);
      letters.fill(shape, "evenodd");
      paint.show(2, letters.canvas);
    }
    draw();
  };

  const tick = (now: number) => {
    frame = 0;
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    // The window's place says how fast it is dragged; a change of that speed is what the water feels.
    const before = place;
    place = middle();
    const moved = place.map((p, i) => p - before[i]!);
    if (seconds > 0) {
      const way = Math.hypot(...moved);
      const put = Math.abs(window.outerWidth - outer) > JUMP || way > FAR;
      outer = window.outerWidth;
      if (put && way < FAR) water.push((moved[0]! / way) * SHOVE, (moved[1]! / way) * SHOVE);
      speed = speed.map((s, i) => s + ((put ? 0 : moved[i]! / seconds) - s) * Math.min(1, seconds / SMOOTH_S));
      water.push(speed[0]! - felt[0]!, speed[1]! - felt[1]!);
      felt = speed;
      water.step(seconds);
    }
    const awake = document.hasFocus();
    wind += ((awake ? 1 : 0) - wind) * Math.min(1, seconds * 1.5);
    time += seconds;
    const calm = water.still && Math.hypot(...speed) < 5;
    draw();
    // Behind other windows the water comes to rest, and nothing is computed any more.
    if (!calm) next();
    else if (awake || wind > 0.02) pause = window.setTimeout(next, SLOW_MS);
  };
  const next = () => {
    pause = 0;
    frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame || pause || over || !glass) return;
    last = performance.now();
    place = middle();
    outer = window.outerWidth;
    next();
  };

  const dress = async () => {
    const [body, line] = await Promise.all([picture(LOGO_WATER.water), picture(LOGO_WATER.surface)]);
    if (over) return;
    glass = line;
    sharp = 0;
    const sheet = paper(body.width, body.height);
    sheet.drawImage(body, 0, 0);
    paint.show(0, sheet.canvas);
    const css = getComputedStyle(canvas);
    const probe = paper(1, 1);
    for (const name of ["air", "above", "glint", "below", "deep"]) {
      probe.fillStyle = css.getPropertyValue(`--${name}`).trim();
      probe.fillRect(0, 0, 1, 1);
      paint.set(name, ...[...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255));
    }
    paint.set("full", night.matches ? 1 : 0);
    measure();
    canvas.hidden = false;
    wake();
  };
  // Without the graphics card the still picture is there again.
  const gone = () => {
    over = true;
    clearTimeout(pause);
    cancelAnimationFrame(frame);
    canvas.hidden = true;
  };
  void dress();
  const sizes = new ResizeObserver(measure);
  sizes.observe(canvas.parentElement!);
  canvas.addEventListener("webglcontextlost", gone);
  night.addEventListener("change", dress);
  window.addEventListener("focus", wake);
  return () => {
    over = true;
    clearTimeout(pause);
    cancelAnimationFrame(frame);
    sizes.disconnect();
    canvas.removeEventListener("webglcontextlost", gone);
    night.removeEventListener("change", dress);
    window.removeEventListener("focus", wake);
    paint.gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
