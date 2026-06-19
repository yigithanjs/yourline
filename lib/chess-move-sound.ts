export type ChessMoveSoundType = "move" | "capture" | "check" | "explosion";

type SoundProfile = {
  noiseBandHz: number;
  noiseGain: number;
  noiseSeconds: number;
  overtoneGain: number;
  overtoneStartHz: number;
  overtoneEndHz: number;
  toneGain: number;
  toneSeconds: number;
  toneStartHz: number;
  toneEndHz: number;
};

const SOUND_PROFILES: Record<ChessMoveSoundType, SoundProfile> = {
  move: {
    noiseBandHz: 1850,
    noiseGain: 0.01,
    noiseSeconds: 0.022,
    overtoneGain: 0.009,
    overtoneStartHz: 1120,
    overtoneEndHz: 760,
    toneGain: 0.038,
    toneSeconds: 0.07,
    toneStartHz: 760,
    toneEndHz: 460,
  },
  capture: {
    noiseBandHz: 1450,
    noiseGain: 0.018,
    noiseSeconds: 0.03,
    overtoneGain: 0.012,
    overtoneStartHz: 860,
    overtoneEndHz: 500,
    toneGain: 0.05,
    toneSeconds: 0.09,
    toneStartHz: 560,
    toneEndHz: 280,
  },
  check: {
    noiseBandHz: 2300,
    noiseGain: 0.009,
    noiseSeconds: 0.024,
    overtoneGain: 0.016,
    overtoneStartHz: 1450,
    overtoneEndHz: 980,
    toneGain: 0.044,
    toneSeconds: 0.11,
    toneStartHz: 900,
    toneEndHz: 620,
  },
  explosion: {
    noiseBandHz: 300,
    noiseGain: 0.14,
    noiseSeconds: 0.05,
    overtoneGain: 0.04,
    overtoneStartHz: 260,
    overtoneEndHz: 80,
    toneGain: 0.12,
    toneSeconds: 0.28,
    toneStartHz: 190,
    toneEndHz: 45,
  },
};

const NOISE_BUFFER_SECONDS = 0.05;
const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(context);
  if (cached) return cached;

  const frameCount = Math.max(1, Math.floor(context.sampleRate * NOISE_BUFFER_SECONDS));
  const buffer = context.createBuffer(1, frameCount, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frameCount; index += 1) {
    const decay = 1 - index / frameCount;
    data[index] = (Math.random() * 2 - 1) * decay;
  }

  noiseBufferCache.set(context, buffer);
  return buffer;
}

function scheduleTone(
  context: AudioContext,
  now: number,
  startHz: number,
  endHz: number,
  peakGain: number,
  durationSeconds: number,
  oscillatorType: OscillatorType,
) {
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  oscillator.type = oscillatorType;
  oscillator.frequency.setValueAtTime(startHz, now);
  oscillator.frequency.exponentialRampToValueAtTime(endHz, now + durationSeconds);

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, now + 0.004);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);

  oscillator.connect(gainNode);
  gainNode.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + durationSeconds);
}

function scheduleNoise(
  context: AudioContext,
  now: number,
  bandHz: number,
  peakGain: number,
  durationSeconds: number,
) {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gainNode = context.createGain();

  source.buffer = getNoiseBuffer(context);
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(bandHz, now);
  filter.Q.setValueAtTime(0.9, now);

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, now + 0.002);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(context.destination);

  source.start(now);
  source.stop(now + durationSeconds);
}

export function playChessMoveSound(context: AudioContext, type: ChessMoveSoundType) {
  const now = context.currentTime;
  const profile = SOUND_PROFILES[type];

  scheduleTone(
    context,
    now,
    profile.toneStartHz,
    profile.toneEndHz,
    profile.toneGain,
    profile.toneSeconds,
    "triangle",
  );
  scheduleTone(
    context,
    now,
    profile.overtoneStartHz,
    profile.overtoneEndHz,
    profile.overtoneGain,
    Math.max(0.04, profile.toneSeconds - 0.01),
    "sine",
  );
  scheduleNoise(context, now, profile.noiseBandHz, profile.noiseGain, profile.noiseSeconds);
}
