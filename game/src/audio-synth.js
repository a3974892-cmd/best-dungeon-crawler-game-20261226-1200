// Pure WebAudio procedural sound effects and dark dungeon ambient drone

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneStarted = false;
    this.masterGain = null;
    this.droneGain = null;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.droneStarted && this.ctx) {
      this.startAmbientDrone();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  startAmbientDrone() {
    if (!this.ctx || this.droneStarted) return;
    this.droneStarted = true;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    this.droneGain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(55, t);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(82.4, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, t);
    this.droneGain.gain.setValueAtTime(0.11, t);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    osc1.start(t);
    osc2.start(t);
  }

  playTone(freqStart, freqEnd, duration, type = 'triangle', volume = 0.24) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);

    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playNoiseBurst(duration, cutoff = 900, volume = 0.2) {
    if (!this.ctx || this.muted) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;

    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  playSwing() {
    this.playNoiseBurst(0.11, 1250, 0.22);
    this.playTone(260, 110, 0.1, 'sine', 0.12);
  }

  playHit() {
    this.playNoiseBurst(0.09, 680, 0.26);
    this.playTone(170, 62, 0.11, 'sawtooth', 0.22);
  }

  playDash() {
    this.playNoiseBurst(0.14, 1800, 0.18);
    this.playTone(320, 540, 0.12, 'triangle', 0.14);
  }

  playPickup() {
    this.playTone(520, 780, 0.11, 'sine', 0.2);
    setTimeout(() => this.playTone(780, 1040, 0.13, 'triangle', 0.18), 55);
  }

  playDoor() {
    this.playNoiseBurst(0.18, 340, 0.24);
    this.playTone(115, 78, 0.18, 'sawtooth', 0.16);
  }

  playPlayerHurt() {
    this.playTone(190, 68, 0.2, 'sawtooth', 0.28);
  }

  playLevelUp() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.18, 'triangle', 0.2), idx * 65);
    });
  }
}
