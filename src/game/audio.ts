/**
 * Procedural Web Audio synthesizer inspired by Monument Valley's serene
 * pentatonic acoustic soundscape (soft marimba steps, wooden gear clicks,
 * hollow resonant gate chimes, shimmering star crystal & luminous altar chord).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private stepIndex = 0;

  // D major pentatonic frequencies for poetic footsteps
  private readonly stepScale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.playUiTick();
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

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
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0,
    detune = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune !== 0) {
      osc.detune.setValueAtTime(detune, now);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playUiTick(): void {
    this.playTone(587.33, 0.14, 0.06, 'sine');
    this.playTone(880.0, 0.12, 0.03, 'triangle', 0.02);
  }

  public playTileSelect(): void {
    this.playTone(523.25, 0.16, 0.055, 'sine');
    this.playTone(783.99, 0.18, 0.03, 'sine', 0.03);
  }

  public playBlocked(): void {
    this.playTone(220, 0.12, 0.05, 'triangle');
    this.playTone(196, 0.15, 0.04, 'triangle', 0.05);
  }

  public playStep(): void {
    const freq = this.stepScale[this.stepIndex % this.stepScale.length];
    this.stepIndex += 1;
    // Soft wooden marimba-like tap
    this.playTone(freq, 0.13, 0.038, 'sine');
    this.playTone(freq * 2, 0.06, 0.012, 'triangle');
  }

  public playBridgeTurn(): void {
    // Warm wooden crank click + resonant fifth
    this.playTone(196.0, 0.22, 0.08, 'triangle');
    this.playTone(293.66, 0.28, 0.055, 'sine', 0.06);
  }

  public playBridgeSnap(): void {
    // Crisp lock-in chime
    this.playTone(369.99, 0.28, 0.065, 'sine');
    this.playTone(587.33, 0.36, 0.05, 'sine', 0.05);
  }

  public playGateSwing(): void {
    // Airy hollow stone swing resonance
    this.playTone(246.94, 0.34, 0.07, 'sine');
    this.playTone(369.99, 0.38, 0.055, 'triangle', 0.07);
    this.playTone(493.88, 0.42, 0.04, 'sine', 0.14);
  }

  public playCrystalPickup(): void {
    // Shimmering ascending pentatonic arpeggio
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.65, 0.075 - idx * 0.008, 'sine', idx * 0.085);
      this.playTone(n * 2, 0.4, 0.02, 'triangle', idx * 0.085 + 0.02);
    });
  }

  public playVictory(): void {
    // Luminous Dmaj9 sustained choral bell chord
    const chord = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0, 1174.66];
    chord.forEach((n, idx) => {
      this.playTone(n, 2.4, 0.065, 'sine', idx * 0.11, (idx % 2 === 0 ? 1 : -1) * 3);
      this.playTone(n * 1.5, 1.8, 0.018, 'triangle', idx * 0.11 + 0.06);
    });
  }
}
