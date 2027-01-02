// Draws the water in the word of the new-task page as it moves, on the graphics card. At rest the picture is the one that
// start/word.tsx shows without this.
import { PLACES, Slosh } from "./slosh.ts";
import { SHAPE, VIEW } from "./word-shape.ts";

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
uniform float ratio;   // pixels of the screen for one px
uniform float tall;    // the canvas, in px
uniform float left;    // where it begins in the page, in px
uniform float page;    // how wide the page is: the water is as wide
uniform vec4 place;    // of the word in the canvas: left, top, width, height
uniform float time, wind;
uniform float high[${PLACES}];
uniform vec3 bg, above, glint, below, deep;
uniform sampler2D word;
out vec4 colour;

float cell(int i) { return high[clamp(i, 0, ${PLACES - 1})]; }
// The surface: a round curve through the places.
float waves(float x) {
  float at = x * ${PLACES - 1}.0;
  int i = int(floor(at));
  float f = at - floor(at);
  float a = cell(i - 1), b = cell(i), c = cell(i + 1), d = cell(i + 2);
  return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a)));
}
// Slow waves of about a px that are always there.
float swell(float x) {
  return 0.9 * sin(x / 170.0 - time * 0.9) + 0.6 * sin(x / 97.0 + time * 1.25 + 1.0) + 0.35 * sin(x / 53.0 - time * 1.7 + 4.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x / ratio, tall - gl_FragCoord.y / ratio);
  float x = left + p.x;
  float depth = p.y - place.y - 0.5 * place.w + waves(x / page) + wind * swell(x);
  float slope = (waves((x + 16.0) / page) - waves((x - 16.0) / page)) / 32.0;
  // The light in the water wanders, but not right under the surface.
  float light = 3.6 * sin(x / 210.0 + time * 0.55 + depth / 160.0) + 2.0 * sin(x / 118.0 - time * 0.8 + depth / 90.0);
  vec3 water = mix(below, deep, clamp((depth + wind * light * smoothstep(4.0, 30.0, depth)) / (place.w * 0.487), 0.0, 1.0));
  // Light from the left: a wave is brighter on that side, near the surface.
  water *= 1.0 + 0.3 * clamp(slope, -0.6, 0.6) * exp(-max(depth, 0.0) / 30.0);
  water = mix(glint, water, clamp((depth - 1.5) * ratio + 0.5, 0.0, 1.0));
  vec3 letters = mix(above, water, clamp(depth * ratio + 0.5, 0.0, 1.0));
  // A little noise, so that the slow change of colour shows no steps.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  float shape = texture(word, vec2(gl_FragCoord.x, tall * ratio - gl_FragCoord.y) / vec2(textureSize(word, 0))).a;
  colour = vec4(mix(bg, letters + grain / 255.0, shape), 1.0);
}`;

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
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const [time, wind, high] = [at("time"), at("wind"), at("high")];
  return {
    gl,
    set: (name: string, ...v: number[]) => gl[`uniform${v.length as 1 | 2 | 3 | 4}fv`](at(name), v),
    /** Give the program the word, as white on nothing. */
    show: (word: HTMLCanvasElement) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, word),
    draw: (t: number, w: number, cells: Float32Array) => {
      gl.uniform1f(time, t);
      gl.uniform1f(wind, w);
      gl.uniform1fv(high, cells);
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
  let frame = 0;
  let over = false;
  let wide = 0;
  /** At which pixels the word was drawn. It is drawn anew only for others. */
  let drawn = "";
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
  /** What depends on the size of the page, and where the word is in it. */
  const measure = () => {
    const box = canvas.parentElement!.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const at = word.getBoundingClientRect();
    const ratio = devicePixelRatio;
    // It begins at a whole pixel of the screen, or it would be blurred; so the word needs one more.
    const [left, top] = [Math.floor(at.left * ratio) / ratio, Math.floor(at.top * ratio) / ratio];
    const [width, height] = [Math.ceil(at.width * ratio) + 1, Math.ceil(at.height * ratio) + 1];
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    Object.assign(canvas.style, {
      left: `${left - box.left}px`,
      top: `${top - box.top}px`,
      width: `${width / ratio}px`,
      height: `${height / ratio}px`,
    });
    paint.gl.viewport(0, 0, width, height);
    paint.set("ratio", ratio);
    paint.set("tall", height / ratio);
    paint.set("left", left - box.left);
    paint.set("page", box.width);
    paint.set("place", at.left - left, at.top - top, at.width, at.height);
    water.resize(box.width, wide > 0 && Math.abs(box.width - wide) > JUMP);
    wide = box.width;
    const pixels = [ratio, width, height, at.left - left, at.top - top].join();
    if (pixels !== drawn) {
      drawn = pixels;
      const letters = paper(width, height);
      letters.translate((at.left - left) * ratio, (at.top - top) * ratio);
      letters.scale((at.width * ratio) / VIEW.width, (at.height * ratio) / VIEW.height);
      letters.translate(-VIEW.x, -VIEW.y);
      letters.fill(shape, "evenodd");
      paint.show(letters.canvas);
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
    if (frame || pause || over) return;
    last = performance.now();
    place = middle();
    outer = window.outerWidth;
    next();
  };

  const dress = () => {
    const css = getComputedStyle(canvas);
    const probe = paper(1, 1);
    for (const name of ["bg", "above", "glint", "below", "deep"]) {
      probe.fillStyle = css.getPropertyValue(`--${name}`).trim();
      probe.fillRect(0, 0, 1, 1);
      paint.set(name, ...[...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255));
    }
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
  dress();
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
