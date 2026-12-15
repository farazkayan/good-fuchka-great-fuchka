import Phaser from 'phaser';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';

export interface DialogueBubbleOptions {
  x: number;
  y: number;
  speakerName: string;
  dialogue: string;
  primaryLabel: string;
  secondaryLabel?: string;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
}

export interface DialogueBubbleUpdate {
  speakerName: string;
  speakerBadge?: string;
  dialogue: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  enabled: boolean;
}

const BUBBLE_WIDTH = 760;
const BUBBLE_HEIGHT = 132;
const BUBBLE_RADIUS = 24;

const REPLY_BTN_WIDTH = 228;
const REPLY_BTN_HEIGHT = 58;
const REPLY_BTN_GAP = 24;
const REPLY_ROW_Y = BUBBLE_HEIGHT / 2 + 46;

type ReplyVariant = 'confirm' | 'clarify';

class SpeechReplyButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly hitZone: Phaser.GameObjects.Zone;
  private readonly variant: ReplyVariant;
  private readonly onClick: () => void;

  private enabled = true;
  private isHovered = false;
  private isPressed = false;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    variant: ReplyVariant,
    onClick: () => void,
  ) {
    super(scene, x, y);
    this.variant = variant;
    this.onClick = onClick;

    this.bg = scene.add.graphics();
    this.labelText = scene.add
      .text(0, -1, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '25px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.hitZone = scene.add
      .zone(0, 0, REPLY_BTN_WIDTH, REPLY_BTN_HEIGHT)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.add([this.bg, this.labelText, this.hitZone]);
    this.setSize(REPLY_BTN_WIDTH, REPLY_BTN_HEIGHT);

    this.redraw();
    this.bindEvents();
  }

  public setLabel(label: string): void {
    this.labelText.setText(label);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.isHovered = false;
      this.isPressed = false;
      this.setScale(1);
    }
    if (this.hitZone.input) {
      this.hitZone.input.cursor = enabled ? 'pointer' : 'default';
    }
    this.redraw();
  }

  private bindEvents(): void {
    this.hitZone.on('pointerover', () => {
      if (!this.enabled) return;
      this.isHovered = true;
      this.redraw();
      this.tweenScale(1.03);
    });

    this.hitZone.on('pointerout', () => {
      this.isHovered = false;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(1);
    });

    this.hitZone.on('pointerdown', () => {
      if (!this.enabled) return;
      this.isPressed = true;
      this.redraw();
      this.tweenScale(0.96);
    });

    this.hitZone.on('pointerup', () => {
      if (!this.enabled || !this.isPressed) return;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(this.isHovered ? 1.03 : 1);
      this.onClick();
    });
  }

  private tweenScale(target: number): void {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scaleX: target,
      scaleY: target,
      duration: 90,
      ease: 'Back.easeOut',
    });
  }

  private redraw(): void {
    const w = REPLY_BTN_WIDTH;
    const h = REPLY_BTN_HEIGHT;
    const hw = w / 2;
    const hh = h / 2;
    const radius = 18;
    const pressY = this.isPressed ? 2.5 : 0;

    let faceFill: number;
    let bevelFill: number;

    if (!this.enabled) {
      faceFill = 0xe5dccf;
      bevelFill = 0xd2c6b6;
    } else if (this.variant === 'confirm') {
      faceFill = this.isPressed ? 0xe5efcb : this.isHovered ? 0xf2fad9 : 0xf7fce8;
      bevelFill = 0xdce8be;
    } else {
      faceFill = this.isPressed ? 0xf0e1cc : this.isHovered ? 0xfff1dc : 0xfff8eb;
      bevelFill = 0xebd8be;
    }

    this.bg.clear();

    // Soft grounded shadow
    if (!this.isPressed) {
      this.bg.fillStyle(COLORS.PLUM_INK, 0.22);
      this.bg.fillRoundedRect(-hw + 1, -hh + 5, w, h, radius);
    }

    // Lower parchment bevel
    this.bg.fillStyle(bevelFill, 1);
    this.bg.fillRoundedRect(-hw, -hh + pressY, w, h, radius);

    // Main creamy face
    this.bg.fillStyle(faceFill, 1);
    this.bg.fillRoundedRect(-hw, -hh + pressY, w, h - 6, radius);

    // Warm plum-brown hand-drawn outline
    this.bg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.bg.strokeRoundedRect(-hw, -hh + pressY, w, h, radius);

    this.labelText.setY(-2 + pressY);
    this.labelText.setAlpha(this.enabled ? 1 : 0.62);
  }
}

