import type { PrepToolId } from '../prep/ingredients';
import type { GarnishType, TokAdditionType } from '../prep/prepState';
import { SoundCooldownTracker } from '../prep/prepFeedbackLogic';
import {
  createDefaultUserSettings,
  getEffectiveMusicGain,
  getEffectiveSfxGain,
  loadStandaloneSettings,
  type UserSettings,
} from '../state/userSettings';

/**
 * Original procedural culinary, serving, and UI audio engine built on Web Audio API.
 * Uses filtered noise transients, shaped pitch envelopes, subtle round-robin pitch/timbre
 * variation, per-category cooldown throttling, and a soft master dynamics compressor so
 * repeated food-preparation actions stay crisp, tactile, warm, and clipping-free.
 * Fully respects Task 008 Master, Music, SFX, and Mute settings and browser autoplay rules.
 */
class UiSoundPlayer {
  private context: AudioContext | null = null;
  private musicGainNode: GainNode | null = null;
  private sfxBusNode: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicIntervalId: number | null = null;
  private musicStep = 0;
  private settings: UserSettings = createDefaultUserSettings();
  private readonly cooldowns = new SoundCooldownTracker();

  public constructor() {
    this.settings = loadStandaloneSettings();
  }

  public getSettings(): UserSettings {
    return this.settings;
  }

  public applySettings(next: UserSettings): void {
    this.settings = next;
    const effectiveMusic = getEffectiveMusicGain(next);
    if (this.musicGainNode && this.context) {
      try {
        this.musicGainNode.gain.setTargetAtTime(
          effectiveMusic * 0.045,
          this.context.currentTime,
          0.04,
        );
      } catch {
        // Ignore audio scheduling issues
      }
    }
  }

