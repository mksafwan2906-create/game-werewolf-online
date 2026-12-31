import type { UserSettings } from '../shared/types.ts';

export type SfxKind =
  | 'click'
  | 'night'
  | 'dawn'
  | 'attack'
  | 'save'
  | 'shot'
  | 'oracle'
  | 'vote'
  | 'win'
  | 'lose'
  | 'stepShift'
  | 'turnComplete'
  | 'purchase'
  | 'upgrade'
  | 'wheelTick'
  | 'reward'
  | 'boxOpen'
  | 'powerUp';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicMasterGain: GainNode | null = null;
  private ambientNodes: Array<{ stop: () => void }> = [];
  private isMusicPlaying = false;
  private musicEnabled = true;
  private musicVolume = 0.45;
  private sfxEnabled = true;
  private sfxVolume = 0.75;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public applySettings(settings: UserSettings): void {
    this.musicEnabled = settings.musicEnabled;
    this.musicVolume = Math.max(0, Math.min(1, settings.musicVolume / 100));
    this.sfxEnabled = settings.sfxEnabled;
    this.sfxVolume = Math.max(0, Math.min(1, settings.sfxVolume / 100));

    if (this.musicMasterGain && this.ctx) {
      const target = this.musicEnabled ? this.musicVolume * 0.14 : 0;
      this.musicMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }

    if (this.musicEnabled && !this.isMusicPlaying && this.ctx && this.ctx.state === 'running') {
      this.startAmbientMusic();
    }
  }

  public unlockAndStartMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.musicEnabled && !this.isMusicPlaying) {
      this.startAmbientMusic();
    }
  }

  public startAmbientMusic(): void {
    if (this.isMusicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = this.musicEnabled ? this.musicVolume * 0.14 : 0;
    master.connect(ctx.destination);
    this.musicMasterGain = master;

    const freqs = [73.42, 110.0, 174.61];
    const oscs: OscillatorNode[] = [];

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;
    filter.connect(master);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.22 : idx === 1 ? 0.16 : 0.08;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      oscs.push(osc);
    });

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ambientNodes = [
      ...oscs.map((o) => ({ stop: () => o.stop() })),
      { stop: () => lfo.stop() },
    ];
    this.isMusicPlaying = true;
  }

  public stopAmbientMusic(): void {
    for (const node of this.ambientNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    this.ambientNodes = [];
    this.musicMasterGain = null;
    this.isMusicPlaying = false;
  }

  public playSfx(kind: SfxKind): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.26;

    const playTone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      type: OscillatorType,
      gainMul = 1,
      delay = 0,
    ): void => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      if (freqStart !== freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + duration);
      }

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol * gainMul, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.06);
    };

    const playTromboneNote = (
      startFreq: number,
      endFreq: number,
      duration: number,
      delay: number,
      vibrato = false,
    ): void => {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, now + delay);
      osc2.frequency.setValueAtTime(startFreq * 0.5, now + delay);

      if (startFreq !== endFreq) {
        osc.frequency.linearRampToValueAtTime(endFreq, now + delay + duration);
        osc2.frequency.linearRampToValueAtTime(endFreq * 0.5, now + delay + duration);
      }

      filter.type = 'lowpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(520, now + delay);
      filter.frequency.linearRampToValueAtTime(980, now + delay + Math.min(0.14, duration * 0.4));
      filter.frequency.linearRampToValueAtTime(360, now + delay + duration);

      if (vibrato) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 5.4;
        lfoGain.gain.value = 6.5;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(now + delay);
        lfo.stop(now + delay + duration + 0.05);
      }

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol * 0.9, now + delay + 0.045);
      gain.gain.setValueAtTime(vol * 0.72, now + delay + duration * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + delay);
      osc2.start(now + delay);
      osc.stop(now + delay + duration + 0.06);
      osc2.stop(now + delay + duration + 0.06);
    };

    switch (kind) {
      case 'click':
        playTone(520, 380, 0.075, 'triangle', 0.45);
        break;
      case 'night':
        playTone(196, 130.81, 0.9, 'sine', 0.8);
        playTone(293.66, 196, 1.1, 'triangle', 0.35, 0.08);
        break;
      case 'dawn':
        playTone(220, 293.66, 0.55, 'triangle', 0.55);
        playTone(329.63, 440, 0.8, 'sine', 0.45, 0.16);
        break;
      case 'attack':
        playTone(150, 48, 0.35, 'sawtooth', 0.75);
        playTone(90, 36, 0.45, 'square', 0.35, 0.05);
        break;
      case 'save':
        playTone(392, 523.25, 0.3, 'sine', 0.55);
        playTone(659.25, 783.99, 0.45, 'triangle', 0.4, 0.1);
        break;
      case 'shot':
        playTone(280, 52, 0.22, 'sawtooth', 0.9);
        break;
      case 'oracle':
        playTone(440, 659.25, 0.45, 'sine', 0.5);
        playTone(587.33, 880, 0.65, 'triangle', 0.4, 0.12);
        break;
      case 'vote':
        playTone(310, 210, 0.14, 'triangle', 0.55);
        break;
      case 'win':
        playTone(293.66, 293.66, 0.2, 'triangle', 0.65, 0);
        playTone(369.99, 369.99, 0.2, 'triangle', 0.65, 0.15);
        playTone(440.0, 440.0, 0.24, 'triangle', 0.7, 0.3);
        playTone(587.33, 587.33, 0.95, 'sine', 0.85, 0.46);
        playTone(440.0, 440.0, 0.85, 'triangle', 0.45, 0.46);
        playTone(739.99, 739.99, 0.95, 'triangle', 0.35, 0.52);
        break;
      case 'lose':
        playTromboneNote(293.66, 286.0, 0.38, 0.0, false);
        playTromboneNote(277.18, 270.0, 0.38, 0.42, false);
        playTromboneNote(261.63, 254.0, 0.38, 0.84, false);
        playTromboneNote(246.94, 212.0, 1.15, 1.26, true);
        break;
      case 'stepShift':
        playTone(261.63, 329.63, 0.24, 'sine', 0.35);
        playTone(196, 246.94, 0.3, 'triangle', 0.22, 0.05);
        break;
      case 'turnComplete':
        playTone(523.25, 659.25, 0.16, 'sine', 0.42);
        playTone(783.99, 783.99, 0.22, 'triangle', 0.35, 0.08);
        break;
      case 'purchase':
        playTone(587.33, 880, 0.14, 'triangle', 0.5, 0);
        playTone(880, 1174.66, 0.26, 'sine', 0.55, 0.1);
        break;
      case 'upgrade':
        playTone(392, 523.25, 0.18, 'triangle', 0.5, 0);
        playTone(523.25, 659.25, 0.2, 'triangle', 0.55, 0.12);
        playTone(783.99, 1046.5, 0.4, 'sine', 0.65, 0.24);
        break;
      case 'wheelTick':
        playTone(720, 480, 0.04, 'triangle', 0.28);
        break;
      case 'reward':
        playTone(523.25, 659.25, 0.16, 'sine', 0.5, 0);
        playTone(659.25, 783.99, 0.18, 'sine', 0.55, 0.11);
        playTone(1046.5, 1046.5, 0.45, 'triangle', 0.5, 0.22);
        break;
      case 'boxOpen':
        playTone(220, 440, 0.28, 'triangle', 0.55, 0);
        playTone(440, 659.25, 0.3, 'sine', 0.55, 0.18);
        playTone(659.25, 880, 0.5, 'sine', 0.6, 0.34);
        break;
      case 'powerUp':
        playTone(493.88, 739.99, 0.22, 'sine', 0.5, 0);
        playTone(739.99, 987.77, 0.32, 'triangle', 0.45, 0.12);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
