import Phaser from 'phaser';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import { formatTaka } from '../day/economy';
import {
  exportSaveDataJson,
  loadSavedProgress,
  validateAndImportSaveJson,
} from '../state/saveStorage';
import {
  saveStandaloneSettings,
  type UserSettings,
} from '../state/userSettings';
import { uiSound } from '../utils/audio';
import {
  applyScreenPinnedScrollFactor,
  computeSliderRatioFromScreenX,
  createScreenPinnedContainer,
  getScreenPinnedPointerX,
} from '../utils/screenOverlay';

export type SettingsTabId = 'audio' | 'gameplay' | 'controls' | 'data' | 'about';

export interface SettingsOverlayCallbacks {
  readonly onBack: () => void;
  readonly onSettingsChanged: (next: UserSettings) => void;
  readonly onManualSave: () => boolean;
  readonly onImportApplied: () => void;
  readonly onResetProgress: () => void;
}

const SETTINGS_TABS: readonly { readonly id: SettingsTabId; readonly label: string }[] = [
  { id: 'audio', label: 'Audio' },
  { id: 'gameplay', label: 'Display & Play' },
  { id: 'controls', label: 'Controls' },
  { id: 'data', label: 'Save & Data' },
  { id: 'about', label: 'About' },
];

const GAME_VERSION = 'v0.1.0';

/**
 * Illustrated tabbed Settings overlay for Good Fuchka, Great Fuchka.
 * Returning from Settings always returns cleanly to the Pause Menu (never auto-resuming).
 */