  public startAmbientMusic(): void {
    if (typeof window === 'undefined' || this.musicIntervalId !== null) {
      return;
    }
    // Gentle warm pentatonic cafe notes every 2.2s, routed through dedicated musicGainNode
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66];
    this.musicIntervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      const musicLevel = getEffectiveMusicGain(this.settings);
      if (musicLevel <= 0.001) {
        return;
      }
      const ctx = this.getContext(false);
      if (!ctx || ctx.state !== 'running') {
        return;
      }
      const bus = this.ensureMusicBus(ctx);
      if (!bus) return;
      try {
        const freq = notes[this.musicStep % notes.length] ?? 329.63;
        this.musicStep += 1;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.9, now + 0.25);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
        osc.connect(env);
        env.connect(bus);
        osc.start(now);
        osc.stop(now + 1.95);
      } catch {
        // Ignore restricted audio environments
      }
    }, 2200);
  }

  public stopAmbientMusic(): void {
    if (typeof window !== 'undefined' && this.musicIntervalId !== null) {
      window.clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }
  }

  // =========================================================================
  // UI & NAVIGATION SOUNDS
  // =========================================================================

  public playTap(): void {
    if (!this.cooldowns.canPlay('ui_tap', 40)) return;
    const v = this.cooldowns.nextVariant('ui_tap', 3);
    const pitch = [1.0, 1.04, 0.97][v]!;
    this.playShapedTone({
      startFreq: 510 * pitch,
      endFreq: 440 * pitch,
      durationSec: 0.055,
      type: 'triangle',
      volume: 0.075,
    });
  }

  public playToolSelect(toolId?: PrepToolId): void {
    if (!this.cooldowns.canPlay('tool_select', 45)) return;
    const v = this.cooldowns.nextVariant('tool_select', 3);
    const detune = [0.97, 1.0, 1.04][v]!;

    switch (toolId) {
      case 'shells':
        // Light crispy basket rustle
        this.playFilteredNoise({
          durationSec: 0.055,
          filterType: 'bandpass',
          frequency: 2400 * detune,
          q: 2.2,
          volume: 0.09,
        });
        this.playShapedTone({
          startFreq: 660 * detune,
          endFreq: 580 * detune,
          durationSec: 0.045,
          type: 'triangle',
          volume: 0.055,
        });
        break;
      case 'aloo_chola':
        // Warm metallic/ceramic scoop tap
        this.playShapedTone({
          startFreq: 440 * detune,
          endFreq: 520 * detune,
          durationSec: 0.065,
          type: 'sine',
          volume: 0.08,
        });
        this.playFilteredNoise({
          durationSec: 0.04,
          filterType: 'lowpass',
          frequency: 900,
          q: 1.0,
          volume: 0.055,
        });
        break;
      case 'tamarind_tok':
        // Brass ladle dip into tamarind pot
        this.playShapedTone({
          startFreq: 380 * detune,
          endFreq: 560 * detune,
          durationSec: 0.075,
          type: 'sine',
          volume: 0.075,
        });
        this.playFilteredNoise({
          durationSec: 0.06,
          filterType: 'bandpass',
          frequency: 1150 * detune,
          q: 3.0,
          volume: 0.065,
        });
        break;
      case 'bhaja_masala':
      case 'black_salt':
      case 'mustard_oil':
        // Crisp glass jar / oil cruet pick-up clink
        this.playShapedTone({
          startFreq: (toolId === 'mustard_oil' ? 980 : 1180) * detune,
          endFreq: (toolId === 'mustard_oil' ? 900 : 1080) * detune,
          durationSec: 0.055,
          type: 'sine',
          volume: 0.055,
        });
        this.playFilteredNoise({
          durationSec: 0.045,
          filterType: 'highpass',
          frequency: 3600,
          q: 1.2,
          volume: 0.045,
        });
        break;
      case 'khejur_gur':
      case 'boiled_egg':
      case 'sweet_yogurt':
      case 'tamarind_chutney':
        // Warm clay pot / ceramic bowl pick-up tap
        this.playShapedTone({
          startFreq: (toolId === 'sweet_yogurt' ? 430 : 490) * detune,
          endFreq: (toolId === 'sweet_yogurt' ? 510 : 560) * detune,
          durationSec: 0.065,
          type: 'triangle',
          volume: 0.068,
        });
        break;
      case 'onion':
      case 'cilantro':
      case 'chili':
      case 'lime':
      case 'fresh_mint':
      case 'naga_chili':
      case 'sev_bhujia':
      case 'crisp_cucumber':
        // Fresh produce / crisp bowl pick-up rustle
        this.playFilteredNoise({
          durationSec: 0.05,
          filterType: 'bandpass',
          frequency: (toolId === 'sev_bhujia' ? 3500 : 2800) * detune,
          q: 1.8,
          volume: 0.072,
        });
        this.playShapedTone({
          startFreq: (toolId === 'naga_chili' ? 680 : 580) * detune,
          endFreq: (toolId === 'naga_chili' ? 800 : 660) * detune,
          durationSec: 0.05,
          type: 'triangle',
          volume: 0.05,
        });
        break;
      default:
        this.playTap();
        break;
    }
  }

  public playToolDeselect(): void {
    if (!this.cooldowns.canPlay('tool_deselect', 45)) return;
    this.playShapedTone({
      startFreq: 420,
      endFreq: 320,
      durationSec: 0.055,
      type: 'sine',
      volume: 0.06,
    });
  }

  public playInvalidAction(): void {
    if (!this.cooldowns.canPlay('invalid_action', 160)) return;
    // Soft muted wooden knock — clear without sounding harsh or punishing
    this.playShapedTone({
      startFreq: 245,
      endFreq: 185,
      durationSec: 0.075,
      type: 'triangle',
      volume: 0.085,
    });
    this.playShapedTone({
      startFreq: 205,
      endFreq: 160,
      durationSec: 0.08,
      type: 'sine',
      volume: 0.065,
      delaySec: 0.06,
    });
  }

  public playOrderAccepted(): void {
    if (!this.cooldowns.canPlay('order_accepted', 140)) return;
    this.playShapedTone({
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.1,
      type: 'triangle',
      volume: 0.085,
    });
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 659.25,
      durationSec: 0.14,
      type: 'triangle',
      volume: 0.09,
      delaySec: 0.068,
    });
  }

  public playCustomerAcknowledge(mood: 'happy' | 'curious' | 'neutral'): void {
    if (!this.cooldowns.canPlay('customer_ack', 120)) return;
    if (mood === 'curious') {
      this.playShapedTone({
        startFreq: 440,
        endFreq: 540,
        durationSec: 0.09,
        type: 'sine',
        volume: 0.06,
      });
    } else if (mood === 'happy') {
      this.playShapedTone({
        startFreq: 560,
        endFreq: 680,
        durationSec: 0.09,
        type: 'sine',
        volume: 0.06,
      });
    } else {
      this.playShapedTone({
        startFreq: 410,
        endFreq: 350,
        durationSec: 0.1,
        type: 'sine',
        volume: 0.055,
      });
    }
  }

  public playViewReturn(): void {
    if (!this.cooldowns.canPlay('view_return', 120)) return;
    this.playShapedTone({
      startFreq: 470,
      endFreq: 420,
      durationSec: 0.08,
      type: 'sine',
      volume: 0.065,
    });
    this.playShapedTone({
      startFreq: 392,
      endFreq: 360,
      durationSec: 0.09,
      type: 'sine',
      volume: 0.055,
      delaySec: 0.055,
    });
  }

  // =========================================================================
  // FOOD PREPARATION CULINARY SOUNDS
  // =========================================================================

  public playPlatePlace(): void {
    if (!this.cooldowns.canPlay('plate_place', 90)) return;
    // Warm ceramic plate & banana leaf settle onto oak mat
    this.playShapedTone({
      startFreq: 260,
      endFreq: 168,
      durationSec: 0.095,
      type: 'triangle',
      volume: 0.11,
    });
    this.playFilteredNoise({
      durationSec: 0.055,
      filterType: 'bandpass',
      frequency: 1100,
      q: 1.8,
      volume: 0.085,
    });
    this.playShapedTone({
      startFreq: 520,
      endFreq: 480,
      durationSec: 0.07,
      type: 'sine',
      volume: 0.05,
      delaySec: 0.025,
    });
  }

  public playShellPlace(): void {
    if (!this.cooldowns.canPlay('shell_place', 48)) return;
    const v = this.cooldowns.nextVariant('shell_place', 4);
    const pitch = [0.94, 1.0, 1.06, 0.98][v]!;

    // Crisp hollow fried pastry puff landing on banana leaf
    this.playShapedTone({
      startFreq: 690 * pitch,
      endFreq: 480 * pitch,
      durationSec: 0.055,
      type: 'triangle',
      volume: 0.08,
    });
    this.playFilteredNoise({
      durationSec: 0.042,
      filterType: 'bandpass',
      frequency: 2600 * pitch,
      q: 2.6,
      volume: 0.085,
    });
  }

  public playShellCrack(): void {
    if (!this.cooldowns.canPlay('shell_crack', 50)) return;
    const v = this.cooldowns.nextVariant('shell_crack', 4);
    const pitch = [0.95, 1.02, 1.08, 0.91][v]!;

    // Crisp hollow crunch: layered filtered noise transients + delicate hollow pop
    this.playFilteredNoise({
      durationSec: 0.048,
      filterType: 'bandpass',
      frequency: 3100 * pitch,
      q: 1.4,
      volume: 0.15,
    });
    this.playFilteredNoise({
      durationSec: 0.052,
      filterType: 'highpass',
      frequency: 2200 * pitch,
      q: 1.0,
      volume: 0.11,
      delaySec: 0.024,
    });
    this.playShapedTone({
      startFreq: 720 * pitch,
      endFreq: 340 * pitch,
      durationSec: 0.052,
      type: 'triangle',
      volume: 0.075,
    });
  }

  public playScoopFill(): void {
    if (!this.cooldowns.canPlay('scoop_fill', 50)) return;
    const v = this.cooldowns.nextVariant('scoop_fill', 4);
    const pitch = [0.96, 1.02, 1.06, 0.93][v]!;

    // Soft hearty aloo & chola masala scoop plop into hollow shell
    this.playShapedTone({
      startFreq: 295 * pitch,
      endFreq: 430 * pitch,
      durationSec: 0.075,
      type: 'sine',
      volume: 0.095,
    });
    this.playFilteredNoise({
      durationSec: 0.068,
      filterType: 'bandpass',
      frequency: 980 * pitch,
      q: 1.7,
      volume: 0.09,
    });
    this.playShapedTone({
      startFreq: 470 * pitch,
      endFreq: 390 * pitch,
      durationSec: 0.065,
      type: 'triangle',
      volume: 0.06,
      delaySec: 0.036,
    });
  }

  public playGarnishSprinkle(garnish?: GarnishType, isExtraSpicy = false): void {
    if (!this.cooldowns.canPlay('garnish_sprinkle', 45)) return;
    const v = this.cooldowns.nextVariant('garnish_sprinkle', 4);
    const pitch = [0.95, 1.0, 1.06, 0.98][v]!;

    if (garnish === 'bhaja_masala' || garnish === 'black_salt') {
      // Fine dry spice / salt shaker cascade
      this.playFilteredNoise({
        durationSec: 0.085,
        filterType: 'highpass',
        frequency: 4200 * pitch,
        q: 0.9,
        volume: 0.095,
      });
      this.playFilteredNoise({
        durationSec: 0.065,
        filterType: 'bandpass',
        frequency: 5200 * pitch,
        q: 1.6,
        volume: 0.075,
        delaySec: 0.045,
      });
      return;
    }

    if (garnish === 'cilantro') {
      // Soft fresh leafy brush & flutter
      this.playFilteredNoise({
        durationSec: 0.065,
        filterType: 'bandpass',
        frequency: 2700 * pitch,
        q: 2.0,
        volume: 0.085,
      });
      this.playShapedTone({
        startFreq: 740 * pitch,
        endFreq: 860 * pitch,
        durationSec: 0.048,
        type: 'sine',
        volume: 0.04,
        delaySec: 0.02,
      });
      return;
    }

    if (garnish === 'chili') {
      // Crisp fresh green chili chop sprinkle (with energetic second accent on 2x)
      this.playFilteredNoise({
        durationSec: 0.046,
        filterType: 'bandpass',
        frequency: 3400 * pitch,
        q: 2.2,
        volume: 0.095,
      });
      this.playShapedTone({
        startFreq: (isExtraSpicy ? 940 : 800) * pitch,
        endFreq: (isExtraSpicy ? 1160 : 920) * pitch,
        durationSec: 0.052,
        type: 'triangle',
        volume: 0.055,
      });
      if (isExtraSpicy) {
        this.playShapedTone({
          startFreq: 1120 * pitch,
          endFreq: 1320 * pitch,
          durationSec: 0.06,
          type: 'sine',
          volume: 0.055,
          delaySec: 0.042,
        });
      }
      return;
    }

    if (garnish === 'boiled_egg') {
      // Soft fluffy grated egg shower
      this.playFilteredNoise({
        durationSec: 0.075,
        filterType: 'bandpass',
        frequency: 2200 * pitch,
        q: 1.5,
        volume: 0.08,
      });
      this.playShapedTone({
        startFreq: 540 * pitch,
        endFreq: 640 * pitch,
        durationSec: 0.055,
        type: 'sine',
        volume: 0.05,
      });
      return;
    }

    if (garnish === 'mustard_oil') {
      // Silky golden oil drizzle droplets
      this.playFilteredNoise({
        durationSec: 0.08,
        filterType: 'bandpass',
        frequency: 1750 * pitch,
        q: 2.8,
        volume: 0.075,
      });
      this.playShapedTone({
        startFreq: 620 * pitch,
        endFreq: 780 * pitch,
        durationSec: 0.065,
        type: 'sine',
        volume: 0.055,
      });
      return;
    }

    if (garnish === 'naga_chili') {
      // Bold fiery Sylheti Naga sizzle pop
      this.playFilteredNoise({
        durationSec: 0.07,
        filterType: 'highpass',
        frequency: 3600 * pitch,
        q: 1.6,
        volume: 0.105,
      });
      this.playShapedTone({
        startFreq: 960 * pitch,
        endFreq: 1280 * pitch,
        durationSec: 0.07,
        type: 'triangle',
        volume: 0.065,
      });
      this.playShapedTone({
        startFreq: 1240 * pitch,
        endFreq: 1460 * pitch,
        durationSec: 0.055,
        type: 'sine',
        volume: 0.05,
        delaySec: 0.04,
      });
      return;
    }

    // Default / diced red onion crisp scatter
    this.playFilteredNoise({
      durationSec: 0.048,
      filterType: 'bandpass',
      frequency: 3000 * pitch,
      q: 2.4,
      volume: 0.09,
    });
    this.playShapedTone({
      startFreq: 760 * pitch,
      endFreq: 680 * pitch,
      durationSec: 0.042,
      type: 'sine',
      volume: 0.045,
    });
    this.playFilteredNoise({
      durationSec: 0.036,
      filterType: 'bandpass',
      frequency: 3600 * pitch,
      q: 2.5,
      volume: 0.065,
      delaySec: 0.035,
    });
  }

  public playTokPour(isExtra = false): void {
    if (!this.cooldowns.canPlay('tok_pour', 120)) return;
    const v = this.cooldowns.nextVariant('tok_pour', 3);
    const pitch = [0.97, 1.0, 1.04][v]!;

    // Continuous amber tamarind liquid splash + rising resonant droplet glugs
    this.playFilteredNoise({
      durationSec: isExtra ? 0.22 : 0.17,
      filterType: 'bandpass',
      frequency: (isExtra ? 1450 : 1250) * pitch,
      q: 2.6,
      volume: 0.105,
    });
    this.playShapedTone({
      startFreq: 380 * pitch,
      endFreq: 540 * pitch,
      durationSec: 0.08,
      type: 'sine',
      volume: 0.07,
      delaySec: 0.015,
    });
    this.playShapedTone({
      startFreq: 490 * pitch,
      endFreq: 670 * pitch,
      durationSec: 0.085,
      type: 'sine',
      volume: 0.075,
      delaySec: 0.075,
    });
    if (isExtra) {
      this.playShapedTone({
        startFreq: 610 * pitch,
        endFreq: 810 * pitch,
        durationSec: 0.095,
        type: 'sine',
        volume: 0.07,
        delaySec: 0.135,
      });
    }
  }

  public playTokInfusion(addition: TokAdditionType): void {
    if (!this.cooldowns.canPlay('tok_infusion', 110)) return;
    if (addition === 'lime') {
      // Bright zesty citrus squeeze spritz
      this.playFilteredNoise({
        durationSec: 0.13,
        filterType: 'highpass',
        frequency: 3300,
        q: 1.2,
        volume: 0.105,
      });
      this.playShapedTone({
        startFreq: 740,
        endFreq: 980,
        durationSec: 0.085,
        type: 'sine',
        volume: 0.06,
        delaySec: 0.03,
      });
      return;
    }

    if (addition === 'fresh_mint') {
      // Crisp leafy flutter + cool splash
      this.playFilteredNoise({
        durationSec: 0.09,
        filterType: 'bandpass',
        frequency: 2600,
        q: 2.1,
        volume: 0.085,
      });
      this.playShapedTone({
        startFreq: 580,
        endFreq: 760,
        durationSec: 0.09,
        type: 'sine',
        volume: 0.065,
        delaySec: 0.035,
      });
      return;
    }

    // Khejur Gur: warm velvety molasses swirl
    this.playShapedTone({
      startFreq: 320,
      endFreq: 460,
      durationSec: 0.13,
      type: 'sine',
      volume: 0.08,
    });
    this.playShapedTone({
      startFreq: 440,
      endFreq: 590,
      durationSec: 0.11,
      type: 'triangle',
      volume: 0.065,
      delaySec: 0.07,
    });
  }

  public playDoiSpoon(isExtra = false): void {
    if (!this.cooldowns.canPlay('doi_spoon', 110)) return;
    const v = this.cooldowns.nextVariant('doi_spoon', 3);
    const pitch = [0.96, 1.0, 1.05][v]!;

    // Soft velvety chilled yogurt spoon coat (creamy low-mid sweep, zero watery splash)
    this.playFilteredNoise({
      durationSec: isExtra ? 0.18 : 0.14,
      filterType: 'lowpass',
      frequency: 760 * pitch,
      q: 1.4,
      volume: 0.11,
    });
    this.playShapedTone({
      startFreq: 270 * pitch,
      endFreq: 390 * pitch,
      durationSec: 0.12,
      type: 'sine',
      volume: 0.085,
      delaySec: 0.015,
    });
    if (isExtra) {
      this.playShapedTone({
        startFreq: 360 * pitch,
        endFreq: 480 * pitch,
        durationSec: 0.12,
        type: 'sine',
        volume: 0.07,
        delaySec: 0.085,
      });
    }
  }

  public playChutneyDrizzle(isExtra = false): void {
    if (!this.cooldowns.canPlay('chutney_drizzle', 110)) return;
    const v = this.cooldowns.nextVariant('chutney_drizzle', 3);
    const pitch = [0.97, 1.0, 1.04][v]!;

    // Glossy thick tamarind chutney ribbon sweep
    this.playFilteredNoise({
      durationSec: isExtra ? 0.19 : 0.15,
      filterType: 'bandpass',
      frequency: 1080 * pitch,
      q: 3.1,
      volume: 0.085,
    });
    this.playShapedTone({
      startFreq: 420 * pitch,
      endFreq: 580 * pitch,
      durationSec: 0.095,
      type: 'sine',
      volume: 0.07,
      delaySec: 0.02,
    });
    this.playShapedTone({
      startFreq: 540 * pitch,
      endFreq: 690 * pitch,
      durationSec: 0.085,
      type: 'triangle',
      volume: 0.06,
      delaySec: 0.09,
    });
  }

  public playSevSprinkle(): void {
    if (!this.cooldowns.canPlay('sev_sprinkle', 95)) return;
    const v = this.cooldowns.nextVariant('sev_sprinkle', 3);
    const pitch = [0.96, 1.0, 1.06][v]!;

    // Crisp dry golden sev noodle scatter cascade
    this.playFilteredNoise({
      durationSec: 0.07,
      filterType: 'bandpass',
      frequency: 4100 * pitch,
      q: 1.9,
      volume: 0.1,
    });
    this.playFilteredNoise({
      durationSec: 0.065,
      filterType: 'highpass',
      frequency: 4800 * pitch,
      q: 1.2,
      volume: 0.085,
      delaySec: 0.042,
    });
    this.playFilteredNoise({
      durationSec: 0.055,
      filterType: 'bandpass',
      frequency: 3600 * pitch,
      q: 2.2,
      volume: 0.075,
      delaySec: 0.085,
    });
  }

  public playCucumberScatter(): void {
    if (!this.cooldowns.canPlay('cucumber_scatter', 95)) return;
    const v = this.cooldowns.nextVariant('cucumber_scatter', 3);
    const pitch = [0.95, 1.0, 1.05][v]!;

    // Crisp cool diced cucumber patter
    this.playShapedTone({
      startFreq: 780 * pitch,
      endFreq: 640 * pitch,
      durationSec: 0.05,
      type: 'triangle',
      volume: 0.065,
    });
    this.playFilteredNoise({
      durationSec: 0.06,
      filterType: 'bandpass',
      frequency: 2950 * pitch,
      q: 2.4,
      volume: 0.085,
      delaySec: 0.025,
    });
    this.playShapedTone({
      startFreq: 880 * pitch,
      endFreq: 740 * pitch,
      durationSec: 0.048,
      type: 'sine',
      volume: 0.055,
      delaySec: 0.05,
    });
  }

  public playOrderReady(): void {
    if (!this.cooldowns.canPlay('order_ready', 600)) return;
    // Gentle warm two-note kitchen chime signifying the plate matches the full order
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 659.25,
      durationSec: 0.11,
      type: 'sine',
      volume: 0.065,
    });
    this.playShapedTone({
      startFreq: 880.0,
      endFreq: 880.0,
      durationSec: 0.16,
      type: 'triangle',
      volume: 0.065,
      delaySec: 0.075,
    });
  }

  public playTrashClear(): void {
    if (!this.cooldowns.canPlay('trash_clear', 90)) return;
    // Soft papery bin drop thud (replaces harsh sawtooth)
    this.playFilteredNoise({
      durationSec: 0.095,
      filterType: 'lowpass',
      frequency: 720,
      q: 1.1,
      volume: 0.11,
    });
    this.playShapedTone({
      startFreq: 240,
      endFreq: 145,
      durationSec: 0.105,
      type: 'triangle',
      volume: 0.075,
      delaySec: 0.015,
    });
  }

  // =========================================================================
  // SERVING, HANDOFF & OUTCOME SOUNDS
  // =========================================================================

  public playPlatePickup(): void {
    if (!this.cooldowns.canPlay('plate_pickup', 90)) return;
    this.playShapedTone({
      startFreq: 420,
      endFreq: 560,
      durationSec: 0.065,
      type: 'triangle',
      volume: 0.075,
    });
    this.playFilteredNoise({
      durationSec: 0.04,
      filterType: 'bandpass',
      frequency: 1600,
      q: 2.0,
      volume: 0.055,
    });
  }

  public playPlateSetDown(): void {
    if (!this.cooldowns.canPlay('plate_setdown', 90)) return;
    this.playShapedTone({
      startFreq: 310,
      endFreq: 215,
      durationSec: 0.08,
      type: 'triangle',
      volume: 0.085,
    });
    this.playFilteredNoise({
      durationSec: 0.042,
      filterType: 'bandpass',
      frequency: 1200,
      q: 1.8,
      volume: 0.065,
    });
  }

  public playPlateHandoff(): void {
    if (!this.cooldowns.canPlay('plate_handoff', 140)) return;
    this.playShapedTone({
      startFreq: 440,
      endFreq: 520,
      durationSec: 0.08,
      type: 'triangle',
      volume: 0.075,
    });
    this.playShapedTone({
      startFreq: 587.33,
      endFreq: 659.25,
      durationSec: 0.11,
      type: 'sine',
      volume: 0.07,
      delaySec: 0.05,
    });
  }

  public playServeComplete(isPerfect: boolean, hasTip = false): void {
    if (!this.cooldowns.canPlay('serve_complete', 240)) return;
    if (isPerfect) {
      // Warm ascending Bengali-cafe chime triad
      this.playShapedTone({
        startFreq: 523.25,
        endFreq: 523.25,
        durationSec: 0.12,
        type: 'triangle',
        volume: 0.09,
      });
      this.playShapedTone({
        startFreq: 659.25,
        endFreq: 659.25,
        durationSec: 0.13,
        type: 'triangle',
        volume: 0.09,
        delaySec: 0.075,
      });
      this.playShapedTone({
        startFreq: 783.99,
        endFreq: 783.99,
        durationSec: 0.2,
        type: 'triangle',
        volume: 0.095,
        delaySec: 0.15,
      });
      this.playShapedTone({
        startFreq: 1046.5,
        endFreq: 1046.5,
        durationSec: 0.22,
        type: 'sine',
        volume: 0.055,
        delaySec: 0.16,
      });
    } else {
      // Warm polite two-note completion cadence for 'good' partial match
      this.playShapedTone({
        startFreq: 440,
        endFreq: 440,
        durationSec: 0.1,
        type: 'triangle',
        volume: 0.08,
      });
      this.playShapedTone({
        startFreq: 554.37,
        endFreq: 554.37,
        durationSec: 0.15,
        type: 'sine',
        volume: 0.075,
        delaySec: 0.08,
      });
    }

    if (hasTip) {
      // Delicate coin clink landing in tip jar
      this.playShapedTone({
        startFreq: 1760,
        endFreq: 1920,
        durationSec: 0.07,
        type: 'sine',
        volume: 0.042,
        delaySec: isPerfect ? 0.24 : 0.16,
      });
      this.playShapedTone({
        startFreq: 2349,
        endFreq: 2349,
        durationSec: 0.09,
        type: 'sine',
        volume: 0.036,
        delaySec: isPerfect ? 0.28 : 0.2,
      });
    }
  }

  public playOrderDisappointed(): void {
    if (!this.cooldowns.canPlay('order_disappointed', 240)) return;
    // Gentle empathetic descending warm notes — informative, never harsh
    this.playShapedTone({
      startFreq: 370,
      endFreq: 345,
      durationSec: 0.12,
      type: 'triangle',
      volume: 0.075,
    });
    this.playShapedTone({
      startFreq: 295,
      endFreq: 265,
      durationSec: 0.17,
      type: 'sine',
      volume: 0.07,
      delaySec: 0.1,
    });
  }

  public playDoorChime(): void {
    if (!this.cooldowns.canPlay('door_chime', 250)) return;
    this.playShapedTone({
      startFreq: 740,
      endFreq: 740,
      durationSec: 0.1,
      type: 'sine',
      volume: 0.06,
    });
    this.playShapedTone({
      startFreq: 987.77,
      endFreq: 987.77,
      durationSec: 0.15,
      type: 'sine',
      volume: 0.055,
      delaySec: 0.07,
    });
  }

  public playShopOpen(): void {
    if (!this.cooldowns.canPlay('shop_open', 250)) return;
    this.playShapedTone({
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.1,
      type: 'triangle',
      volume: 0.07,
    });
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 659.25,
      durationSec: 0.11,
      type: 'triangle',
      volume: 0.07,
      delaySec: 0.07,
    });
    this.playShapedTone({
      startFreq: 783.99,
      endFreq: 783.99,
      durationSec: 0.16,
      type: 'sine',
      volume: 0.065,
      delaySec: 0.14,
    });
  }

  public playClosingBell(): void {
    if (!this.cooldowns.canPlay('closing_bell', 400)) return;
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 659.25,
      durationSec: 0.14,
      type: 'sine',
      volume: 0.065,
    });
    this.playShapedTone({
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.18,
      type: 'sine',
      volume: 0.06,
      delaySec: 0.12,
    });
    this.playShapedTone({
      startFreq: 392.0,
      endFreq: 392.0,
      durationSec: 0.24,
      type: 'triangle',
      volume: 0.055,
      delaySec: 0.24,
    });
  }

  public playReceiptPrint(): void {
    if (!this.cooldowns.canPlay('receipt_print', 250)) return;
    this.playFilteredNoise({
      durationSec: 0.04,
      filterType: 'bandpass',
      frequency: 2400,
      q: 1.5,
      volume: 0.05,
    });
    this.playShapedTone({
      startFreq: 640,
      endFreq: 640,
      durationSec: 0.04,
      type: 'triangle',
      volume: 0.045,
    });
    this.playShapedTone({
      startFreq: 720,
      endFreq: 720,
      durationSec: 0.04,
      type: 'triangle',
      volume: 0.045,
      delaySec: 0.05,
    });
    this.playShapedTone({
      startFreq: 587.33,
      endFreq: 587.33,
      durationSec: 0.11,
      type: 'sine',
      volume: 0.065,
      delaySec: 0.12,
    });
    this.playShapedTone({
      startFreq: 880,
      endFreq: 880,
      durationSec: 0.14,
      type: 'sine',
      volume: 0.06,
      delaySec: 0.2,
    });
  }

  public playGardenPlant(): void {
    if (!this.cooldowns.canPlay('garden_plant', 90)) return;
    // Soft earthy soil pat + fresh sprout pluck
    this.playFilteredNoise({
      durationSec: 0.08,
      filterType: 'lowpass',
      frequency: 640,
      q: 1.1,
      volume: 0.095,
    });
    this.playShapedTone({
      startFreq: 340,
      endFreq: 480,
      durationSec: 0.09,
      type: 'triangle',
      volume: 0.07,
      delaySec: 0.04,
    });
  }

  public playGardenHarvest(): void {
    if (!this.cooldowns.canPlay('garden_harvest', 120)) return;
    // Crisp leafy rustle + warm uplifting harvest chime
    this.playFilteredNoise({
      durationSec: 0.09,
      filterType: 'bandpass',
      frequency: 2700,
      q: 2.0,
      volume: 0.09,
    });
    this.playShapedTone({
      startFreq: 587.33,
      endFreq: 587.33,
      durationSec: 0.1,
      type: 'triangle',
      volume: 0.08,
      delaySec: 0.03,
    });
    this.playShapedTone({
      startFreq: 783.99,
      endFreq: 880,
      durationSec: 0.16,
      type: 'sine',
      volume: 0.08,
      delaySec: 0.1,
    });
  }

  public playGardenEnter(): void {
    if (!this.cooldowns.canPlay('garden_enter', 250)) return;
    // Gentle breeze rustle + soft courtyard wind-chime interval
    this.playFilteredNoise({
      durationSec: 0.16,
      filterType: 'bandpass',
      frequency: 1650,
      q: 1.4,
      volume: 0.055,
    });
    this.playShapedTone({
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.15,
      type: 'sine',
      volume: 0.042,
      delaySec: 0.04,
    });
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 659.25,
      durationSec: 0.18,
      type: 'sine',
      volume: 0.038,
      delaySec: 0.11,
    });
  }

  public playGardenSeedPacket(): void {
    if (!this.cooldowns.canPlay('garden_seed', 80)) return;
    // Soft kraft paper seed-packet rustle + gentle coin clink
    this.playFilteredNoise({
      durationSec: 0.075,
      filterType: 'bandpass',
      frequency: 3100,
      q: 2.2,
      volume: 0.075,
    });
    this.playShapedTone({
      startFreq: 660,
      endFreq: 784,
      durationSec: 0.085,
      type: 'triangle',
      volume: 0.055,
      delaySec: 0.03,
    });
  }

  public playGardenBuildBed(): void {
    if (!this.cooldowns.canPlay('garden_build', 180)) return;
    // Two warm timber knocks + uplifting wooden marimba chord
    this.playFilteredNoise({
      durationSec: 0.06,
      filterType: 'lowpass',
      frequency: 520,
      q: 1.4,
      volume: 0.12,
    });
    this.playShapedTone({
      startFreq: 196,
      endFreq: 148,
      durationSec: 0.07,
      type: 'triangle',
      volume: 0.1,
    });
    this.playShapedTone({
      startFreq: 240,
      endFreq: 185,
      durationSec: 0.075,
      type: 'triangle',
      volume: 0.095,
      delaySec: 0.11,
    });
    this.playShapedTone({
      startFreq: 440,
      endFreq: 587.33,
      durationSec: 0.16,
      type: 'sine',
      volume: 0.075,
      delaySec: 0.21,
    });
  }

  public playGardenRustle(): void {
    if (!this.cooldowns.canPlay('garden_rustle', 100)) return;
    this.playFilteredNoise({
      durationSec: 0.08,
      filterType: 'bandpass',
      frequency: 2400,
      q: 1.8,
      volume: 0.06,
    });
  }

  // =========================================================================
  // KITCHEN EQUIPMENT & CONTROLLED AUTOMATION SOUNDS (Task 015)
  // =========================================================================

  public playEquipmentPurchase(): void {
    if (!this.cooldowns.canPlay('equip_purchase', 180)) return;
    // Warm brass latch click + ascending artisan installation chord
    this.playShapedTone({
      startFreq: 392,
      endFreq: 440,
      durationSec: 0.075,
      type: 'triangle',
      volume: 0.085,
    });
    this.playShapedTone({
      startFreq: 523.25,
      endFreq: 523.25,
      durationSec: 0.11,
      type: 'triangle',
      volume: 0.085,
      delaySec: 0.065,
    });
    this.playShapedTone({
      startFreq: 659.25,
      endFreq: 783.99,
      durationSec: 0.18,
      type: 'sine',
      volume: 0.08,
      delaySec: 0.13,
    });
  }

  public playShellRackStage(count = 2): void {
    if (!this.cooldowns.canPlay('shell_rack_stage', 100)) return;
    const taps = Math.max(1, Math.min(4, count));
    for (let i = 0; i < taps; i += 1) {
      const delay = i * 0.038;
      const pitch = 0.94 + i * 0.05;
      this.playFilteredNoise({
        durationSec: 0.04,
        filterType: 'bandpass',
        frequency: 2650 * pitch,
        q: 2.3,
        volume: 0.085,
        delaySec: delay,
      });
      this.playShapedTone({
        startFreq: 640 * pitch,
        endFreq: 480 * pitch,
        durationSec: 0.05,
        type: 'triangle',
        volume: 0.065,
        delaySec: delay,
      });
    }
  }

  public playFillingMachineDispense(count = 2): void {
    if (!this.cooldowns.canPlay('fill_machine', 110)) return;
    // Brass hopper lever press + crisp rhythmic portioning puffs
    this.playShapedTone({
      startFreq: 240,
      endFreq: 340,
      durationSec: 0.08,
      type: 'triangle',
      volume: 0.09,
    });
    const puffs = Math.max(1, Math.min(3, count));
    for (let i = 0; i < puffs; i += 1) {
      const delay = 0.045 + i * 0.05;
      this.playFilteredNoise({
        durationSec: 0.055,
        filterType: 'bandpass',
        frequency: 980 + i * 110,
        q: 1.9,
        volume: 0.085,
        delaySec: delay,
      });
      this.playShapedTone({
        startFreq: 330 + i * 45,
        endFreq: 460 + i * 45,
        durationSec: 0.06,
        type: 'sine',
        volume: 0.07,
        delaySec: delay,
      });
    }
  }

  public playTokDispenserPour(isExtra = false): void {
    if (!this.cooldowns.canPlay('tok_dispenser', 120)) return;
    // Crisp brass valve click followed by metered tamarind tok stream
    this.playShapedTone({
      startFreq: 860,
      endFreq: 640,
      durationSec: 0.04,
      type: 'triangle',
      volume: 0.065,
    });
    this.playTokPour(isExtra);
  }

  public playDoiChillerDispense(isExtra = false): void {
    if (!this.cooldowns.canPlay('doi_chiller', 120)) return;
    // Cool ceramic-brass lever click + velvety chilled yogurt dispense
    this.playShapedTone({
      startFreq: 720,
      endFreq: 540,
      durationSec: 0.045,
      type: 'sine',
      volume: 0.06,
    });
    this.playDoiSpoon(isExtra);
  }

  public playGarnishBoardBatch(garnish?: GarnishType): void {
    if (!this.cooldowns.canPlay('garnish_board', 100)) return;
    // Wooden prep-board tap + brisk sprinkle burst
    this.playShapedTone({
      startFreq: 360,
      endFreq: 280,
      durationSec: 0.045,
      type: 'triangle',
      volume: 0.065,
    });
    this.playGarnishSprinkle(garnish, false);
  }

  // =========================================================================
  // LOW-LEVEL WEB AUDIO SYNTHESIS PRIMITIVES
  // =========================================================================

  private ensureMusicBus(ctx: AudioContext): GainNode | null {
    if (!this.musicGainNode) {
      try {
        this.musicGainNode = ctx.createGain();
        this.musicGainNode.gain.setValueAtTime(
          getEffectiveMusicGain(this.settings) * 0.045,
          ctx.currentTime,
        );
        this.musicGainNode.connect(ctx.destination);
      } catch {
        return null;
      }
    }
    return this.musicGainNode;
  }

  private ensureSfxBus(ctx: AudioContext): GainNode | null {
    if (!this.sfxBusNode) {
      try {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(1.0, ctx.currentTime);
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-12, ctx.currentTime);
          compressor.knee.setValueAtTime(18, ctx.currentTime);
          compressor.ratio.setValueAtTime(6, ctx.currentTime);
          compressor.attack.setValueAtTime(0.004, ctx.currentTime);
          compressor.release.setValueAtTime(0.09, ctx.currentTime);
          gain.connect(compressor);
          compressor.connect(ctx.destination);
        } else {
          gain.connect(ctx.destination);
        }
        this.sfxBusNode = gain;
      } catch {
        return null;
      }
    }
    return this.sfxBusNode;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    try {
      const length = Math.floor(ctx.sampleRate * 0.45);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Warm slightly smoothed noise for natural organic food textures
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = last * 0.25 + white * 0.75;
        data[i] = last;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private getContext(allowResume = true): AudioContext | null {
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

    if (allowResume && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }

    return this.context;
  }

  private playShapedTone(opts: {
    startFreq: number;
    endFreq: number;
    durationSec: number;
    type: OscillatorType;
    volume: number;
    delaySec?: number;
  }): void {
    const sfxScale = getEffectiveSfxGain(this.settings);
    if (sfxScale <= 0.001) return;

    const ctx = this.getContext(true);
    if (!ctx) return;
    const bus = this.ensureSfxBus(ctx);
    if (!bus) return;

    const scaledVolume = Math.max(0.001, Math.min(0.32, opts.volume * sfxScale));
    const delaySec = opts.delaySec ?? 0;

    try {
      const startTime = ctx.currentTime + delaySec;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = opts.type;
      oscillator.frequency.setValueAtTime(
        Math.max(40, opts.startFreq),
        startTime,
      );
      if (Math.abs(opts.endFreq - opts.startFreq) > 1) {
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(40, opts.endFreq),
          startTime + opts.durationSec,
        );
      }

      const attack = Math.min(0.012, opts.durationSec * 0.25);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(scaledVolume, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + opts.durationSec,
      );

      oscillator.connect(gain);
      gain.connect(bus);

      oscillator.start(startTime);
      oscillator.stop(startTime + opts.durationSec + 0.02);
    } catch {
      // Ignore audio errors in headless or restricted environments
    }
  }

  private playFilteredNoise(opts: {
    durationSec: number;
    filterType: BiquadFilterType;
    frequency: number;
    q: number;
    volume: number;
    delaySec?: number;
  }): void {
    const sfxScale = getEffectiveSfxGain(this.settings);
    if (sfxScale <= 0.001) return;

    const ctx = this.getContext(true);
    if (!ctx) return;
    const bus = this.ensureSfxBus(ctx);
    const buffer = this.ensureNoiseBuffer(ctx);
    if (!bus || !buffer) return;

    const scaledVolume = Math.max(0.001, Math.min(0.32, opts.volume * sfxScale));
    const delaySec = opts.delaySec ?? 0;

    try {
      const startTime = ctx.currentTime + delaySec;
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      filter.frequency.setValueAtTime(opts.frequency, startTime);
      filter.Q.setValueAtTime(opts.q, startTime);

      const gain = ctx.createGain();
      const attack = Math.min(0.008, opts.durationSec * 0.2);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(scaledVolume, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + opts.durationSec,
      );

      source.connect(filter);
      filter.connect(gain);
      gain.connect(bus);

      // Slight random offset into cached noise buffer for natural variation
      const maxOffset = Math.max(0, buffer.duration - opts.durationSec - 0.02);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      source.start(startTime, offset, opts.durationSec + 0.015);
    } catch {
      // Ignore audio errors in headless or restricted environments
    }
  }
}

export const uiSound = new UiSoundPlayer();
