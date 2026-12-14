import Phaser from 'phaser';
import { COLORS, FONTS } from '../constants';

export type ActionButtonVariant = 'primary' | 'secondary';

export interface ActionButtonOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  variant?: ActionButtonVariant;
  fontSize?: string;
  addToScene?: boolean;
  onClick: () => void;
}

interface PaletteStyle {
  idle: number;
  hover: number;
  pressed: number;
  disabled: number;
  highlight: number;
  textColor: string;
}

const VARIANT_STYLES: Record<ActionButtonVariant, PaletteStyle> = {
  primary: {
    idle: COLORS.GREEN_PRIMARY,
    hover: COLORS.GREEN_HOVER,
    pressed: COLORS.GREEN_PRESSED,
    disabled: 0x8d9b92,
    highlight: 0x35966b,
    textColor: COLORS.CREAM_TEXT_HEX,
  },
  secondary: {
    idle: COLORS.PAPER,
    hover: 0xfff3dc,
    pressed: COLORS.PAPER_SHADE,
    disabled: 0xd9cfbe,
    highlight: 0xffffff,
    textColor: COLORS.INK_HEX,
  },
};

export class ActionButton extends Phaser.GameObjects.Container {
  private readonly buttonWidth: number;
  private readonly buttonHeight: number;
  private readonly bgGraphics: Phaser.GameObjects.Graphics;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly hitZone: Phaser.GameObjects.Zone;
  private readonly onClickHandler: () => void;

  private variant: ActionButtonVariant;
  private enabled = true;
  private isHovered = false;
  private isPointerDown = false;

  public constructor(scene: Phaser.Scene, options: ActionButtonOptions) {
    super(scene, options.x, options.y);

    this.buttonWidth = options.width;
    this.buttonHeight = options.height;
    this.variant = options.variant ?? 'primary';
    this.onClickHandler = options.onClick;

    this.bgGraphics = scene.add.graphics();
    this.labelText = scene.add
      .text(0, -1, options.label, {
        fontFamily: FONTS.UI,
        fontSize: options.fontSize ?? '19px',
        fontStyle: 'bold',
        color: VARIANT_STYLES[this.variant].textColor,
      })
      .setOrigin(0.5);

    this.hitZone = scene.add
      .zone(0, 0, this.buttonWidth, this.buttonHeight)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.add([this.bgGraphics, this.labelText, this.hitZone]);
    this.setSize(this.buttonWidth, this.buttonHeight);

    this.drawButton('idle');
    this.bindPointerEvents();

    if (options.addToScene !== false) {
      scene.add.existing(this);
    }
  }

  public setLabel(label: string): this {
    this.labelText.setText(label);
    return this;
  }

  public setVariant(variant: ActionButtonVariant): this {
    this.variant = variant;
    this.labelText.setColor(VARIANT_STYLES[variant].textColor);
    this.drawButton(this.getVisualState());
    return this;
  }

  public setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!enabled) {
      this.isHovered = false;
      this.isPointerDown = false;
      this.setScale(1);
    }
    if (this.hitZone.input) {
      this.hitZone.input.cursor = enabled ? 'pointer' : 'default';
    }
    this.drawButton(this.getVisualState());
    return this;
  }

  private getVisualState(): 'idle' | 'hover' | 'pressed' | 'disabled' {
    if (!this.enabled) {
      return 'disabled';
    }
    if (this.isPointerDown) {
      return 'pressed';
    }
    if (this.isHovered) {
      return 'hover';
    }
    return 'idle';
  }

  private bindPointerEvents(): void {
    this.hitZone.on('pointerover', () => {
      if (!this.enabled) return;
      this.isHovered = true;
      this.drawButton(this.getVisualState());
      this.animateScale(1.025);
    });

    this.hitZone.on('pointerout', () => {
      this.isHovered = false;
      this.isPointerDown = false;
      this.drawButton(this.getVisualState());
      this.animateScale(1);
    });

    this.hitZone.on('pointerdown', () => {
      if (!this.enabled) return;
      this.isPointerDown = true;
      this.drawButton('pressed');
      this.animateScale(0.96);
    });

    this.hitZone.on('pointerup', () => {
      if (!this.enabled || !this.isPointerDown) return;
      this.isPointerDown = false;
      this.drawButton(this.getVisualState());
      this.animateScale(this.isHovered ? 1.025 : 1);
      this.onClickHandler();
    });
  }

  private animateScale(targetScale: number): void {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scaleX: targetScale,
      scaleY: targetScale,
      duration: 95,
      ease: 'Cubic.easeOut',
    });
  }

  private drawButton(state: 'idle' | 'hover' | 'pressed' | 'disabled'): void {
    const palette = VARIANT_STYLES[this.variant];
    const fill = palette[state];
    const halfW = this.buttonWidth / 2;
    const halfH = this.buttonHeight / 2;
    const radius = 12;
    const pressOffsetY = state === 'pressed' ? 2 : 0;

    this.bgGraphics.clear();

    // Tactile bottom shadow
    if (state !== 'pressed') {
      this.bgGraphics.fillStyle(COLORS.INK, 0.28);
      this.bgGraphics.fillRoundedRect(-halfW, -halfH + 4, this.buttonWidth, this.buttonHeight, radius);
    }

    // Main body
    this.bgGraphics.fillStyle(fill, 1);
    this.bgGraphics.fillRoundedRect(
      -halfW,
      -halfH + pressOffsetY,
      this.buttonWidth,
      this.buttonHeight,
      radius,
    );

    // Subtle upper sheen
    this.bgGraphics.fillStyle(palette.highlight, state === 'disabled' ? 0.12 : 0.24);
    this.bgGraphics.fillRoundedRect(
      -halfW + 4,
      -halfH + 3 + pressOffsetY,
      this.buttonWidth - 8,
      Math.max(10, this.buttonHeight * 0.32),
      Math.max(4, radius - 4),
    );

    // Crisp hand-drawn ink border
    this.bgGraphics.lineStyle(3, COLORS.INK, 1);
    this.bgGraphics.strokeRoundedRect(
      -halfW,
      -halfH + pressOffsetY,
      this.buttonWidth,
      this.buttonHeight,
      radius,
    );

    this.labelText.setY(-1 + pressOffsetY);
  }
}
