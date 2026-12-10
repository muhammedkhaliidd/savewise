import { Injectable, signal } from '@angular/core';

export interface RecordedAudio {
  /** Base64 without the `data:` prefix. */
  base64: string;
  /** MIME type in the form Gemini accepts (`audio/webm`, `audio/ogg`, `audio/m4a`). */
  mimeType: string;
}

export type RecorderError = 'denied' | 'unsupported' | 'failed';

/** Longest recording; an expense sentence is a few seconds, this keeps requests small. */
export const MAX_RECORDING_SECONDS = 60;

/** Recorder formats in order of preference, with the MIME type Gemini expects for each. */
const FORMATS: { recorder: string; gemini: string }[] = [
  { recorder: 'audio/webm;codecs=opus', gemini: 'audio/webm' },
  { recorder: 'audio/webm', gemini: 'audio/webm' },
  { recorder: 'audio/ogg;codecs=opus', gemini: 'audio/ogg' },
  // Safari records MP4/AAC; Gemini lists it as audio/m4a.
  { recorder: 'audio/mp4', gemini: 'audio/m4a' },
];

/** Records one short clip from the microphone (web and the Android WebView). */
@Injectable({ providedIn: 'root' })
export class AudioRecorderService {
  readonly recording = signal(false);
  readonly seconds = signal(0);

  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private geminiType = 'audio/webm';
  private onAutoStop: (() => void) | null = null;

  static isSupported(): boolean {
    return (
      typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
    );
  }

  /**
   * Starts recording. `onAutoStop` runs when the time limit stops the recording by itself, so the
   * caller can collect the clip with `stop()`.
   */
  async start(onAutoStop?: () => void): Promise<void> {
    if (!AudioRecorderService.isSupported()) throw 'unsupported' satisfies RecorderError;
    this.cancel();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = (e as DOMException)?.name;
      throw (name === 'NotAllowedError' || name === 'SecurityError'
        ? 'denied'
        : 'failed') satisfies RecorderError;
    }

    const format = FORMATS.find((f) => MediaRecorder.isTypeSupported(f.recorder));
    this.geminiType = format?.gemini ?? 'audio/webm';
    this.recorder = format
      ? new MediaRecorder(this.stream, { mimeType: format.recorder })
      : new MediaRecorder(this.stream);
    this.chunks = [];
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start();

    this.onAutoStop = onAutoStop ?? null;
    this.seconds.set(0);
    this.recording.set(true);
    this.timer = setInterval(() => {
      this.seconds.update((s) => s + 1);
      if (this.seconds() >= MAX_RECORDING_SECONDS) this.onAutoStop?.();
    }, 1000);
  }

  /** Stops recording and returns the clip. */
  stop(): Promise<RecordedAudio> {
    const recorder = this.recorder;
    if (!recorder || recorder.state === 'inactive') {
      this.cleanup();
      return Promise.reject('failed' satisfies RecorderError);
    }
    return new Promise((resolve, reject) => {
      recorder.onstop = async () => {
        const blob = new Blob(this.chunks, { type: recorder.mimeType });
        const mimeType = this.geminiType;
        this.cleanup();
        if (!blob.size) {
          reject('failed' satisfies RecorderError);
          return;
        }
        resolve({ base64: await blobToBase64(blob), mimeType });
      };
      recorder.stop();
    });
  }

  /** Stops without keeping anything; safe to call any time. */
  cancel(): void {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    // Releasing the tracks turns the system microphone indicator off.
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.onAutoStop = null;
    this.recording.set(false);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
