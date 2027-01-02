// Speaking instead of typing: a recording takes the place of the bar under the message box, and its words go into the box.
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { hintOf } from "../keys.ts";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import { transcribe } from "../state/settings.ts";
import { change, state as now, reason, type State, set } from "../state/state.ts";
import type { Word } from "../words.ts";
import { write } from "./offers.tsx";
import { type Recorder, record } from "./recorder.ts";

/** Nobody dictates for longer; it was forgotten. */
const LONGEST = 10 * 60_000;

/** Why there is nothing to hear, by the name of the browser's error. */
const DEAF: Record<string, Word> = {
  NotAllowedError: "系统没有允许使用麦克风",
  NotFoundError: "没有找到麦克风",
  NotReadableError: "麦克风正被其他程序占用",
};

/** `words` after `text`: apart, where the language writes spaces. */
const joined = (text: string, words: string): string => (/[\w.,!?;:]$/.test(text) && /^\w/.test(words) ? ` ${words}` : words);

/** A recording that goes on. */
interface Speech {
  recorder: Recorder;
  since: number;
  /** The task whose box it was begun in; null for the page of a new one. */
  place: string | null;
}

export interface Voice {
  /** What the bar is now; null for the usual one. */
  bar: ReactNode;
  /** The button that begins a recording; null when no model for it is set. */
  button: ReactNode;
}

export function useVoice(box: RefObject<HTMLTextAreaElement | null>, state: State): Voice {
  const { t, lang } = useWords();
  const speech = useRef<Speech | null>(null);
  /** What goes on, and for which box. */
  const [phase, setPhase] = useState<{ is: "on" | "writing"; place: string | null } | null>(null);
  const place = state.open;
  const model = state.boot?.settings.voice;

  /** Ends the recording; what was said goes to the box it was begun for, also when another one is there by now. */
  const finish = useCallback(async () => {
    if (!speech.current) return;
    const { recorder, place } = speech.current;
    speech.current = null;
    setPhase({ is: "writing", place });
    try {
      const words = await transcribe(await recorder.stop());
      const field = box.current;
      if (!words) set({ trouble: t("没有听到说话") });
      else if (field && now.open === place)
        write(field, field.selectionStart, field.selectionEnd, joined(field.value.slice(0, field.selectionStart), words));
      else if (place) change(place, (task) => ({ ...task, draft: task.draft + joined(task.draft, words) }));
      else set({ draft: now.draft + joined(now.draft, words) });
    } catch (e) {
      set({ trouble: /^unknown type/.test(reason(e)) ? t("这个版本的 pure 还不支持语音输入") : reason(e) });
    }
    setPhase(null);
  }, [box, t]);

  const drop = useCallback(() => {
    void speech.current?.recorder.stop();
    speech.current = null;
    setPhase(null);
    box.current?.focus();
  }, [box]);

  const begin = async () => {
    set({ trouble: "" });
    try {
      const recorder = await record();
      // Another task came to the front while the system asked.
      if (now.open !== place || speech.current) return void recorder.stop();
      speech.current = { recorder, since: Date.now(), place };
      setPhase({ is: "on", place });
    } catch (e) {
      const why = e instanceof DOMException && DEAF[e.name];
      set({ trouble: why ? t(why) : reason(e) });
    }
  };

  // Whoever leaves the box is done speaking: no microphone stays on out of sight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => () => void finish(), [place, finish]);
  const here = phase?.place === place ? phase.is : null;

  return {
    button: model && !phase && (
      <IconButton id="voice" name="mic" label={hintOf(t("语音输入"), "语音输入", lang)} onClick={() => void begin()} />
    ),
    bar:
      here === "on" && speech.current ? (
        <Recorded speech={speech.current} drop={drop} finish={() => void finish()} />
      ) : here === "writing" ? (
        <div className="bar voice">
          <span className="fill" />
          <Spinner label={t("正在转成文字")} />
          <span className="hint">{t("正在转成文字")}</span>
        </div>
      ) : null,
  };
}

function Recorded({ speech, drop, finish }: { speech: Speech; drop: () => void; finish: () => void }): ReactNode {
  const { t, lang } = useWords();
  const wave = useRef<HTMLCanvasElement>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const ticks = setInterval(() => {
      const ms = Date.now() - speech.since;
      setSeconds(Math.floor(ms / 1000));
      if (ms > LONGEST) finish();
    }, 250);
    return () => clearInterval(ticks);
  }, [speech, finish]);
  useEffect(() => drawLevels(wave.current!, () => speech.recorder.level()), [speech]);
  // From the moment it is seen: a key before that would stop the task.
  useLayoutEffect(() => {
    const leave = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // it does not stop the task too
      e.preventDefault();
      drop();
    };
    addEventListener("keydown", leave, { capture: true });
    return () => removeEventListener("keydown", leave, { capture: true });
  }, [drop]);
  return (
    <div className="bar voice">
      <IconButton name="x" label={t("取消")} onClick={drop} />
      <canvas ref={wave} role="img" aria-label={t("正在录音")} />
      <time>{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</time>
      <button type="button" id="voice" className="send" aria-label={t("完成")} title={hintOf(t("完成"), "语音输入", lang)} onClick={finish}>
        <Icon name="ok" />
      </button>
    </div>
  );
}

/** One bar and the gap after it, in CSS pixels, and how often a new one comes in from the right, in ms. */
const BAR = 2;
const STEP = 4;
const EVERY = 60;

/** Draws how loud it was, the latest at the right. Returns what ends it. */
function drawLevels(canvas: HTMLCanvasElement, level: () => number): () => void {
  const pen = canvas.getContext("2d")!;
  const heard: number[] = [];
  const draw = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = devicePixelRatio;
    canvas.width = w * scale;
    canvas.height = h * scale;
    pen.scale(scale, scale);
    pen.fillStyle = getComputedStyle(canvas).color;
    heard.push(level());
    const room = Math.floor(w / STEP);
    heard.splice(0, heard.length - room);
    // A dot where nothing is known yet, so that the line has its whole length from the start.
    for (let i = 0; i < room; i++) {
      const at = heard[heard.length - 1 - i];
      const tall = Math.max(BAR, (at ?? 0) * h);
      pen.globalAlpha = at === undefined ? 0.25 : 1;
      pen.fillRect(w - i * STEP - BAR, (h - tall) / 2, BAR, tall);
    }
  };
  draw();
  const beat = setInterval(draw, EVERY);
  return () => clearInterval(beat);
}
