import Phaser from 'phaser';
import { COLORS, FONTS } from '../constants';
import { ActionButton } from './ActionButton';

export interface DialogueBubbleOptions {
  x: number;
  y: number;
  speakerName: string;
  dialogue: string;
  buttonLabel: string;
  onAction: () => void;
}

const BUBBLE_WIDTH = 490;
const BUBBLE_HEIGHT = 216;

export class DialogueBubble extends Phaser.GameObjects.Container {
  private readonly speakerText: Phaser.GameObjects.Text;
  private readonly messageText: Phaser.GameObjects.Text;
  private readonly actionButton: ActionButton;

  public constructor(scene: Phaser.Scene, options: DialogueBubbleOptions) {
    super(scene, options.x, options.y);

    const bubbleGraphics = scene.add.graphics();
    this.drawBubbleShape(bubbleGraphics);

    this.speakerText = scene.add.text(
      -BUBBLE_WIDTH / 2 + 28,
      -BUBBLE_HEIGHT / 2 + 20,
      `${options.speakerName}  ·  At the Counter`,
      {
        fontFamily: FONTS.UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: COLORS.INK_MUTED_HEX,
      },
    );

    const divider = scene.add.graphics();
    divider.lineStyle(1.5, COLORS.INK, 0.14);
    divider.lineBetween(
      -BUBBLE_WIDTH / 2 + 28,
      -BUBBLE_HEIGHT / 2 + 46,
      BUBBLE_WIDTH / 2 - 28,
      -BUBBLE_HEIGHT / 2 + 46,
    );

    this.messageText = scene.add.text(
      -BUBBLE_WIDTH / 2 + 28,
      -BUBBLE_HEIGHT / 2 + 60,
      options.dialogue,
      {
        fontFamily: FONTS.UI,
        fontSize: '20px',
        fontStyle: '600',
        color: COLORS.INK_HEX,
        wordWrap: { width: BUBBLE_WIDTH - 56, useAdvancedWrap: true },
        lineSpacing: 6,
      },
    );

    this.actionButton = new ActionButton(scene, {
      x: BUBBLE_WIDTH / 2 - 128,
      y: BUBBLE_HEIGHT / 2 - 42,
      width: 212,
      height: 50,
      label: options.buttonLabel,
      variant: 'primary',
      fontSize: '18px',
      addToScene: false,
      onClick: options.onAction,
    });

    this.add([bubbleGraphics, this.speakerText, divider, this.messageText, this.actionButton]);
    this.setDepth(40);
    scene.add.existing(this);

    // Subtle entrance pop
    this.setScale(0.94);
    this.setAlpha(0);
    scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  public updateContent(params: {
    speakerMeta: string;
    dialogue: string;
    buttonLabel: string;
    enabled: boolean;
  }): void {
    this.speakerText.setText(params.speakerMeta);
    this.messageText.setText(params.dialogue);
    this.actionButton.setLabel(params.buttonLabel);
    this.actionButton.setEnabled(params.enabled);
  }

  public setActionEnabled(enabled: boolean): void {
    this.actionButton.setEnabled(enabled);
  }

  private drawBubbleShape(g: Phaser.GameObjects.Graphics): void {
    const left = -BUBBLE_WIDTH / 2;
    const top = -BUBBLE_HEIGHT / 2;
    const radius = 20;

    // Warm ink drop shadow
    g.fillStyle(COLORS.INK, 0.2);
    g.fillRoundedRect(left + 5, top + 7, BUBBLE_WIDTH, BUBBLE_HEIGHT, radius);

    // Speech pointer tail shadow
    g.fillTriangle(left - 24, 30, left + 10, 4, left + 10, 42);

    // Main parchment card
    g.fillStyle(COLORS.PAPER, 1);
    g.fillRoundedRect(left, top, BUBBLE_WIDTH, BUBBLE_HEIGHT, radius);

    // Speech pointer tail fill pointing left toward customer
    g.fillTriangle(left - 26, 24, left + 4, -2, left + 4, 36);

    // Crisp hand-drawn outline
    g.lineStyle(3.5, COLORS.INK, 1);
    g.strokeRoundedRect(left, top, BUBBLE_WIDTH, BUBBLE_HEIGHT, radius);

    // Cleanly blend tail seam and outline tail edges
    g.fillStyle(COLORS.PAPER, 1);
    g.fillRect(left - 2, 1, 8, 33);
    g.lineStyle(3.5, COLORS.INK, 1);
    g.beginPath();
    g.moveTo(left + 1, 0);
    g.lineTo(left - 26, 24);
    g.lineTo(left + 1, 35);
    g.strokePath();
  }
}
