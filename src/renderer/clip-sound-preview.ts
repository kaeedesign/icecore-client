/**
 * Plays a clip's separate sound tracks next to its picture, with their own volumes, the way the export puts them
 * together: the mix at the main volume, and each changed track added to it or taken out of it, lined up with the mix
 * to the sample. While nothing is changed the video's own sound plays and nothing here is loaded.
 */
type Track = { name: string; url: string; lag: number; silent: boolean };

export function soundPreview(video: HTMLVideoElement, clipId: () => string, volumes: () => Record<string, number>, speed: () => number) {
  let context: AudioContext | undefined;
  let buffers: Array<{ name: string; buffer: AudioBuffer; lag: number }> | undefined;
  let loading: Promise<void> | undefined;
  let failed = false;
  let sources: AudioBufferSourceNode[] = [];
  let gains = new Map<string, GainNode>();
  let startedAt = 0;
  let startedFrom = 0;
  let startedSpeed = 1;
  let wanted = false;
  // Which tracks there are and which hold nothing; asked for at once, the sound itself only when it is needed.
  let list: Track[] | undefined;
  const listing = Promise.resolve().then(() => window.launcher.clipTrackFiles(clipId())).then((tracks) => { list = tracks; return tracks; }).catch(() => [] as Track[]);
  /** Whether the game track is empty, so the mix stands for the game and other sounds. */
  const gameFromMix = () => !list?.some((track) => track.name === 'game' && !track.silent);

  const changed = () => Object.entries(volumes()).some(([name, value]) => name !== 'mix' && Math.abs(value - 1) > 0.01);
  /** Each track's gain, as in the export: the separate tracks at their volumes; with an empty game track, the mix at the
   * game's volume and the other tracks moved from there. */
  function gainOf(name: string) {
    const all = volumes();
    const own = all[name] ?? 1;
    const track = list?.find((item) => item.name === name);
    if (!gameFromMix()) return name === 'mix' || track?.silent ? 0 : own;
    const rest = all.game ?? 1;
    if (name === 'mix') return rest;
    return track?.silent ? 0 : own - rest;
  }

  async function load() {
    const tracks = (await listing).filter((track) => (track.name === 'mix' ? gameFromMix() : !track.silent));
    if (!tracks.length) throw new Error('no tracks');
    context ??= new AudioContext({ sampleRate: 48000 });
    const ready = context;
    buffers = await Promise.all(tracks.map(async (track) => {
      const data = await (await fetch(track.url)).arrayBuffer();
      return { name: track.name, buffer: await ready.decodeAudioData(data), lag: track.lag };
    }));
  }

  function stop() {
    for (const source of sources) { try { source.stop(); } catch { /* already stopped */ } source.disconnect(); }
    sources = [];
  }

  function start() {
    stop();
    if (!context || !buffers || video.paused || video.ended) return;
    if (context.state === 'suspended') void context.resume();
    const rate = speed();
    const when = context.currentTime + 0.03;
    const from = video.currentTime;
    gains = new Map();
    for (const track of buffers) {
      const gain = context.createGain();
      gain.gain.value = gainOf(track.name);
      gain.connect(context.destination);
      gains.set(track.name, gain);
      if (Math.abs(gain.gain.value) < 0.001) continue;
      const source = context.createBufferSource();
      source.buffer = track.buffer;
      source.playbackRate.value = rate;
      source.connect(gain);
      // A track that runs ahead of the mix (lag below 0) plays from a little earlier in its own buffer.
      const offset = from + track.lag / track.buffer.sampleRate;
      if (offset >= 0) source.start(when, offset);
      else source.start(when - offset / rate, 0);
      sources.push(source);
    }
    startedAt = when;
    startedFrom = from;
    startedSpeed = rate;
  }

  /** Called whenever the volumes change: switches between the video's sound and the tracks. */
  function refresh() {
    wanted = changed() && !failed;
    if (!wanted) {
      stop();
      const main = volumes().mix ?? 1;
      video.volume = Math.min(1, main);
      video.muted = main === 0;
      return;
    }
    if (!buffers) {
      // Until the tracks are ready the video keeps its own sound.
      loading ??= load().then(() => { if (wanted) { video.muted = true; start(); } }).catch(() => { failed = true; loading = undefined; refresh(); });
      return;
    }
    video.muted = true;
    if (!sources.length) { start(); return; }
    for (const [name, gain] of gains) gain.gain.setTargetAtTime(gainOf(name), context!.currentTime, 0.02);
    // A track that was silent before needs its own player now.
    if (buffers.filter((track) => Math.abs(gainOf(track.name)) >= 0.001).length !== sources.length) start();
  }

  /** Called every frame while playing: starts over when the picture and the sound drift apart. */
  function check() {
    if (!wanted || !buffers || !context) return;
    if (video.paused || video.ended) { if (sources.length) stop(); return; }
    if (!sources.length || startedSpeed !== speed()) { start(); return; }
    const heard = startedFrom + Math.max(0, context.currentTime - startedAt) * startedSpeed;
    if (Math.abs(heard - video.currentTime) > 0.08) start();
  }

  const restart = () => { if (wanted && buffers) start(); };
  video.addEventListener('playing', restart);
  video.addEventListener('seeked', restart);
  video.addEventListener('ratechange', restart);
  video.addEventListener('pause', stop);
  video.addEventListener('waiting', stop);
  video.addEventListener('seeking', stop);

  return {
    refresh,
    /** The tracks of the clip, with the empty ones marked. */
    tracks: () => listing,
    check,
    /** Whether the tracks are being loaded or played. */
    get active() { return wanted && !failed; },
    get failed() { return failed; },
    close() {
      stop();
      buffers = undefined;
      void context?.close().catch(() => undefined);
      context = undefined;
    },
  };
}
