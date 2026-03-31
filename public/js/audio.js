class AudioSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.initialized = false;
    this.ambientNode = null;
    this.ambientGain = null;
  }

  init() {
    if (this.initialized) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.ctx.destination);
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.15;
    this.ambientGain.connect(this.masterGain);
    this.initialized = true;
  }

  playTone(freq, duration, type = 'sine', volume = 0.3) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playHit() { this.playTone(80, 0.2, 'sawtooth', 0.4); }

  playDamage() {
    this.playTone(150, 0.1, 'square', 0.3);
    setTimeout(() => this.playTone(80, 0.2, 'sawtooth', 0.2), 50);
  }

  playDeath() {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.playTone(200 - i * 30, 0.3, 'sawtooth', 0.3 - i * 0.05), i * 100);
    }
  }

  playPickup() {
    this.playTone(600, 0.1, 'sine', 0.2);
    setTimeout(() => this.playTone(800, 0.15, 'sine', 0.15), 80);
  }

  playEnemyAlert() {
    this.playTone(300, 0.5, 'square', 0.15);
    setTimeout(() => this.playTone(400, 0.3, 'square', 0.1), 200);
  }

  playWhisper(message) {
    // Creepy whisper effect
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.02;
      if (Math.random() < 0.001) data[i] *= 10;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 800;
    filter.Q.value = 5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();
    source.stop(this.ctx.currentTime + 2);
  }

  playFootstep(distance = 1) {
    if (!this.ctx) return;
    const vol = Math.max(0.01, 0.15 / distance);
    this.playTone(60 + Math.random() * 20, 0.08, 'sine', vol);
  }

  playGlitch() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        this.playTone(Math.random() * 2000 + 100, 0.05, 'square', 0.15);
      }, i * 30);
    }
  }

  playScreamer() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2000, this.ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.5);
  }

  playBossMusic() {
    if (!this.ctx) return;
    const playNote = (freq, time, dur) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime + time);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + time + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(this.ctx.currentTime + time);
      osc.stop(this.ctx.currentTime + time + dur);
    };
    // Simple ominous pattern
    const notes = [110, 104, 98, 92, 87, 82, 77, 73];
    notes.forEach((n, i) => playNote(n, i * 0.25, 0.3));
  }

  startAmbient(theme) {
    this.stopAmbient();
    if (!this.ctx) return;

    // Dark ambient drone
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.value = 55;
    osc2.frequency.value = 57;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.1;
    lfoGain.gain.value = 3;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    osc1.connect(this.ambientGain);
    osc2.connect(this.ambientGain);
    osc1.start();
    osc2.start();
    lfo.start();

    this.ambientNode = { osc1, osc2, lfo };
  }

  stopAmbient() {
    if (this.ambientNode) {
      try {
        this.ambientNode.osc1.stop();
        this.ambientNode.osc2.stop();
        this.ambientNode.lfo.stop();
      } catch (e) {}
      this.ambientNode = null;
    }
  }

  playLevelComplete() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.3, 'sine', 0.2), i * 150);
    });
  }
}

window.audioSystem = new AudioSystem();
