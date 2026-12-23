/** Minimum gap between peg ticks so a fast spin cannot spawn an oscillator per frame. */
const PEG_TICK_MIN_INTERVAL_MS = 35;
const WHOOSH_NOISE_DURATION_SECONDS = 0.18;

class KidsShowSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastPegTickAt = Number.NEGATIVE_INFINITY;
  private whooshNoiseBuffer: AudioBuffer | null = null;

  public setEnabled(value: boolean) {
    this.enabled = value;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private now(): number {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  public dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.whooshNoiseBuffer = null;
    this.lastPegTickAt = Number.NEGATIVE_INFINITY;
    try {
      ctx?.close?.().catch?.(() => {});
    } catch {
      // Disposing an already-closed context must never surface to the caller.
    }
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // The cached noise buffer belongs to the previous context.
        this.whooshNoiseBuffer = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** One shared noise buffer per engine, reused by every swing whoosh. */
  private getWhooshNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whooshNoiseBuffer && this.whooshNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.whooshNoiseBuffer;
    }

    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * WHOOSH_NOISE_DURATION_SECONDS));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    this.whooshNoiseBuffer = buffer;
    return buffer;
  }

  public playPegTick(speedRatio = 0.5) {
    const ctx = this.getContext();
    if (!ctx) return;

    const stamp = this.now();
    if (stamp - this.lastPegTickAt < PEG_TICK_MIN_INTERVAL_MS) return;
    this.lastPegTickAt = stamp;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    const baseFreq = 580 + Math.min(1, Math.max(0, speedRatio)) * 320;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.03);

    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  public playLetterHit(occurrences: number) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const count = Math.min(Math.max(1, occurrences), 5);
    for (let i = 0; i < count; i++) {
      const start = now + i * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(scale[i % scale.length], start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  public playBonusSparkle() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.27);
    });
  }

  public playWrongGuess() {
    const ctx = this.getContext();
    if (!ctx) return;

    // Friendly cartoon boop-boop (gentle for young kids)
    const now = ctx.currentTime;
    [293.66, 220].forEach((freq, i) => {
      const start = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  public playOopsOrBankrupt() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.55);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playRoundSolved() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    fanfare.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playAnswerRevealed() {
    const ctx = this.getContext();
    if (!ctx) return;

    // Gentle neutral reveal chime (C5 -> E5 -> G5) for "Reveal Answer (No Pts)".
    // Soft sine notes at low volume — intentionally NOT a celebratory fanfare.
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const start = now + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.52);
    });
  }

  public playSwingWhoosh(direction: 'to-letters' | 'to-wheel' = 'to-letters') {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.24;
    const fromFreq = direction === 'to-letters' ? 240 : 500;
    const toFreq = direction === 'to-letters' ? 540 : 230;

    // Soft pitch-swept triangle oscillator (gentle cartoon swing)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(fromFreq, now);
    osc.frequency.exponentialRampToValueAtTime(toFreq, now + duration);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.09, now + 0.06);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);

    // Brief bandpass-filtered noise puff layered underneath, reusing the cached buffer
    const noiseDuration = WHOOSH_NOISE_DURATION_SECONDS;
    const buffer = this.getWhooshNoiseBuffer(ctx);

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(direction === 'to-letters' ? 900 : 1400, now);
    filter.frequency.exponentialRampToValueAtTime(
      direction === 'to-letters' ? 1800 : 700,
      now + noiseDuration
    );
    filter.Q.value = 0.8;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.06, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + noiseDuration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + noiseDuration);
  }
}

export const soundEngine = new KidsShowSoundEngine();
