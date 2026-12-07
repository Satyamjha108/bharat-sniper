export type MusicMode = 'raga' | 'anthem' | 'off';

interface LyricCue {
  startSec: number;
  endSec: number;
  text: string;
}

const ANTHEM_LYRICS: LyricCue[] = [
  { startSec: 1.5, endSec: 6.8, text: '♪ भारत के वीर, निशाना पक्का!' },
  { startSec: 7.0, endSec: 12.2, text: '♪ Delhi to Agra, hold the line!' },
  { startSec: 12.5, endSec: 17.8, text: '♪ कदम बढ़ाओ, रक्षा का चक्र!' },
  { startSec: 18.0, endSec: 24.0, text: '♪ Bharat Sniper, lock and fire!' },
  { startSec: 24.5, endSec: 30.2, text: '♪ तिरंगा ऊँचा रहे सदा!' },
  { startSec: 30.5, endSec: 37.0, text: '♪ Through Chandni Chowk & India Gate!' },
  { startSec: 37.5, endSec: 43.2, text: '♪ हवा को परखो, साँस थामो!' },
  { startSec: 43.5, endSec: 50.0, text: '♪ Zero fear, victory is near!' },
  { startSec: 50.5, endSec: 56.8, text: '♪ भारत के वीर, निशाना पक्का!' },
  { startSec: 57.0, endSec: 65.0, text: '♪ Stand strong, strike true — Bharat Sniper!' },
];

export class MusicPlayer {
  private audio: HTMLAudioElement;
  private mode: MusicMode = 'raga';
  private baseVolume = 0.42;
  private muted = false;
  private ducked = false;
  private currentSrc = '';

  constructor() {
    this.audio = new Audio();
    this.audio.loop = true;
    this.audio.preload = 'auto';
  }

  setMode(mode: MusicMode, userTriggered = false): void {
    this.mode = mode;
    if (mode === 'off') {
      this.audio.pause();
      return;
    }
    const targetSrc =
      mode === 'raga' ? './audio/indian-raga-instrumental.wav' : './audio/bharat-anthem-vocals.wav';
    if (this.currentSrc !== targetSrc) {
      this.currentSrc = targetSrc;
      this.audio.src = targetSrc;
      this.audio.currentTime = 0;
    }
    this.applyVolume();
    if (userTriggered || navigator.userActivation?.hasBeenActive) {
      void this.audio.play().catch(() => {
        // Ignore autoplay rejection before gesture
      });
    }
  }

  getMode(): MusicMode {
    return this.mode;
  }

  cycleMode(): MusicMode {
    const order: MusicMode[] = ['raga', 'anthem', 'off'];
    const next = order[(order.indexOf(this.mode) + 1) % order.length];
    this.setMode(next, true);
    return next;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
  }

  setVolume(vol: number): void {
    this.baseVolume = Math.max(0, Math.min(1, vol));
    this.applyVolume();
  }

  setDucked(ducked: boolean): void {
    if (this.ducked !== ducked) {
      this.ducked = ducked;
      this.applyVolume();
    }
  }

  ensurePlaying(): void {
    if (this.mode === 'off' || this.muted) return;
    if (!this.currentSrc) {
      this.setMode(this.mode, true);
      return;
    }
    if (this.audio.paused) {
      this.applyVolume();
      void this.audio.play().catch(() => {
        // Ignore autoplay block
      });
    }
  }

  getCurrentLyric(): string {
    if (this.mode !== 'anthem' || this.muted || this.audio.paused) return '';
    const t = this.audio.currentTime;
    const cue = ANTHEM_LYRICS.find((c) => t >= c.startSec && t <= c.endSec);
    return cue ? cue.text : '';
  }

  private applyVolume(): void {
    this.audio.muted = this.muted || this.mode === 'off';
    this.audio.volume = this.ducked ? this.baseVolume * 0.35 : this.baseVolume;
  }
}
