/**
 * Lightweight Web Audio synthesizer for Pulse Blocks.
 * Generates crisp beat ticks, flash accents, block-break chimes,
 * miss feedback, and completion chords without external audio files.
 */
export class RhythmAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /**
   * Initializes and resumes the Web Audio API context on user interaction.
   */
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Enables or disables synthesized sound output.
   * @param {boolean} muted - Whether audio output should be muted.
   */
  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  /**
   * Returns whether audio output is currently muted.
   * @returns {boolean}
   */
  isMuted() {
    return this.muted;
  }

  /**
   * Plays a beat metronome cue.
   * @param {boolean} isFlashBeat - True when the active target block flashes on this beat.
   * @param {boolean} isMeasureStart - True on beat 1 of a 4-beat bar.
   */
  playBeat(isFlashBeat = true, isMeasureStart = false) {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (isFlashBeat) {
      osc.type = 'triangle';
      const freq = isMeasureStart ? 660 : 540;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    }

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Plays a bright neon chime when a block breaks on beat.
   * @param {number} [blockIndex=0] - Index of the broken block used to vary pitch.
   */
  playBreak(blockIndex = 0) {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99];
    const baseFreq = notes[blockIndex % notes.length];

    [baseFreq, baseFreq * 1.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      gain.gain.setValueAtTime(0.16, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24 + i * 0.05);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.32);
    });
  }

  /**
   * Plays a crisp ascending synth cue when a rhythm switch is activated.
   */
  playSwitch() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const freqs = [440, 660];
    freqs.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /**
   * Plays a distinct two-tone shimmer when a block's pulse pattern shifts mid-level.
   */
  playPatternShift() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const freqs = [392, 587.33, 783.99];
    freqs.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  /**
   * Plays a softer, hollow delay ping for visual echoes that must be ignored.
   */
  playEcho() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /**
   * Plays a bright rising arpeggio when a pulse lock opens its shielded block.
   */
  playUnlock() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 987.77];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /**
   * Plays a gentle muted thud for early, late, or off-beat strikes.
   */
  playMiss() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Plays an uplifting triad when Level 1 is completed.
   */
  playVictory() {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = now + idx * 0.075;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }
}

export const rhythmAudio = new RhythmAudio();
