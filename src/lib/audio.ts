// Synthesized 1990s 8-bit chiptune audio engine via Web Audio API

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    delay = 0,
    gainVal = 0.08
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  // Classic 8-bit pager receive chime ("BEEP-BEEP-BEEP!")
  playReceiveChime() {
    this.playTone(987.77, 0.07, 'square', 0, 0.09); // B5
    this.playTone(1318.51, 0.11, 'square', 0.08, 0.09); // E6
    this.playTone(1567.98, 0.14, 'square', 0.2, 0.08); // G6
  }

  playSendChirp() {
    this.playTone(587.33, 0.05, 'square', 0, 0.06);
    this.playTone(880, 0.08, 'square', 0.05, 0.06);
  }

  playButtonClick() {
    this.playTone(720, 0.035, 'square', 0, 0.045);
  }

  playPixelPaint() {
    this.playTone(1100, 0.025, 'triangle', 0, 0.04);
  }

  playBurnFizzle() {
    const ctx = this.getContext();
    if (!ctx) return;
    // Descending 8-bit static fizzle for self-destruct
    const notes = [660, 520, 410, 310, 220, 140];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.05, 'sawtooth', idx * 0.04, 0.06);
    });
  }

  playTradeFanfare() {
    // Classic 4-note RPG item acquisition fanfare
    this.playTone(523.25, 0.08, 'square', 0, 0.07); // C5
    this.playTone(659.25, 0.08, 'square', 0.09, 0.07); // E5
    this.playTone(783.99, 0.08, 'square', 0.18, 0.07); // G5
    this.playTone(1046.5, 0.22, 'square', 0.27, 0.09); // C6
  }

  playScanSuccess() {
    this.playTone(880, 0.06, 'square', 0, 0.06);
    this.playTone(1174.66, 0.12, 'square', 0.07, 0.07);
  }

  playErrorBuzz() {
    this.playTone(185, 0.12, 'sawtooth', 0, 0.07);
    this.playTone(145, 0.18, 'sawtooth', 0.12, 0.07);
  }

  playPagerBuzz() {
    this.playTone(1244.51, 0.06, 'square', 0, 0.09);
    this.playTone(1244.51, 0.06, 'square', 0.09, 0.09);
    this.playTone(1479.98, 0.1, 'square', 0.18, 0.09);
  }

  playDiceRoll() {
    const notes = [440, 554, 659, 880, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.045, 'square', idx * 0.04, 0.055);
    });
  }

  playReactionPop() {
    this.playTone(987.77, 0.045, 'triangle', 0, 0.07);
    this.playTone(1396.91, 0.07, 'triangle', 0.045, 0.07);
  }

  playVoiceStart() {
    this.playTone(659.25, 0.05, 'sine', 0, 0.07);
    this.playTone(987.77, 0.08, 'sine', 0.05, 0.07);
  }
}

export const retroAudio = new RetroAudioEngine();
