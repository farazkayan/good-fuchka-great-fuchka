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
const MIN_BUBBLE_HEIGHT = 132;
const MAX_BUBBLE_HEIGHT = 196;
const BUBBLE_TOP_Y = -MIN_BUBBLE_HEIGHT / 2;
const BUBBLE_RADIUS = 24;
const BUBBLE_PAD_X = 32;
/** Generous top interior clearance so text never touches the tucked speaker name badge. */
const BUBBLE_TOP_PAD = 26;
const BUBBLE_BOTTOM_PAD = 22;

const REPLY_BTN_WIDTH = 228;
const REPLY_BTN_HEIGHT = 58;
const REPLY_BTN_GAP = 24;
const REPLY_ROW_OFFSET_BELOW_BUBBLE = 44;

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
 * Dynamically adapts its vertical height and typography so long multi-addon Foodie orders
 * always stay cleanly inside the parchment frame with zero overlap against the speaker badge.
 */
export class DialogueBubble extends Phaser.GameObjects.Container {
  private readonly bubbleGraphics: Phaser.GameObjects.Graphics;
  private readonly tagBg: Phaser.GameObjects.Graphics;
  private readonly speakerTagText: Phaser.GameObjects.Text;
  private readonly messageText: Phaser.GameObjects.Text;
  private readonly primaryButton: SpeechReplyButton;
  private readonly secondaryButton: SpeechReplyButton;
  private currentBubbleHeight = MIN_BUBBLE_HEIGHT;
  private lastDialogue = '';
  private lastTagLabel = '';

