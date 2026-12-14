/**
 * Lightweight synthesized UI sound cues using the browser Web Audio API.
 * Gracefully degrades to a no-op if audio is blocked or unsupported.
 */
class UiSoundPlayer {
  private context: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      return null;
    }

    if (!this.context) {
      try {
        this.context = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }

    return this.context;
  }

  public playTap(): void {
    this.playTone(520, 0.06, 'triangle', 0.07);
  }

  public playOrderAccepted(): void {
    this.playTone(523.25, 0.09, 'triangle', 0.08, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.08, 0.07);
  }

  public playViewReturn(): void {
    this.playTone(460, 0.08, 'sine', 0.06, 0);
    this.playTone(392, 0.09, 'sine', 0.05, 0.06);
  }

  private playTone(
    frequency: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }

    try {
      const startTime = ctx.currentTime + delaySec;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      oscillator.start(startTime);
      oscillator.stop(startTime + durationSec + 0.02);
    } catch {
      // Ignore audio errors in headless or restricted environments
    }
  }
}

export const uiSound = new UiSoundPlayer();