export class SettingsOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: SettingsOverlayCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly tabBarContainer: Phaser.GameObjects.Container;
  private readonly bodyContainer: Phaser.GameObjects.Container;
  private readonly statusBannerText: Phaser.GameObjects.Text;

  private isOpen = false;
  private activeTab: SettingsTabId = 'audio';
  private settings: UserSettings;
  private statusMessage = '';
  private confirmingReset = false;
  private activeSliderCleanup?: () => void;

  public constructor(
    scene: Phaser.Scene,
    initialSettings: UserSettings,
    callbacks: SettingsOverlayCallbacks,
    backButtonLabel = '← Back to Pause',
  ) {
    this.scene = scene;
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.root = createScreenPinnedContainer(scene, 190, false);

    const veil = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x180d1e,
        0.58,
      )
      .setInteractive();

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const w = 780;
    const h = 544;

    const frame = scene.add.graphics();
    frame.fillStyle(0x140a1a, 0.4);
    frame.fillRoundedRect(cx - w / 2 + 4, cy - h / 2 + 7, w, h, 20);
    frame.fillStyle(0xfffaf0, 1);
    frame.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);
    frame.fillStyle(0x733f3b, 1);
    frame.fillRoundedRect(cx - w / 2 + 14, cy - h / 2 + 14, w - 28, 56, 12);
    frame.lineStyle(2.6, COLORS.PLUM_INK, 1);
    frame.strokeRoundedRect(cx - w / 2 + 14, cy - h / 2 + 14, w - 28, 56, 12);
    frame.lineStyle(3.6, COLORS.PLUM_INK, 1);
    frame.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 20);

    const headerTitle = scene.add
      .text(cx, cy - h / 2 + 42, 'SETTINGS', {
        fontFamily: FONTS.TITLE,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        stroke: COLORS.PLUM_INK_HEX,
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.tabBarContainer = scene.add.container(0, 0);
    this.bodyContainer = scene.add.container(0, 0);

    this.statusBannerText = scene.add
      .text(cx - 120, cy + h / 2 - 36, '', {
        fontFamily: FONTS.UI,
        fontSize: '13.5px',
        fontStyle: '700',
        color: '#4A8443',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const backBtn = this.createActionButton(
      cx + w / 2 - 110,
      cy + h / 2 - 38,
      176,
      44,
      backButtonLabel,
      0xf4e8dc,
      0xd6c1ae,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playTap();
        this.hide();
        this.callbacks.onBack();
      },
    );

    this.root.add([
      veil,
      frame,
      headerTitle,
      this.tabBarContainer,
      this.bodyContainer,
      this.statusBannerText,
      backBtn,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public show(currentSettings: UserSettings, initialTab: SettingsTabId = 'audio'): void {
    this.settings = currentSettings;
    this.activeTab = initialTab;
    this.statusMessage = '';
    this.confirmingReset = false;
    this.isOpen = true;
    this.render();
    this.root.setVisible(true);
  }

  public hide(): void {
    this.cleanupActiveSlider();
    this.isOpen = false;
    this.confirmingReset = false;
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public destroy(): void {
    this.cleanupActiveSlider();
    this.root.destroy(true);
  }

  private cleanupActiveSlider(): void {
    if (this.activeSliderCleanup) {
      const cleanup = this.activeSliderCleanup;
      this.activeSliderCleanup = undefined;
      cleanup();
    }
  }

  private applySettingsPatch(
    patch: Partial<UserSettings>,
    feedback?: string,
    rerender = true,
  ): void {
    this.settings = {
      ...this.settings,
      ...patch,
      soundEnabled: !(patch.muted ?? this.settings.muted),
    };
    saveStandaloneSettings(this.settings);
    uiSound.applySettings(this.settings);
    this.callbacks.onSettingsChanged(this.settings);
    if (feedback !== undefined) {
      this.statusMessage = feedback;
      this.statusBannerText.setText(this.statusMessage);
    }
    if (rerender) {
      this.render();
    }
  }

  private updateSettings(patch: Partial<UserSettings>, feedback?: string): void {
    this.applySettingsPatch(patch, feedback, true);
  }

  private render(): void {
    this.cleanupActiveSlider();
    this.statusBannerText.setText(this.statusMessage);
    this.renderTabs();
    this.bodyContainer.removeAll(true);

    switch (this.activeTab) {
      case 'audio':
        this.renderAudioTab();
        break;
      case 'gameplay':
        this.renderDisplayAndGameplayTab();
        break;
      case 'controls':
        this.renderControlsTab();
        break;
      case 'data':
        this.renderDataTab();
        break;
      case 'about':
        this.renderAboutTab();
        break;
    }

    applyScreenPinnedScrollFactor(this.root);
  }

  private renderTabs(): void {
    this.tabBarContainer.removeAll(true);
    const y = 180;
    const totalW = 720;
    const gap = 8;
    const tabW = Math.floor((totalW - gap * (SETTINGS_TABS.length - 1)) / SETTINGS_TABS.length);
    const startX = GAME_WIDTH / 2 - totalW / 2;

    SETTINGS_TABS.forEach((tab, idx) => {
      const isActive = this.activeTab === tab.id;
      const x = startX + idx * (tabW + gap) + tabW / 2;
      const g = this.scene.add.graphics();
      g.fillStyle(isActive ? 0xf5ca69 : 0xefe1d1, 1);
      g.fillRoundedRect(-tabW / 2, -19, tabW, 38, 10);
      g.lineStyle(isActive ? 2.8 : 2, COLORS.PLUM_INK, 1);
      g.strokeRoundedRect(-tabW / 2, -19, tabW, 38, 10);

      const lbl = this.scene.add
        .text(0, 0, tab.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '14.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const hit = this.scene.add
        .zone(0, 0, tabW, 38)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hit.on('pointerup', () => {
        if (this.activeTab !== tab.id) {
          uiSound.playTap();
          this.activeTab = tab.id;
          this.confirmingReset = false;
          this.render();
        }
      });

      this.tabBarContainer.add(this.scene.add.container(x, y, [g, lbl, hit]));
    });
  }

  // =========================================================================
  // 1. AUDIO TAB (Master, Music, SFX independent sliders + Mute)
  // =========================================================================
  private renderAudioTab(): void {
    const leftX = 310;
    const mutedSuffix = this.settings.muted ? ' (Muted)' : '';

    this.renderVolumeSlider(
      leftX,
      244,
      'Master Volume',
      'Scales all game audio channels together',
      this.settings.masterVolume,
      (val) =>
        this.applySettingsPatch(
          { masterVolume: val },
          `Master: ${Math.round(val * 100)}%${mutedSuffix}`,
          false,
        ),
      false,
    );

    this.renderVolumeSlider(
      leftX,
      324,
      'Music Volume',
      'Cozy ambient cafe music (multiplied by Master)',
      this.settings.musicVolume,
      (val) =>
        this.applySettingsPatch(
          { musicVolume: val },
          `Music: ${Math.round(val * 100)}%${mutedSuffix}`,
          false,
        ),
      false,
    );

    this.renderVolumeSlider(
      leftX,
      404,
      'Sound Effects Volume',
      'Cooking, pouring, chimes & UI interactions',
      this.settings.sfxVolume,
      (val) =>
        this.applySettingsPatch(
          { sfxVolume: val },
          `SFX: ${Math.round(val * 100)}%${mutedSuffix}`,
          false,
        ),
      true,
    );

    const muteBtn = this.createActionButton(
      476,
      490,
      210,
      44,
      this.settings.muted ? 'Unmute All Audio' : 'Mute All Audio',
      this.settings.muted ? 0xe87d5b : 0xf4e8dc,
      this.settings.muted ? 0xc05536 : 0xd6c1ae,
      this.settings.muted ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
      () => {
        this.updateSettings(
          { muted: !this.settings.muted },
          !this.settings.muted ? 'Audio muted' : 'Audio unmuted',
        );
      },
    );

    const testBtn = this.createActionButton(
      732,
      490,
      210,
      44,
      'Test Sound Chime',
      0x9ec87d,
      0x719b54,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playOrderAccepted();
        this.statusMessage = this.settings.muted
          ? 'Audio is currently muted — click Unmute All Audio to hear chimes'
          : 'Played test chime at current SFX × Master level';
        this.statusBannerText.setText(this.statusMessage);
      },
    );

    this.bodyContainer.add([muteBtn, testBtn]);
  }

  private renderVolumeSlider(
    x: number,
    y: number,
    label: string,
    hint: string,
    initialValue: number,
    onChange: (nextVal: number) => void,
    playReleaseSample: boolean,
  ): void {
    const title = this.scene.add
      .text(x, y - 10, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const sub = this.scene.add
      .text(x, y + 12, hint, {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '600',
        color: '#7A5B5E',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const trackX = x + 310;
    const trackW = 280;
    const trackH = 14;
    const trackG = this.scene.add.graphics();
    let currentValue = initialValue;

    const pct = this.scene.add
      .text(trackX + trackW + 18, y, `${Math.round(currentValue * 100)}%`, {
        fontFamily: FONTS.TITLE,
        fontSize: '17px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const drawSlider = (val: number, active: boolean): void => {
      trackG.clear();
      trackG.fillStyle(0xe5d6c5, 1);
      trackG.fillRoundedRect(trackX, y - trackH / 2, trackW, trackH, 7);

      const fillW = val > 0 ? Math.max(10, trackW * val) : 0;
      if (fillW > 0) {
        trackG.fillStyle(this.settings.muted ? 0xb5a59b : 0x7cb25a, 1);
        trackG.fillRoundedRect(trackX, y - trackH / 2, fillW, trackH, 7);
      }

      trackG.lineStyle(2, COLORS.PLUM_INK, 1);
      trackG.strokeRoundedRect(trackX, y - trackH / 2, trackW, trackH, 7);

      const knobX = trackX + trackW * val;
      if (active) {
        trackG.fillStyle(0xf5ca69, 0.45);
        trackG.fillCircle(knobX, y, 18);
      }
      trackG.fillStyle(active ? 0xfff3d4 : 0xfffaf0, 1);
      trackG.fillCircle(knobX, y, active ? 14 : 13);
      trackG.lineStyle(2.6, COLORS.PLUM_INK, 1);
      trackG.strokeCircle(knobX, y, active ? 14 : 13);

      pct.setText(`${Math.round(val * 100)}%`);
    };

    drawSlider(currentValue, false);

    const hitPaddingX = 18;
    const hit = this.scene.add
      .zone(trackX + trackW / 2, y, trackW + hitPaddingX * 2, 44)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const updateFromPointer = (pointer: Phaser.Input.Pointer, active: boolean): void => {
      const screenX = getScreenPinnedPointerX(this.scene.cameras.main, pointer);
      const nextVal = computeSliderRatioFromScreenX(screenX, trackX, trackW, 100);
      if (nextVal !== currentValue) {
        currentValue = nextVal;
        onChange(nextVal);
      }
      drawSlider(currentValue, active);
    };

    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.cleanupActiveSlider();
      updateFromPointer(pointer, true);

      const onMove = (movePtr: Phaser.Input.Pointer): void => {
        if (!this.isOpen) {
          this.cleanupActiveSlider();
          return;
        }
        if (!movePtr.isDown) {
          finishDrag();
          return;
        }
        updateFromPointer(movePtr, true);
      };

      const finishDrag = (): void => {
        if (this.activeSliderCleanup) {
          const fn = this.activeSliderCleanup;
          this.activeSliderCleanup = undefined;
          fn();
        }
        if (trackG.scene) {
          drawSlider(currentValue, false);
        }
        if (playReleaseSample && !this.settings.muted) {
          uiSound.playTap();
        }
      };

      this.activeSliderCleanup = () => {
        this.scene.input.off('pointermove', onMove);
        this.scene.input.off('pointerup', finishDrag);
        this.scene.input.off('pointerupoutside', finishDrag);
        this.scene.input.off('gameout', finishDrag);
      };

      this.scene.input.on('pointermove', onMove);
      this.scene.input.on('pointerup', finishDrag);
      this.scene.input.on('pointerupoutside', finishDrag);
      this.scene.input.on('gameout', finishDrag);
    });

    this.bodyContainer.add([title, sub, trackG, pct, hit]);
  }

  // =========================================================================
  // 2. DISPLAY, GAMEPLAY & ACCESSIBILITY TAB
  // =========================================================================
  private renderDisplayAndGameplayTab(): void {
    const isFullscreen =
      typeof document !== 'undefined' && Boolean(document.fullscreenElement);

    const rows: readonly {
      label: string;
      desc: string;
      active: boolean;
      btnOn: string;
      btnOff: string;
      onToggle: () => void;
    }[] = [
      {
        label: 'Fullscreen Mode',
        desc: 'Expand the restaurant to fill your screen (where supported by browser)',
        active: isFullscreen,
        btnOn: 'Exit Fullscreen',
        btnOff: 'Enter Fullscreen',
        onToggle: () => this.toggleFullscreen(),
      },
      {
        label: 'Tutorial & Prep Hints',
        desc: 'Show gentle ingredient & assembly guidance hints during service',
        active: this.settings.tutorialHints,
        btnOn: 'On',
        btnOff: 'Off',
        onToggle: () =>
          this.updateSettings(
            { tutorialHints: !this.settings.tutorialHints },
            `Tutorial hints ${!this.settings.tutorialHints ? 'enabled' : 'hidden'}`,
          ),
      },
      {
        label: 'Early Close Confirmation',
        desc: 'Ask before ending a shift early from the Pause Menu',
        active: this.settings.confirmEarlyClose,
        btnOn: 'On',
        btnOff: 'Off',
        onToggle: () =>
          this.updateSettings(
            { confirmEarlyClose: !this.settings.confirmEarlyClose },
            `Early close confirmation ${!this.settings.confirmEarlyClose ? 'enabled' : 'disabled'}`,
          ),
      },
      {
        label: 'Reduced Motion',
        desc: 'Simplify nonessential animations & speed up camera transitions',
        active: this.settings.reducedMotion,
        btnOn: 'On',
        btnOff: 'Off',
        onToggle: () =>
          this.updateSettings(
            { reducedMotion: !this.settings.reducedMotion },
            `Reduced motion ${!this.settings.reducedMotion ? 'enabled' : 'disabled'}`,
          ),
      },
      {
        label: 'High-Contrast Readable Text',
        desc: 'Emphasize key HUD & dialogue contrast for easier reading',
        active: this.settings.readableText,
        btnOn: 'On',
        btnOff: 'Off',
        onToggle: () =>
          this.updateSettings(
            { readableText: !this.settings.readableText },
            `Readable text ${!this.settings.readableText ? 'enabled' : 'standard'}`,
          ),
      },
    ];

    rows.forEach((row, idx) => {
      const y = 236 + idx * 60;
      const lbl = this.scene.add
        .text(308, y - 9, row.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '17px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);
      const sub = this.scene.add
        .text(308, y + 11, row.desc, {
          fontFamily: FONTS.UI,
          fontSize: '12px',
          fontStyle: '600',
          color: '#7A5B5E',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const btn = this.createActionButton(
        894,
        y,
        156,
        38,
        row.active ? row.btnOn : row.btnOff,
        row.active ? 0x9ec87d : 0xefe1d1,
        row.active ? 0x719b54 : 0xd3beaa,
        COLORS.PLUM_INK_HEX,
        () => {
          uiSound.playTap();
          row.onToggle();
        },
      );

      this.bodyContainer.add([lbl, sub, btn]);
    });
  }

  private toggleFullscreen(): void {
    if (typeof document === 'undefined') {
      this.statusMessage = 'Fullscreen is unavailable in this environment.';
      this.render();
      return;
    }
    const doc = document;
    if (doc.fullscreenElement) {
      void doc.exitFullscreen?.().then(
        () => {
          this.statusMessage = 'Exited fullscreen mode.';
          this.render();
        },
        () => {
          this.statusMessage = 'Browser blocked exiting fullscreen.';
          this.render();
        },
      );
    } else if (doc.documentElement.requestFullscreen) {
      void doc.documentElement.requestFullscreen().then(
        () => {
          this.statusMessage = 'Entered fullscreen mode.';
          this.render();
        },
        () => {
          this.statusMessage = 'Fullscreen request blocked by browser policy.';
          this.render();
        },
      );
    } else {
      this.statusMessage = 'Fullscreen is not supported on this browser.';
      this.render();
    }
  }

  // =========================================================================
  // 3. CONTROLS TAB (Real Desktop & Touch Controls)
  // =========================================================================
  private renderControlsTab(): void {
    const sections = [
      {
        title: 'Desktop (Mouse & Keyboard)',
        lines: [
          '• Esc or P — Pause / Resume the restaurant shift',
          '• Click "Okay" / "What?" — Accept or clarify customer orders',
          '• Drag or Tap ingredients — Place shells, crack, scoop filling, garnish & pour tok',
          '• Click "Serve" & drag plate to customer — Complete handoff',
        ],
      },
      {
        title: 'Touch & Mobile',
        lines: [
          '• Tap the top-right Pause button (||) — Open Pause & Settings anytime',
          '• Tap or drag ingredient containers directly onto the fuchka plate',
          '• Tap shells to crack them open before scooping Aloo & Chola filling',
          '• Switching browser tabs automatically pauses & saves your shift',
        ],
      },
    ];

    sections.forEach((sec, idx) => {
      const y = 230 + idx * 144;
      const box = this.scene.add.graphics();
      box.fillStyle(0xf5eadb, 1);
      box.fillRoundedRect(306, y, 668, 126, 12);
      box.lineStyle(2, COLORS.PLUM_INK, 0.7);
      box.strokeRoundedRect(306, y, 668, 126, 12);

      const h = this.scene.add
        .text(326, y + 22, sec.title, {
          fontFamily: FONTS.TITLE,
          fontSize: '18px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const body = this.scene.add
        .text(326, y + 42, sec.lines.join('\n'), {
          fontFamily: FONTS.UI,
          fontSize: '13.5px',
          fontStyle: '600',
          color: '#5C4042',
          lineSpacing: 5,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0);

      this.bodyContainer.add([box, h, body]);
    });
  }

  // =========================================================================
  // 4. DATA & SAVE MANAGEMENT TAB (Save, Export, Import, Reset)
  // =========================================================================
  private renderDataTab(): void {
    const saved = loadSavedProgress();
    const hasShift = Boolean(saved.activeShiftSnapshot);

    const statusBox = this.scene.add.graphics();
    statusBox.fillStyle(0xf5eadb, 1);
    statusBox.fillRoundedRect(306, 224, 668, 92, 12);
    statusBox.lineStyle(2.2, COLORS.PLUM_INK, 0.8);
    statusBox.strokeRoundedRect(306, 224, 668, 92, 12);

    const statusHeading = this.scene.add
      .text(326, 248, 'CURRENT LOCAL SAVE STATUS', {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#7A514E',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const statusDetails = this.scene.add
      .text(
        326,
        282,
        `Day ${saved.dayNumber} · Balance ${formatTaka(saved.money)} · Orders Completed: ${saved.totalOrdersCompleted} · ${
          hasShift ? 'Unfinished Shift Saved ✓' : 'Between Shifts'
        }`,
        {
          fontFamily: FONTS.UI,
          fontSize: '14.5px',
          fontStyle: '700',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);

    this.bodyContainer.add([statusBox, statusHeading, statusDetails]);

    const saveNowBtn = this.createActionButton(
      416,
      366,
      204,
      46,
      'Save Shift Now',
      0x9ec87d,
      0x719b54,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playTap();
        const ok = this.callbacks.onManualSave();
        this.statusMessage = ok
          ? 'Shift & progress saved safely!'
          : 'Could not save to browser storage.';
        this.render();
      },
    );

    const exportBtn = this.createActionButton(
      640,
      366,
      204,
      46,
      'Export Save (.json)',
      0xf5ca69,
      0xd19c36,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playTap();
        this.triggerSaveExport();
      },
    );

    const importBtn = this.createActionButton(
      864,
      366,
      204,
      46,
      'Import Save (.json)',
      0xf4e8dc,
      0xd6c1ae,
      COLORS.PLUM_INK_HEX,
      () => {
        uiSound.playTap();
        this.triggerSaveImport();
      },
    );

    this.bodyContainer.add([saveNowBtn, exportBtn, importBtn]);

    if (!this.confirmingReset) {
      const resetBtn = this.createActionButton(
        640,
        452,
        240,
        46,
        'Reset All Progress…',
        0xe87d5b,
        0xc05536,
        '#FFFDF7',
        () => {
          uiSound.playTap();
          this.confirmingReset = true;
          this.render();
        },
      );
      this.bodyContainer.add(resetBtn);
    } else {
      const warn = this.scene.add
        .text(
          640,
          426,
          'Reset all restaurant progress back to Day 1? This cannot be undone.',
          {
            fontFamily: FONTS.UI,
            fontSize: '14px',
            fontStyle: '800',
            color: '#B8453E',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);

      const cancelReset = this.createActionButton(
        526,
        468,
        180,
        42,
        'Cancel',
        0xf4e8dc,
        0xd6c1ae,
        COLORS.PLUM_INK_HEX,
        () => {
          uiSound.playTap();
          this.confirmingReset = false;
          this.render();
        },
      );

      const confirmReset = this.createActionButton(
        754,
        468,
        200,
        42,
        'Yes, Reset Save',
        0xd94e43,
        0xa8362d,
        '#FFFDF7',
        () => {
          uiSound.playTap();
          this.confirmingReset = false;
          this.hide();
          this.callbacks.onResetProgress();
        },
      );

      this.bodyContainer.add([warn, cancelReset, confirmReset]);
    }
  }

  private triggerSaveExport(): void {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') {
      this.statusMessage = 'Export is unavailable in this environment.';
      this.render();
      return;
    }
    try {
      this.callbacks.onManualSave();
      const json = exportSaveDataJson();
      const saved = loadSavedProgress();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `good-fuchka-save-day${saved.dayNumber}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.statusMessage = `Exported good-fuchka-save-day${saved.dayNumber}.json`;
      this.render();
    } catch {
      this.statusMessage = 'Export failed — browser blocked download.';
      this.render();
    }
  }

  private triggerSaveImport(): void {
    if (typeof document === 'undefined') {
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        const res = validateAndImportSaveJson(text);
        this.statusMessage = res.message;
        if (res.ok) {
          this.callbacks.onImportApplied();
        }
        this.render();
      });
    };
    input.click();
  }

  // =========================================================================
  // 5. ABOUT TAB
  // =========================================================================
  private renderAboutTab(): void {
    const box = this.scene.add.graphics();
    box.fillStyle(0xf5eadb, 1);
    box.fillRoundedRect(306, 224, 668, 256, 14);
    box.lineStyle(2.2, COLORS.PLUM_INK, 0.8);
    box.strokeRoundedRect(306, 224, 668, 256, 14);

    const name = this.scene.add
      .text(640, 260, `Good Fuchka, Great Fuchka  (${GAME_VERSION})`, {
        fontFamily: FONTS.TITLE,
        fontSize: '23px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const aboutCopy = this.scene.add
      .text(
        640,
        356,
        [
          'A cozy 2D Bangladeshi fuchka restaurant simulator crafted with Phaser 4.3.0, TypeScript, and Vite.',
          '',
          'Credits: Hand-drawn Bengali cafe art direction, original recipe & patience systems,',
          'and procedural Web Audio soundscape.',
          '',
          'Need a break? Use "Save & Return Home" anytime to preserve your exact shift and plate.',
        ].join('\n'),
        {
          fontFamily: FONTS.UI,
          fontSize: '14.5px',
          fontStyle: '600',
          color: '#5C4042',
          align: 'center',
          wordWrap: { width: 610 },
          lineSpacing: 5,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.bodyContainer.add([box, name, aboutCopy]);
  }

  private createActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    face: number,
    bevel: number,
    textColor: string,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const hw = w / 2;
    const hh = h / 2;
    const bg = this.scene.add.graphics();
    const draw = (pressed: boolean): void => {
      const py = pressed ? 2 : 0;
      bg.clear();
      if (!pressed) {
        bg.fillStyle(COLORS.PLUM_INK, 0.16);
        bg.fillRoundedRect(-hw + 1, -hh + 3, w, h, 10);
      }
      bg.fillStyle(bevel, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h, 10);
      bg.fillStyle(face, 1);
      bg.fillRoundedRect(-hw, -hh + py, w, h - 4, 10);
      bg.lineStyle(2.4, COLORS.PLUM_INK, 1);
      bg.strokeRoundedRect(-hw, -hh + py, w, h, 10);
    };
    draw(false);

    const txt = this.scene.add
      .text(0, -1, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: textColor,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const hit = this.scene.add
      .zone(0, 0, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const container = this.scene.add.container(x, y, [bg, txt, hit]);
    let down = false;
    hit.on('pointerover', () => container.setScale(1.02));
    hit.on('pointerout', () => {
      down = false;
      container.setScale(1);
      draw(false);
      txt.setY(-1);
    });
    hit.on('pointerdown', () => {
      down = true;
      draw(true);
      txt.setY(1);
    });
    hit.on('pointerup', () => {
      if (!down) return;
      down = false;
      draw(false);
      txt.setY(-1);
      container.setScale(1);
      onClick();
    });

    return container;
  }
}