  public constructor(scene: Phaser.Scene, options: DialogueBubbleOptions) {
    super(scene, options.x, options.y);

    this.bubbleGraphics = scene.add.graphics();
    this.drawBubbleShape(this.bubbleGraphics, MIN_BUBBLE_HEIGHT);

    // Subtle tucked speaker tag perched on the upper-left edge of the speech bubble
    this.tagBg = scene.add.graphics();
    const tagX = -BUBBLE_WIDTH / 2 + 24;
    const tagY = BUBBLE_TOP_Y - 14;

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
      .text(-BUBBLE_WIDTH / 2 + BUBBLE_PAD_X, 0, options.dialogue, {
        fontFamily: FONTS.UI,
        fontSize: '23px',
        fontStyle: '700',
        color: COLORS.PLUM_INK_HEX,
        wordWrap: { width: BUBBLE_WIDTH - BUBBLE_PAD_X * 2, useAdvancedWrap: true },
        lineSpacing: 7,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const initialReplyRowY =
      BUBBLE_TOP_Y + MIN_BUBBLE_HEIGHT + REPLY_ROW_OFFSET_BELOW_BUBBLE;

    this.primaryButton = new SpeechReplyButton(
      scene,
      -(REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2),
      initialReplyRowY,
      options.primaryLabel,
      'confirm',
      options.onPrimaryAction,
    );

    this.secondaryButton = new SpeechReplyButton(
      scene,
      REPLY_BTN_WIDTH / 2 + REPLY_BTN_GAP / 2,
      initialReplyRowY,
      options.secondaryLabel ?? 'What?',
      'clarify',
      () => options.onSecondaryAction?.(),
    );

    this.add([
      this.bubbleGraphics,
      this.tagBg,
      this.speakerTagText,
      this.messageText,
      this.primaryButton,
      this.secondaryButton,
    ]);
    this.setDepth(40);
    scene.add.existing(this);

    this.lastDialogue = options.dialogue;
    this.reflowDialogueLayout(options.dialogue);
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
      this.reflowDialogueLayout(params.dialogue);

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

  /**
   * Measures the wrapped dialogue text and adaptively selects typography + bubble height
   * so short lines stay cozy and long Foodie orders expand cleanly downward without ever
   * colliding with the speaker badge or spilling outside the parchment border.
   */
  private reflowDialogueLayout(dialogue: string): void {
    const wrapWidth = BUBBLE_WIDTH - BUBBLE_PAD_X * 2;
    const maxTextHeight = MAX_BUBBLE_HEIGHT - BUBBLE_TOP_PAD - BUBBLE_BOTTOM_PAD;

    const presets: readonly { readonly fontSize: number; readonly lineSpacing: number }[] = [
      { fontSize: 23, lineSpacing: 7 },
      { fontSize: 21, lineSpacing: 6 },
      { fontSize: 19.5, lineSpacing: 5 },
      { fontSize: 18, lineSpacing: 4 },
      { fontSize: 16.5, lineSpacing: 3.5 },
      { fontSize: 15.5, lineSpacing: 3 },
    ];

    const startIdx =
      dialogue.length > 205
        ? 3
        : dialogue.length > 150
          ? 2
          : dialogue.length > 100
            ? 1
            : 0;

    let chosenPreset = presets[startIdx]!;
    for (let i = startIdx; i < presets.length; i += 1) {
      const candidate = presets[i]!;
      this.messageText.setWordWrapWidth(wrapWidth, true);
      this.messageText.setFontSize(`${candidate.fontSize}px`);
      this.messageText.setLineSpacing(candidate.lineSpacing);
      this.messageText.setText(dialogue);
      chosenPreset = candidate;
      if (this.messageText.height <= maxTextHeight) {
        break;
      }
    }

    // Re-apply final preset cleanly and compute exact safe bubble height
    this.messageText.setFontSize(`${chosenPreset.fontSize}px`);
    this.messageText.setLineSpacing(chosenPreset.lineSpacing);
    this.messageText.setText(dialogue);

    const neededHeight = Math.ceil(
      this.messageText.height + BUBBLE_TOP_PAD + BUBBLE_BOTTOM_PAD,
    );
    const nextHeight = Math.max(
      MIN_BUBBLE_HEIGHT,
      Math.min(MAX_BUBBLE_HEIGHT, neededHeight),
    );

    if (nextHeight !== this.currentBubbleHeight) {
      this.currentBubbleHeight = nextHeight;
      this.drawBubbleShape(this.bubbleGraphics, nextHeight);
    }

    // Vertically center text within the safe interior zone below the speaker badge
    const safeTop = BUBBLE_TOP_Y + BUBBLE_TOP_PAD;
    const safeBottom = BUBBLE_TOP_Y + this.currentBubbleHeight - BUBBLE_BOTTOM_PAD;
    const safeCenterY = Math.round((safeTop + safeBottom) / 2);
    this.messageText.setPosition(-BUBBLE_WIDTH / 2 + BUBBLE_PAD_X, safeCenterY);

    // Shift response buttons smoothly beneath the bubble bottom edge
    const replyRowY =
      BUBBLE_TOP_Y + this.currentBubbleHeight + REPLY_ROW_OFFSET_BELOW_BUBBLE;
    this.primaryButton.setY(replyRowY);
    this.secondaryButton.setY(replyRowY);
  }

  private redrawSpeakerTag(label: string): void {
    this.lastTagLabel = label;
    this.speakerTagText.setText(label);
    const tagX = -BUBBLE_WIDTH / 2 + 24;
    const tagY = BUBBLE_TOP_Y - 14;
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

  private drawBubbleShape(
    g: Phaser.GameObjects.Graphics,
    bubbleHeight: number,
  ): void {
    const left = -BUBBLE_WIDTH / 2;
    const top = BUBBLE_TOP_Y;
    const bottom = top + bubbleHeight;

    g.clear();

    // Grounded warm plum shadow beneath bubble & tail
    g.fillStyle(COLORS.PLUM_INK, 0.18);
    g.fillRoundedRect(left + 3, top + 6, BUBBLE_WIDTH, bubbleHeight, BUBBLE_RADIUS);

    // Speech pointer tail pointing down-left toward customer's face
    const tailBaseLeftX = left + 36;
    const tailBaseRightX = left + 74;
    const tailTipX = left - 18;
    const tailTipY = bottom + 28;

    g.fillStyle(COLORS.PLUM_INK, 0.18);
    g.fillTriangle(
      tailBaseLeftX + 2,
      bottom + 2,
      tailTipX + 2,
      tailTipY + 4,
      tailBaseRightX + 2,
      bottom + 2,
    );

    // Lower subtle warm cream bevel
    g.fillStyle(0xf0dec6, 1);
    g.fillRoundedRect(left, top, BUBBLE_WIDTH, bubbleHeight, BUBBLE_RADIUS);

    // Main bright warm parchment body
    g.fillStyle(0xfff9ee, 1);
    g.fillRoundedRect(left, top, BUBBLE_WIDTH, bubbleHeight - 8, BUBBLE_RADIUS);

    // Fill pointer tail
    g.fillStyle(0xf0dec6, 1);
    g.fillTriangle(tailBaseLeftX, bottom - 6, tailTipX, tailTipY, tailBaseRightX, bottom - 6);
    g.fillStyle(0xfff9ee, 1);
    g.fillTriangle(
      tailBaseLeftX + 2,
      bottom - 8,
      tailTipX + 3,
      tailTipY - 4,
      tailBaseRightX - 4,
      bottom - 8,
    );

    // Crisp warm plum-brown outer border
    g.lineStyle(3.4, COLORS.PLUM_INK, 1);
    g.strokeRoundedRect(left, top, BUBBLE_WIDTH, bubbleHeight, BUBBLE_RADIUS);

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