/**
 * Illustrated TapBlaze-style customer speech bubble positioned cleanly to the right of the customer,
 * paired with floating hand-drawn response buttons ("Okay" / "What?") directly underneath.
 */
export class DialogueBubble extends Phaser.GameObjects.Container {
  private readonly tagBg: Phaser.GameObjects.Graphics;
  private readonly speakerTagText: Phaser.GameObjects.Text;
  private readonly messageText: Phaser.GameObjects.Text;
  private readonly primaryButton: SpeechReplyButton;
  private readonly secondaryButton: SpeechReplyButton;
  private lastDialogue = '';
  private lastTagLabel = '';

  public constructor(scene: Phaser.Scene, options: DialogueBubbleOptions) {
    super(scene, options.x, options.y);

    const bubbleGraphics = scene.add.graphics();
    this.drawBubbleShape(bubbleGraphics);

    // Subtle tucked speaker tag perched on the upper-left edge of the speech bubble
    this.tagBg = scene.add.graphics();
    const tagX = -BUBBLE_WIDTH / 2 + 24;
    const tagY = -BUBBLE_HEIGHT / 2 - 14;

    this.speakerTagText = scene.add
      .text(tagX + 14, tagY + 14, options.speakerName, {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    this.redrawSpeakerTag(options.speakerName);

    this.messageText = scene.add
      .text(-BUBBLE_WIDTH / 2 + 34, -2, options.dialogue, {
        fontFamily: FONTS.UI,
        fontSize: '24px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        wordWrap: { width: BUBBLE_WIDTH - 68, useAdvancedWrap: true },
        lineSpacing: 8,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.primaryButton = new SpeechReplyButton(
      scene,
      -(REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2),
      REPLY_ROW_Y,
      options.primaryLabel,
      'confirm',
      options.onPrimaryAction,
    );

    this.secondaryButton = new SpeechReplyButton(
      scene,
      REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2,
      REPLY_ROW_Y,
      options.secondaryLabel ?? 'What?',
      'clarify',
      () => options.onSecondaryAction?.(),
    );

    this.add([
      bubbleGraphics,
      this.tagBg,
      this.speakerTagText,
      this.messageText,
      this.primaryButton,
      this.secondaryButton,
    ]);
    this.setDepth(40);
    scene.add.existing(this);

    this.lastDialogue = options.dialogue;
    this.layoutButtons(Boolean(options.primaryLabel), Boolean(options.secondaryLabel));

    // Cozy pop-in entrance after the customer steps up to the counter
    this.setScale(0.92);
    this.setAlpha(0);
    scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      delay: 140,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  public setBubbleVisible(visible: boolean, animate = true): void {
    this.scene.tweens.killTweensOf(this);
    if (!animate) {
      this.setVisible(visible);
      this.setAlpha(visible ? 1 : 0);
      this.setScale(visible ? 1 : 0.92);
      return;
    }

    if (visible) {
      this.setVisible(true);
      this.setScale(0.92);
      this.setAlpha(0);
      this.scene.tweens.add({
        targets: this,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        delay: 140,
        duration: 240,
        ease: 'Back.easeOut',
      });
    } else {
      this.scene.tweens.add({
        targets: this,
        scaleX: 0.94,
        scaleY: 0.94,
        alpha: 0,
        duration: 180,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          this.setVisible(false);
        },
      });
    }
  }

  public updateContent(params: DialogueBubbleUpdate): void {
    const tagLabel = params.speakerBadge
      ? `${params.speakerName} · ${params.speakerBadge}`
      : params.speakerName;
    if (this.lastTagLabel !== tagLabel) {
      this.redrawSpeakerTag(tagLabel);
    }

    const dialogueChanged = this.lastDialogue !== params.dialogue;
    if (dialogueChanged) {
      this.lastDialogue = params.dialogue;
      const fontSize = params.dialogue.length > 108 ? '21px' : '24px';
      this.messageText.setFontSize(fontSize);
      this.messageText.setText(params.dialogue);

      // Gentle pop animation so advancing dialogue feels responsive and alive
      this.scene.tweens.killTweensOf(this.messageText);
      this.messageText.setAlpha(0.35);
      this.scene.tweens.add({
        targets: this.messageText,
        alpha: 1,
        duration: 180,
        ease: 'Cubic.easeOut',
      });
    }

    const hasPrimary = Boolean(params.primaryLabel);
    if (params.primaryLabel) {
      this.primaryButton.setLabel(params.primaryLabel);
    }
    this.primaryButton.setEnabled(params.enabled && hasPrimary);

    const hasSecondary = Boolean(params.secondaryLabel);
    if (params.secondaryLabel) {
      this.secondaryButton.setLabel(params.secondaryLabel);
    }
    this.secondaryButton.setEnabled(params.enabled && hasSecondary);
    this.layoutButtons(hasPrimary, hasSecondary);
  }

  private redrawSpeakerTag(label: string): void {
    this.lastTagLabel = label;
    this.speakerTagText.setText(label);
    const tagX = -BUBBLE_WIDTH / 2 + 24;
    const tagY = -BUBBLE_HEIGHT / 2 - 14;
    const tagW = Math.max(96, Math.ceil(this.speakerTagText.width) + 28);
    this.tagBg.clear();
    this.tagBg.fillStyle(0x733f3b, 1);
    this.tagBg.fillRoundedRect(tagX, tagY, tagW, 28, 10);
    this.tagBg.lineStyle(2.8, COLORS.PLUM_INK, 1);
    this.tagBg.strokeRoundedRect(tagX, tagY, tagW, 28, 10);
  }

  private layoutButtons(showPrimary: boolean, showSecondary: boolean): void {
    this.primaryButton.setVisible(showPrimary);
    this.secondaryButton.setVisible(showSecondary);

    if (showPrimary && showSecondary) {
      this.primaryButton.setX(-(REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2));
      this.secondaryButton.setX(REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2);
    } else if (showPrimary) {
      this.primaryButton.setX(0);
    }
  }

  private drawBubbleShape(g: Phaser.GameObjects.Graphics): void {
    const left = -BUBBLE_WIDTH / 2;
    const top = -BUBBLE_HEIGHT / 2;
    const bottom = BUBBLE_HEIGHT / 2;

    // Grounded warm plum shadow beneath bubble & tail
    g.fillStyle(COLORS.PLUM_INK, 0.18);
    g.fillRoundedRect(left + 3, top + 6, BUBBLE_WIDTH, BUBBLE_HEIGHT, BUBBLE_RADIUS);

    // Speech pointer tail pointing down-left toward Clara's face (just like GPGP!)
    const tailBaseLeftX = left + 36;
    const tailBaseRightX = left + 74;
    const tailTipX = left - 18;
    const tailTipY = bottom + 30;

    g.fillStyle(COLORS.PLUM_INK, 0.18);
    g.fillTriangle(tailBaseLeftX + 2, bottom + 2, tailTipX + 2, tailTipY + 4, tailBaseRightX + 2, bottom + 2);

    // Lower subtle warm cream bevel
    g.fillStyle(0xf0dec6, 1);
    g.fillRoundedRect(left, top, BUBBLE_WIDTH, BUBBLE_HEIGHT, BUBBLE_RADIUS);

    // Main bright warm parchment body
    g.fillStyle(0xfff9ee, 1);
    g.fillRoundedRect(left, top, BUBBLE_WIDTH, BUBBLE_HEIGHT - 8, BUBBLE_RADIUS);

    // Fill pointer tail
    g.fillStyle(0xf0dec6, 1);
    g.fillTriangle(tailBaseLeftX, bottom - 6, tailTipX, tailTipY, tailBaseRightX, bottom - 6);
    g.fillStyle(0xfff9ee, 1);
    g.fillTriangle(tailBaseLeftX + 2, bottom - 8, tailTipX + 3, tailTipY - 4, tailBaseRightX - 4, bottom - 8);

    // Crisp warm plum-brown outer border
    g.lineStyle(3.4, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(left, top, BUBBLE_WIDTH, BUBBLE_HEIGHT, BUBBLE_RADIUS);

    // Seam cover + crisp hand-drawn outline along the two tail sides
    g.fillStyle(0xf0dec6, 1);
    g.fillRect(tailBaseLeftX + 1, bottom - 8, tailBaseRightX - tailBaseLeftX - 2, 12);
    g.lineStyle(3.4, COLORS.PLUM_INK, 1);
    g.beginPath();
    g.moveTo(tailBaseLeftX, bottom);
    g.lineTo(tailTipX, tailTipY);
    g.lineTo(tailBaseRightX, bottom);
    g.strokePath();
  }
}
