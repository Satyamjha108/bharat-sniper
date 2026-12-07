/**
 * Hybrid SoundEngine: uses real recorded CC0 firearm WAVs & FluidSynth studio
 * intro impact via Web Audio API AudioBufferSourceNode for zero-latency
 * polyphonic combat sound, with procedural fallback for UI/foley cues.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private buffers = new Map<string, AudioBuffer>();
  private loadingStarted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    }
    return this.ctx;
  }

  private async preloadAll(): Promise<void> {
    const entries: Array<[string, string]> = [
      ['shot-sniper', './audio/sfx/shot-sniper.wav'],
      ['shot-ar', './audio/sfx/shot-ar.wav'],
      ['shot-enemy', './audio/sfx/shot-enemy.wav'],
      ['intro-boom', './audio/sfx/intro-boom.wav'],
    ];
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (this.ctx) {
            const decoded = await this.ctx.decodeAudioData(arr);
            this.buffers.set(key, decoded);
          }
        } catch {
          // Ignore fetch/decode errors; procedural fallback remains active
        }
      }),
    );
  }

  private playBuffer(key: string, volume = 0.85, playbackRateJitter = 0.04): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (playbackRateJitter > 0) {
      src.playbackRate.value = 1 + (Math.random() - 0.5) * 2 * playbackRateJitter;
    }
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    src.start(ctx.currentTime);
    return true;
  }

  playIntroBoom(): void {
    if (!this.playBuffer('intro-boom', 0.9, 0)) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.9);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.15);
    }
  }

  playShot(): void {
    if (this.playBuffer('shot-sniper', 0.92, 0.03)) {
      const ctx = this.ensureContext();
      if (ctx) {
        const now = ctx.currentTime;
        this.playClickAt(now + 0.42, 980, 0.055);
        this.playClickAt(now + 0.54, 1320, 0.045);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, ctx.currentTime, 0.72, 1400, 380, 0.55);
  }

  playArShot(): void {
    if (this.playBuffer('shot-ar', 0.72, 0.06)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, ctx.currentTime, 0.16, 1800, 620, 0.28);
  }

  playEnemyShot(): void {
    if (this.playBuffer('shot-enemy', 0.48, 0.08)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, ctx.currentTime, 0.22, 1100, 420, 0.18);
  }

  playEmpty(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playClickAt(ctx.currentTime, 640, 0.07);
  }

  playScopeToggle(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playClickAt(ctx.currentTime, opening ? 1120 : 740, 0.055);
  }

  playSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playClickAt(now, 880, 0.06);
    this.playClickAt(now + 0.05, 1180, 0.05);
  }

  playReload(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playClickAt(now + 0.05, 520, 0.08);
    this.playClickAt(now + 0.35, 780, 0.08);
    this.playClickAt(now + 0.65, 1180, 0.09);
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playFootstep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playClickAt(ctx.currentTime, 170 + Math.random() * 40, 0.032);
  }

  playWallDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.16);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHeal(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playClickAt(now, 660, 0.08);
    this.playClickAt(now + 0.1, 880, 0.08);
    this.playClickAt(now + 0.2, 1100, 0.09);
  }

  playHit(headshot: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1320 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 1960 : 210, now + 0.14);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playHeartbeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.16]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(65, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.1);
      gain.gain.setValueAtTime(0.18, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.13);
    }
  }

  private playNoiseBurst(
    ctx: AudioContext,
    now: number,
    dur: number,
    startFreq: number,
    endFreq: number,
    vol: number,
  ): void {
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const env = t < 0.03 ? 1 : Math.exp(-(t - 0.03) * (4.8 / dur));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + dur * 0.85);
    filter.Q.value = 0.7;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start(now);
  }

  private playClickAt(time: number, freq: number, volume: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.4, time + 0.045);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.055);
  }
}
