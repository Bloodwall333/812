/**
 * Voice notes: MediaRecorder + an analyser for the live level meter and the stored waveform.
 * Duration is measured here because WebM from MediaRecorder carries no duration header.
 */
export interface Recording { blob: Blob; dur: number; wave: string }

export interface Recorder {
  stop(): Promise<Recording | null>;
  cancel(): void;
  /** 0..1, current input level */
  level(): number;
  elapsed(): number;
}

const pickMime = () => {
  const M = typeof MediaRecorder !== 'undefined' ? MediaRecorder : null;
  if (!M) return '';
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => M.isTypeSupported(t)) ?? '';
};

export const canRecord = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

export async function startRecording(maxMs = 15 * 60_000, onLimit?: () => void): Promise<Recorder> {
  if (!canRecord()) throw new Error('gravação de áudio indisponível neste aparelho');
  let stream: MediaStream;
  try {
    // voice notes are not calls: echo cancellation only adds artifacts. 48 kHz mono, gentle noise suppression.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: 48000, sampleSize: 16, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    const n = (e as DOMException)?.name;
    throw new Error(n === 'NotAllowedError' || n === 'SecurityError' ? 'permita o microfone para gravar áudio' : 'microfone indisponível');
  }
  const mime = pickMime();
  // Opus at 128 kbps: transparent for voice, ~1 MB per minute
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  // level meter
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let ctx: AudioContext | null = null, an: AnalyserNode | null = null;
  const buf = new Uint8Array(1024);
  try {
    ctx = new AC();
    an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    // the tap that started recording was before the mic prompt: make sure the graph runs
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch { /* meter is optional */ }
  const levels: number[] = [];
  let lvl = 0;
  const sampler = setInterval(() => {
    if (!an) return;
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    lvl = Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
    levels.push(lvl);
  }, 80);

  const t0 = performance.now();
  let ended = false;
  const limit = setTimeout(() => onLimit?.(), maxMs);
  const release = () => {
    ended = true;
    clearInterval(sampler);
    clearTimeout(limit);
    stream.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
  };
  rec.start(500);

  return {
    level: () => lvl,
    elapsed: () => (ended ? 0 : performance.now() - t0),
    cancel() {
      if (ended) return;
      try { rec.stop(); } catch { /* already stopped */ }
      release();
    },
    stop() {
      if (ended) return Promise.resolve(null);
      const dur = Math.round(performance.now() - t0);
      return new Promise((resolve) => {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
          resolve(blob.size && dur > 400 ? { blob, dur, wave: toWave(levels) } : null);
        };
        try { rec.stop(); } catch { resolve(null); }
        release();
      });
    },
  };
}

/** 40 bars, one digit each */
export function toWave(levels: number[], bars = 40) {
  if (!levels.length) return '3'.repeat(bars);
  const peak = Math.max(0.05, ...levels);
  let out = '';
  for (let i = 0; i < bars; i++) {
    const a = Math.floor((i * levels.length) / bars), b = Math.max(a + 1, Math.floor(((i + 1) * levels.length) / bars));
    let m = 0;
    for (let j = a; j < b && j < levels.length; j++) m = Math.max(m, levels[j]);
    out += Math.min(9, Math.round((m / peak) * 9));
  }
  return out;
}
