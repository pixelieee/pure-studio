// Records what the user says, in memory only: it is gone when it has been written down or thrown away.

/** A recording as the agent takes it, in base64. */
export interface Recording {
  media_type: string;
  data: string;
}

export interface Recorder {
  /** How loud it is now, 0 to 1. */
  level(): number;
  /** End it, and let go of the microphone. */
  stop(): Promise<Recording>;
}

/** Plenty for speech, and an hour of it still fits in a request. */
const BITS = 32_000;
/** Speech is far below the loudest that a sample can be. */
const LOUD = 5;

function base64(blob: Blob): Promise<string> {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Rejects with a DOMException when there is no microphone, or the system does not lend it. */
export async function record(): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const sound = new AudioContext();
  const ear = new AnalyserNode(sound, { fftSize: 512 });
  sound.createMediaStreamSource(stream).connect(ear);
  const samples = new Float32Array(ear.fftSize);
  const recorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: BITS });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const over = new Promise<void>((resolve) => {
    recorder.onstop = () => {
      for (const track of stream.getTracks()) track.stop();
      void sound.close();
      resolve();
    };
  });
  recorder.start();
  return {
    level() {
      ear.getFloatTimeDomainData(samples);
      return Math.min(1, LOUD * Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length));
    },
    async stop() {
      // It ends by itself when the microphone is pulled out.
      if (recorder.state !== "inactive") recorder.stop();
      await over;
      return { media_type: "audio/webm", data: await base64(new Blob(parts)) };
    },
  };
}
