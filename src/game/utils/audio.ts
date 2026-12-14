/**
 * Lightweight synthesized UI and cooking sound cues using the browser Web Audio API.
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

  public playPlatePlace(): void {
    this.playTone(330, 0.07, 'triangle', 0.08, 0);
    this.playTone(440, 0.09, 'sine', 0.06, 0.03);
  }

  public playShellPlace(): void {
    this.playTone(620, 0.055, 'triangle', 0.065, 0);
  }

  public playShellCrack(): void {
    this.playTone(860, 0.035, 'square', 0.04, 0);
    this.playTone(540, 0.05, 'triangle', 0.05, 0.02);
  }

  public playScoopFill(): void {
    this.playTone(380, 0.07, 'sine', 0.07, 0);
    this.playTone(470, 0.07, 'triangle', 0.06, 0.04);
  }

  public playGarnishSprinkle(): void {
    this.playTone(760, 0.04, 'sine', 0.045, 0);
    this.playTone(920, 0.045, 'sine', 0.04, 0.035);
  }

  public playTokPour(): void {
    this.playTone(420, 0.09, 'sine', 0.06, 0);
    this.playTone(560, 0.1, 'sine', 0.065, 0.06);
    this.playTone(660, 0.09, 'triangle', 0.05, 0.12);
  }

  public playTrashClear(): void {
    this.playTone(300, 0.08, 'sawtooth', 0.035, 0);
    this.playTone(210, 0.1, 'triangle', 0.045, 0.05);
  }

  public playServeComplete(isPerfect: boolean): void {
    if (isPerfect) {
      this.playTone(523.25, 0.1, 'triangle', 0.08, 0);
      this.playTone(659.25, 0.1, 'triangle', 0.08, 0.08);
      this.playTone(783.99, 0.16, 'triangle', 0.09, 0.16);
    } else {
      this.playTone(440, 0.09, 'triangle', 0.07, 0);
      this.playTone(523.25, 0.12, 'triangle', 0.07, 0.08);
    }
  }

  public playPlatePickup(): void {
    this.playTone(490, 0.055, 'triangle', 0.065, 0);
    this.playTone(640, 0.065, 'sine', 0.055, 0.03);
  }

  public playPlateHandoff(): void {
    this.playTone(420, 0.07, 'triangle', 0.07, 0);
    this.playTone(560, 0.09, 'sine', 0.065, 0.04);
  }

  public playOrderDisappointed(): void {
    this.playTone(370, 0.11, 'triangle', 0.065, 0);
    this.playTone(295, 0.15, 'sine', 0.06, 0.09);
  }

  public playDoorChime(): void {
    this.playTone(740, 0.09, 'sine', 0.055, 0);
    this.playTone(987.77, 0.14, 'sine', 0.05, 0.07);
  }

  public playShopOpen(): void {
    this.playTone(523.25, 0.1, 'triangle', 0.065, 0);
    this.playTone(659.25, 0.11, 'triangle', 0.065, 0.07);
    this.playTone(783.99, 0.16, 'sine', 0.06, 0.14);
  }

  public playClosingBell(): void {
    this.playTone(659.25, 0.14, 'sine', 0.06, 0);
    this.playTone(523.25, 0.18, 'sine', 0.055, 0.12);
    this.playTone(392.0, 0.24, 'triangle', 0.05, 0.24);
  }

  public playReceiptPrint(): void {
    this.playTone(640, 0.04, 'triangle', 0.04, 0);
    this.playTone(720, 0.04, 'triangle', 0.04, 0.05);
    this.playTone(587.33, 0.11, 'sine', 0.06, 0.12);
    this.playTone(880, 0.14, 'sine', 0.055, 0.2);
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
