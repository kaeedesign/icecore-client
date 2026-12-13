// The hidden clip window: only the computer's sound. The picture is recorded by ffmpeg in the main process
// (clip-capture.ts) with Desktop Duplication, on the graphics card. Chromium hears what Windows plays; this window
// turns it into 16-bit stereo and hands it over about ten times a second.
type RecorderApi = {
  onStart(listener: (options: { sound: boolean }) => void): void;
  soundReady(sampleRate: number): void;
  sound(bytes: Uint8Array): void;
  error(message: string): void;
};
const api = (window as unknown as { icecoreRecorder: RecorderApi }).icecoreRecorder;

type Processor = { readable: ReadableStream<AudioData> };
declare const MediaStreamTrackProcessor: { new (init: { track: MediaStreamTrack }): Processor };

let running = false;

api.onStart(async ({ sound }) => {
  if (!sound || running) return;
  running = true;
  try {
    // Windows gives the computer's sound only together with a screen picture; the picture is stopped at once.
    const desktop = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'desktop' } },
      video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 2, maxHeight: 2, maxFrameRate: 1 } },
    } as unknown as MediaStreamConstraints);
    desktop.getVideoTracks().forEach((track) => track.stop());
    const track = desktop.getAudioTracks()[0];
    if (!track) throw new Error('No sound track.');
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    let pending: Int16Array[] = [];
    let pendingSamples = 0;
    let rate = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const data = value;
      if (!rate) { rate = data.sampleRate; api.soundReady(rate); }
      const frames = data.numberOfFrames;
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      data.copyTo(left, { planeIndex: 0, format: 'f32-planar' });
      if (data.numberOfChannels > 1) data.copyTo(right, { planeIndex: 1, format: 'f32-planar' }); else right.set(left);
      data.close();
      const out = new Int16Array(frames * 2);
      for (let i = 0; i < frames; i++) {
        out[i * 2] = Math.max(-32768, Math.min(32767, Math.round(left[i] * 32767)));
        out[i * 2 + 1] = Math.max(-32768, Math.min(32767, Math.round(right[i] * 32767)));
      }
      pending.push(out);
      pendingSamples += frames;
      // About a tenth of a second at a time: fewer messages, still close to the picture.
      if (pendingSamples >= rate / 10) {
        const joined = new Int16Array(pendingSamples * 2);
        let at = 0;
        for (const part of pending) { joined.set(part, at); at += part.length; }
        api.sound(new Uint8Array(joined.buffer));
        pending = [];
        pendingSamples = 0;
      }
    }
  } catch (error) {
    api.error(error instanceof Error ? error.message : String(error));
  }
  running = false;
});
