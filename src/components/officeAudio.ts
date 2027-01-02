// Procedural Web Audio API spatial/ambient sound engine (zero external audio files).
export class OfficeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private enabled = false;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    if (this.enabled) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  start(): void {
    if (this.enabled) return;
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.04;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Warm subtle room tone (low sine harmony)
      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 110;
      const gA = ctx.createGain();
      gA.gain.value = 0.14;
      oscA.connect(gA);
      gA.connect(master);
      oscA.start();
      this.droneOscA = oscA;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 164.81;
      const gB = ctx.createGain();
      gB.gain.value = 0.06;
      oscB.connect(gB);
      gB.connect(master);
      oscB.start();
      this.droneOscB = oscB;

      // Soft filtered airflow noise resembling quiet server room + ventilation
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * 0.25;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      const gNoise = ctx.createGain();
      gNoise.gain.value = 0.18;
      noise.connect(filter);
      filter.connect(gNoise);
      gNoise.connect(master);
      noise.start();
      this.noiseSource = noise;

      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  playChime(kind: 'lounge' | 'alert' | 'dialog' = 'dialog'): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const freq = kind === 'lounge' ? 523.25 : kind === 'alert' ? 293.66 : 440;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (kind === 'alert' ? 0.78 : 1.25), now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  /** Footstep: marble = bright tap, wood = warm thock, stairs = hollow knock. */
  playFootstep(surface: 'marmo' | 'legno' | 'scale', run = false): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const ctx = this.ctx; const now = ctx.currentTime;
      const dur = surface === 'marmo' ? 0.07 : 0.11;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
      filter.frequency.value = surface === 'marmo' ? 2400 : surface === 'legno' ? 700 : 420;
      filter.Q.value = surface === 'marmo' ? 1.2 : 2.4;
      const gain = ctx.createGain(); gain.gain.value = run ? 0.5 : 0.32;
      src.connect(filter); filter.connect(gain); gain.connect(this.masterGain);
      src.start(now);
    } catch { /* ignore */ }
  }

  setEnabled(on: boolean): void {
    if (on) this.start();
    else this.stop();
  }

  playCue(kind: 'confirm' | 'lounge' | 'alert' | 'dialog' = 'dialog'): void {
    this.playChime(kind === 'confirm' ? 'dialog' : kind);
  }

  stop(): void {
    this.enabled = false;
    try {
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      this.noiseSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.droneOscA = null;
    this.droneOscB = null;
    this.noiseSource = null;
    this.masterGain = null;
    this.ctx = null;
  }
}

export const officeAudio = new OfficeAudioEngine();
