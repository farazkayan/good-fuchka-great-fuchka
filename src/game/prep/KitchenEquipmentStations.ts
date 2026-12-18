import Phaser from 'phaser';
import { ASSET_KEYS, type AssetKey } from '../assets/assetManifest';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import {
  getKitchenEquipmentCapabilities,
  type KitchenEquipmentCapabilities,
} from '../shop/kitchenEquipmentCatalog';
import type { KitchenEquipmentId } from '../shop/shopTypes';
import type { PrepToolId } from './ingredients';
import { drawKitchenEquipment } from './kitchenEquipmentArtwork';
import { getMotionDuration } from './prepFeedbackLogic';
import type { DishType } from './recipes';
import type { TokAdditionType } from './prepState';

export interface KitchenEquipmentStationCallbacks {
  onStageShells: () => void;
  onCrackShells: () => void;
  onFillShells: () => void;
  onApplyGarnishBatch: () => void;
  onDispenseTok: (targetLevel: 1 | 2) => void;
  onDispenseTokInfusion: () => void;
  onDispenseDoi: (targetLevel: 1 | 2) => void;
  onDispenseChutney: () => void;
}

export interface KitchenEquipmentSyncContext {
  readonly levels: Readonly<Record<KitchenEquipmentId, number>>;
  readonly dishMode: DishType;
  readonly activeTool: PrepToolId | null;
  readonly activeTokInfusion: TokAdditionType | null;
  readonly interactive: boolean;
  readonly reducedMotion: boolean;
}

interface ParchmentTagSpec {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly accent?: 'parchment' | 'honey' | 'herb';
  readonly dotColor?: number;
  readonly levelDots?: number;
  readonly minWidth?: number;
  readonly onClick: () => void;
}

/**
 * Hand-painted transparent sprite asset key for each kitchen equipment piece.
 * Shared with AfterHoursManagementOverlay so the shop cards match the live kitchen 1:1.
 */
export const KITCHEN_EQUIPMENT_TEXTURE_KEYS: Record<KitchenEquipmentId, AssetKey> = {
  shell_staging_rack: ASSET_KEYS.PREP_EQUIP_SHELL_RACK,
  filling_station: ASSET_KEYS.PREP_EQUIP_FILLING_PRESS,
  tok_dispenser: ASSET_KEYS.PREP_EQUIP_TOK_DISPENSER,
  garnish_board: ASSET_KEYS.PREP_EQUIP_GARNISH_BOARD,
  doi_chiller: ASSET_KEYS.PREP_EQUIP_DOI_CHILLER,
};

/**
 * Balanced, grounded counter positions inside PrepView's 1280×720 local space:
 * - Left marble prep slab (right of Plate Stack 62..202 & Trash 72..192, left of marble-wood seam):
 *     Shell Staging Rack & Copper Filling Press
 * - Right golden-oak prep counter (right of Plate Mat 432..848, clear of Order Ticket & Towel):
 *     Tok Dispenser / Doi Chiller (upper) & Wooden Garnish Board (lower)
 */
export const KITCHEN_EQUIPMENT_POSITIONS = {
  shell_staging_rack: { localX: 284, localY: 366 },
  filling_station: { localX: 262, localY: 522 },
  tok_dispenser: { localX: 944, localY: 384 },
  doi_chiller: { localX: 944, localY: 384 },
  garnish_board: { localX: 944, localY: 540 },
} as const;

interface StationVisualTuning {
  readonly maxW: number;
  readonly maxH: number;
  readonly shadowW: number;
  readonly shadowH: number;
  readonly shadowY: number;
  readonly spriteY: number;
  readonly plaqueY: number;
}

const STATION_VISUAL_TUNING: Record<KitchenEquipmentId, StationVisualTuning> = {
  shell_staging_rack: {
    maxW: 112,
    maxH: 108,
    shadowW: 108,
    shadowH: 26,
    shadowY: 36,
    spriteY: -2,
    plaqueY: 54,
  },
  filling_station: {
    maxW: 102,
    maxH: 112,
    shadowW: 94,
    shadowH: 26,
    shadowY: 38,
    spriteY: -2,
    plaqueY: 56,
  },
  tok_dispenser: {
    maxW: 104,
    maxH: 126,
    shadowW: 98,
    shadowH: 28,
    shadowY: 46,
    spriteY: -4,
    plaqueY: 66,
  },
  doi_chiller: {
    maxW: 116,
    maxH: 124,
    shadowW: 110,
    shadowH: 28,
    shadowY: 46,
    spriteY: -4,
    plaqueY: 66,
  },
  garnish_board: {
    maxW: 124,
    maxH: 92,
    shadowW: 116,
    shadowH: 26,
    shadowY: 30,
    spriteY: -2,
    plaqueY: 48,
  },
};

const GARNISH_TOOL_META: Partial<
  Record<PrepToolId, { readonly shortLabel: string; readonly tint: number }>
> = {
  onion: { shortLabel: 'Onion', tint: 0xb64b6b },
  cilantro: { shortLabel: 'Cilantro', tint: 0x4f9344 },
  chili: { shortLabel: 'Chili', tint: 0x4ca338 },
  bhaja_masala: { shortLabel: 'Masala', tint: 0xb86d2e },
  black_salt: { shortLabel: 'Bit Lobon', tint: 0xd09ea2 },
  boiled_egg: { shortLabel: 'Egg', tint: 0xf2c549 },
  mustard_oil: { shortLabel: 'Mustard', tint: 0xd6a11e },
  naga_chili: { shortLabel: 'Naga', tint: 0xc93b28 },
  sev_bhujia: { shortLabel: 'Sev', tint: 0xe6ad3e },
  crisp_cucumber: { shortLabel: 'Cucumber', tint: 0x6cb556 },
};

const INFUSION_META: Record<
  TokAdditionType,
  { readonly shortLabel: string; readonly tint: number }
> = {
  lime: { shortLabel: '+Lime', tint: 0x7cb83e },
  fresh_mint: { shortLabel: '+Mint', tint: 0x3f9b63 },
  khejur_gur: { shortLabel: '+Gur', tint: 0x8f4c1e },
};

interface StationNode {
  readonly container: Phaser.GameObjects.Container;
  readonly shadow: Phaser.GameObjects.Ellipse;
  readonly hoverRing: Phaser.GameObjects.Graphics;
  readonly spriteHolder: Phaser.GameObjects.Container;
  readonly controls: Phaser.GameObjects.Container;
  sprite?: Phaser.GameObjects.Image;
  fallbackArt?: Phaser.GameObjects.Graphics;
  baseScale: number;
}

/**
 * Renders and manages all 5 physical evolving Bengali kitchen equipment stations
 * using hand-painted storybook counter sprites grounded with soft contact shadows
 * and quiet parchment nameplates matching the kitchen's native Plates/Trash props.
 *
 * When all equipment levels are 0 (Day 1), every station stays hidden so the
 * starting manual kitchen remains completely uncluttered.
 */
export class KitchenEquipmentStations {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly callbacks: KitchenEquipmentStationCallbacks;

  private readonly nodes = new Map<KitchenEquipmentId, StationNode>();

  private lastSignature = '';
  private interactive = false;
  private reducedMotion = false;

  public constructor(
    scene: Phaser.Scene,
    offsetX: number,
    callbacks: KitchenEquipmentStationCallbacks,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.callbacks = callbacks;

    const ids: KitchenEquipmentId[] = [
      'shell_staging_rack',
      'filling_station',
      'garnish_board',
      'tok_dispenser',
      'doi_chiller',
    ];

    for (const id of ids) {
      const pos = KITCHEN_EQUIPMENT_POSITIONS[id];
      const tuning = STATION_VISUAL_TUNING[id];
      const container = scene.add
        .container(this.offsetX + pos.localX, pos.localY)
        .setDepth(24)
        .setVisible(false);

      // Soft warm elliptical contact shadow grounding the piece directly onto the counter
      const shadow = scene.add.ellipse(
        2,
        tuning.shadowY,
        tuning.shadowW,
        tuning.shadowH,
        COLORS.PLUM_INK,
        0.2,
      );

      // Quiet warm marigold contact ring visible only on pointer hover (matches ingredient bins)
      const hoverRing = scene.add.graphics().setVisible(false);
      hoverRing.fillStyle(0xffe184, 0.22);
      hoverRing.fillEllipse(0, tuning.shadowY - 2, tuning.shadowW + 10, tuning.shadowH + 8);
      hoverRing.lineStyle(2, 0xd47d1e, 0.75);
      hoverRing.strokeEllipse(0, tuning.shadowY - 2, tuning.shadowW + 10, tuning.shadowH + 8);

      const spriteHolder = scene.add.container(0, tuning.spriteY);
      const controls = scene.add.container(0, 0);

      let sprite: Phaser.GameObjects.Image | undefined;
      let fallbackArt: Phaser.GameObjects.Graphics | undefined;
      let baseScale = 1;

      const texKey = KITCHEN_EQUIPMENT_TEXTURE_KEYS[id];
      if (scene.textures.exists(texKey)) {
        sprite = scene.add.image(0, 0, texKey).setOrigin(0.5);
        baseScale = Math.min(tuning.maxW / sprite.width, tuning.maxH / sprite.height);
        sprite.setScale(baseScale);
        spriteHolder.add(sprite);
      } else {
        fallbackArt = scene.add.graphics();
        spriteHolder.add(fallbackArt);
      }

      container.add([shadow, hoverRing, spriteHolder, controls]);
      this.nodes.set(id, {
        container,
        shadow,
        hoverRing,
        spriteHolder,
        controls,
        sprite,
        fallbackArt,
        baseScale,
      });
    }
  }

  public getStationWorldPosition(id: KitchenEquipmentId): { x: number; y: number } {
    const pos = KITCHEN_EQUIPMENT_POSITIONS[id];
    return { x: this.offsetX + pos.localX, y: pos.localY };
  }

  public sync(ctx: KitchenEquipmentSyncContext): void {
    this.interactive = ctx.interactive;
    this.reducedMotion = ctx.reducedMotion;

    const sig = [
      ctx.levels.shell_staging_rack ?? 0,
      ctx.levels.filling_station ?? 0,
      ctx.levels.tok_dispenser ?? 0,
      ctx.levels.garnish_board ?? 0,
      ctx.levels.doi_chiller ?? 0,
      ctx.dishMode,
      ctx.activeTool ?? 'none',
      ctx.activeTokInfusion ?? 'none',
    ].join('|');

    if (sig === this.lastSignature) {
      return;
    }
    this.lastSignature = sig;

    const caps = getKitchenEquipmentCapabilities(ctx.levels);

    this.syncShellRack(ctx.levels.shell_staging_rack ?? 0, caps);
    this.syncFillingStation(ctx.levels.filling_station ?? 0, caps);
    this.syncGarnishBoard(ctx.levels.garnish_board ?? 0, caps, ctx);
    this.syncRightDispenser(ctx, caps);
  }

  public playActivatePulse(id: KitchenEquipmentId): void {
    const node = this.nodes.get(id);
    if (!node || !node.container.visible || this.reducedMotion) return;
    this.scene.tweens.killTweensOf(node.spriteHolder);
    node.spriteHolder.setScale(1);
    this.scene.tweens.add({
      targets: node.spriteHolder,
      scaleX: 1.07,
      scaleY: 0.92,
      duration: getMotionDuration(95, this.reducedMotion, 35),
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }

  private applyLevelPresence(
    id: KitchenEquipmentId,
    level: number,
    activeTint?: number,
  ): StationNode {
    const node = this.nodes.get(id)!;
    const tuning = STATION_VISUAL_TUNING[id];

    // Subtle physical scale presence from Lv 1 -> Lv 2 -> Lv 3
    const tierScaleFactor = level >= 3 ? 1.05 : level === 2 ? 1.0 : 0.94;
    if (node.sprite) {
      node.sprite.setScale(node.baseScale * tierScaleFactor);
    } else if (node.fallbackArt) {
      node.fallbackArt.clear();
      drawKitchenEquipment(node.fallbackArt, id, level, {
        scale: 0.88,
        activeTint,
      });
    }

    node.shadow.setDisplaySize(
      tuning.shadowW * tierScaleFactor,
      tuning.shadowH * tierScaleFactor,
    );
    node.hoverRing.setVisible(false);
    node.spriteHolder.setY(tuning.spriteY);
    node.controls.removeAll(true);
    return node;
  }

  private syncShellRack(level: number, caps: KitchenEquipmentCapabilities): void {
    const node = this.nodes.get('shell_staging_rack')!;
    if (level <= 0) {
      node.container.setVisible(false);
      node.controls.removeAll(true);
      return;
    }

    node.container.setVisible(true);
    this.applyLevelPresence('shell_staging_rack', level);
    const tuning = STATION_VISUAL_TUNING.shell_staging_rack;

    // Tapping the wooden rack itself stages shells directly onto the plate
    this.addPropHitZone(node, 0, -4, 114, 96, () => {
      this.callbacks.onStageShells();
    });

    const stageText =
      caps.shellStageBatchSize >= 6
        ? 'Stage ×6'
        : `Stage ×${caps.shellStageBatchSize}`;

    if (caps.shellCrackBatchSize > 0) {
      const crackText =
        caps.shellCrackBatchSize >= 6
          ? 'Crack'
          : `Crack ×${caps.shellCrackBatchSize}`;

      this.addPairedParchmentTags(
        node.controls,
        tuning.plaqueY,
        {
          label: stageText,
          accent: 'parchment',
          minWidth: 62,
          onClick: () => this.callbacks.onStageShells(),
        },
        {
          label: crackText,
          accent: 'honey',
          minWidth: 48,
          onClick: () => this.callbacks.onCrackShells(),
        },
      );
    } else {
      this.addParchmentTag(node.controls, {
        x: 0,
        y: tuning.plaqueY,
        label: `Stage ×${caps.shellStageBatchSize}`,
        accent: 'parchment',
        minWidth: 76,
        onClick: () => this.callbacks.onStageShells(),
      });
    }
  }

  private syncFillingStation(
    level: number,
    caps: KitchenEquipmentCapabilities,
  ): void {
    const node = this.nodes.get('filling_station')!;
    if (level <= 0) {
      node.container.setVisible(false);
      node.controls.removeAll(true);
      return;
    }

    node.container.setVisible(true);
    this.applyLevelPresence('filling_station', level);
    const tuning = STATION_VISUAL_TUNING.filling_station;

    // Tapping the copper hopper fills cracked shells with one effortless press
    this.addPropHitZone(node, 0, -4, 108, 102, () => {
      this.callbacks.onFillShells();
    });

    const fillLabel =
      caps.fillingStationBatchSize >= 6
        ? 'Fill All'
        : `Fill ×${caps.fillingStationBatchSize}`;

    this.addParchmentTag(node.controls, {
      x: 0,
      y: tuning.plaqueY,
      label: fillLabel,
      accent: 'parchment',
      minWidth: 74,
      onClick: () => this.callbacks.onFillShells(),
    });
  }

  private syncGarnishBoard(
    level: number,
    caps: KitchenEquipmentCapabilities,
    ctx: KitchenEquipmentSyncContext,
  ): void {
    const node = this.nodes.get('garnish_board')!;
    if (level <= 0) {
      node.container.setVisible(false);
      node.controls.removeAll(true);
      return;
    }

    const garnishMeta = ctx.activeTool
      ? GARNISH_TOOL_META[ctx.activeTool]
      : undefined;

    node.container.setVisible(true);
    this.applyLevelPresence('garnish_board', level, garnishMeta?.tint);
    const tuning = STATION_VISUAL_TUNING.garnish_board;

    // Tapping the teak garnish board applies the currently selected garnish in batch
    this.addPropHitZone(node, 0, -4, 124, 86, () => {
      this.callbacks.onApplyGarnishBatch();
    });

    const batchSuffix =
      caps.garnishBoardBatchSize >= 6
        ? 'All'
        : `×${caps.garnishBoardBatchSize}`;
    const label = garnishMeta
      ? ctx.dishMode === 'doi_fuchka'
        ? `Add ${garnishMeta.shortLabel}`
        : `${garnishMeta.shortLabel} ${batchSuffix}`
      : 'Garnish Board';

    this.addParchmentTag(node.controls, {
      x: 0,
      y: tuning.plaqueY,
      label,
      accent: garnishMeta ? 'herb' : 'parchment',
      dotColor: garnishMeta?.tint,
      minWidth: 92,
      onClick: () => this.callbacks.onApplyGarnishBatch(),
    });
  }

  private syncRightDispenser(
    ctx: KitchenEquipmentSyncContext,
    caps: KitchenEquipmentCapabilities,
  ): void {
    const tokNode = this.nodes.get('tok_dispenser')!;
    const doiNode = this.nodes.get('doi_chiller')!;
    const tokLevel = ctx.levels.tok_dispenser ?? 0;
    const doiLevel = ctx.levels.doi_chiller ?? 0;

    if (ctx.dishMode === 'classic_fuchka') {
      doiNode.container.setVisible(false);
      doiNode.controls.removeAll(true);

      if (tokLevel <= 0) {
        tokNode.container.setVisible(false);
        tokNode.controls.removeAll(true);
        return;
      }

      const infMeta = ctx.activeTokInfusion
        ? INFUSION_META[ctx.activeTokInfusion]
        : undefined;

      tokNode.container.setVisible(true);
      this.applyLevelPresence('tok_dispenser', tokLevel, infMeta?.tint);
      const tuning = STATION_VISUAL_TUNING.tok_dispenser;

      // Tapping the terracotta tok urn pours metered 1x Tok (or infused tok if an infusion is active at Lv 3)
      this.addPropHitZone(tokNode, 0, -4, 108, 114, () => {
        if (caps.tokInfusionAssist && ctx.activeTokInfusion) {
          this.callbacks.onDispenseTokInfusion();
        } else {
          this.callbacks.onDispenseTok(1);
        }
      });

      if (!caps.tokQuick2x) {
        this.addParchmentTag(tokNode.controls, {
          x: 0,
          y: tuning.plaqueY,
          label: '1× Tok',
          accent: 'parchment',
          minWidth: 74,
          onClick: () => this.callbacks.onDispenseTok(1),
        });
      } else {
        this.addPairedParchmentTags(
          tokNode.controls,
          tuning.plaqueY,
          {
            label: '1× Tok',
            accent: 'parchment',
            minWidth: 56,
            onClick: () => this.callbacks.onDispenseTok(1),
          },
          {
            label: '2×',
            accent: 'honey',
            minWidth: 36,
            onClick: () => this.callbacks.onDispenseTok(2),
          },
        );

        // Subtle herb-tinted shoulder tag appears cleanly ONLY when a tok infusion is active at Lv 3
        if (caps.tokInfusionAssist && infMeta) {
          this.addParchmentTag(tokNode.controls, {
            x: 36,
            y: -46,
            label: infMeta.shortLabel,
            accent: 'herb',
            dotColor: infMeta.tint,
            minWidth: 52,
            onClick: () => this.callbacks.onDispenseTokInfusion(),
          });
        }
      }
      return;
    }

    // Doi Fuchka mode -> show Doi Chiller (if owned), hide Tok Dispenser
    tokNode.container.setVisible(false);
    tokNode.controls.removeAll(true);

    if (doiLevel <= 0) {
      doiNode.container.setVisible(false);
      doiNode.controls.removeAll(true);
      return;
    }

    doiNode.container.setVisible(true);
    this.applyLevelPresence('doi_chiller', doiLevel);
    const tuning = STATION_VISUAL_TUNING.doi_chiller;

    // Tapping the main terracotta matka dispenses 1x chilled Sweet Doi
    this.addPropHitZone(doiNode, -8, -8, 96, 106, () => {
      this.callbacks.onDispenseDoi(1);
    });

    if (!caps.doiQuick2x) {
      this.addParchmentTag(doiNode.controls, {
        x: 0,
        y: tuning.plaqueY,
        label: '1× Doi',
        accent: 'parchment',
        minWidth: 74,
        onClick: () => this.callbacks.onDispenseDoi(1),
      });
    } else {
      this.addPairedParchmentTags(
        doiNode.controls,
        tuning.plaqueY,
        {
          label: '1× Doi',
          accent: 'parchment',
          minWidth: 56,
          onClick: () => this.callbacks.onDispenseDoi(1),
        },
        {
          label: '2×',
          accent: 'honey',
          minWidth: 36,
          onClick: () => this.callbacks.onDispenseDoi(2),
        },
      );

      // Diegetic Lv 3 copper chutney pitcher hit area on the lower-right of the sprite + subtle tag
      if (caps.doiChutneySpout) {
        const pitcherHit = this.scene.add
          .zone(38, 28, 44, 48)
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true });
        pitcherHit.on('pointerup', () => {
          if (!this.interactive) return;
          this.callbacks.onDispenseChutney();
        });
        doiNode.controls.add(pitcherHit);

        this.addParchmentTag(doiNode.controls, {
          x: 42,
          y: -44,
          label: 'Chutney',
          accent: 'honey',
          dotColor: 0x8d3a22,
          minWidth: 58,
          onClick: () => this.callbacks.onDispenseChutney(),
        });
      }
    }
  }

  private addPropHitZone(
    node: StationNode,
    x: number,
    y: number,
    width: number,
    height: number,
    onClick: () => void,
  ): void {
    const baseY = node.spriteHolder.y;
    const zone = this.scene.add
      .zone(x, y, width, height)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    let pressed = false;
    zone.on('pointerover', () => {
      if (!this.interactive) return;
      node.hoverRing.setVisible(true);
      if (!this.reducedMotion) {
        node.spriteHolder.setY(baseY - 2);
      }
    });
    zone.on('pointerout', () => {
      pressed = false;
      node.hoverRing.setVisible(false);
      node.spriteHolder.setY(baseY);
    });
    zone.on('pointerdown', () => {
      if (!this.interactive) return;
      pressed = true;
      node.spriteHolder.setY(baseY + 1);
    });
    zone.on('pointerup', () => {
      if (!this.interactive || !pressed) return;
      pressed = false;
      node.spriteHolder.setY(baseY - 2);
      onClick();
    });

    node.controls.add(zone);
  }

  /**
   * Lays out two adjacent parchment tags side-by-side centered at x = 0 with a
   * crisp 6px gap calculated from their exact rendered widths so they never touch.
   */
  private addPairedParchmentTags(
    parent: Phaser.GameObjects.Container,
    y: number,
    leftSpec: Omit<ParchmentTagSpec, 'x' | 'y'>,
    rightSpec: Omit<ParchmentTagSpec, 'x' | 'y'>,
  ): void {
    const gap = 6;
    const left = this.addParchmentTag(parent, { ...leftSpec, x: 0, y });
    const right = this.addParchmentTag(parent, { ...rightSpec, x: 0, y });
    const totalW = left.width + gap + right.width;
    left.holder.setX(-totalW / 2 + left.width / 2);
    right.holder.setX(totalW / 2 - right.width / 2);
  }

  /**
   * Renders a quiet, native warm-parchment counter nameplate matching PrepView's
   * Plates / Trash / ingredient bin plaques (no noisy colored video-game buttons).
   */
  private addParchmentTag(
    parent: Phaser.GameObjects.Container,
    spec: ParchmentTagSpec,
  ): { readonly holder: Phaser.GameObjects.Container; readonly width: number } {
    const holder = this.scene.add.container(spec.x, spec.y);
    const bg = this.scene.add.graphics();

    const hasDot = spec.dotColor !== undefined;
    const levelDots = spec.levelDots ?? 0;
    const textObj = this.scene.add
      .text(0, -0.5, spec.label, {
        fontFamily: FONTS.UI,
        fontSize: '10.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const extraLeft = hasDot ? 10 : 0;
    const extraRight = levelDots > 0 ? levelDots * 5 + 6 : 0;
    const w = Math.max(
      spec.minWidth ?? 48,
      Math.ceil(textObj.width) + 14 + extraLeft + extraRight,
    );
    const h = 20;

    // Position text neatly between optional color dot and level pips
    textObj.setX((extraLeft - extraRight) / 2);

    const baseFill =
      spec.accent === 'honey'
        ? 0xf7e3be
        : spec.accent === 'herb'
          ? 0xe8f3df
          : 0xfff9ee;
    const hoverFill =
      spec.accent === 'honey'
        ? 0xfcecc9
        : spec.accent === 'herb'
          ? 0xf1f9ea
          : 0xffffff;

    const drawPlaque = (hovered: boolean, pressed: boolean): void => {
      const hw = w / 2;
      const hh = h / 2;
      const py = pressed ? 1 : 0;
      bg.clear();
      if (!pressed) {
        bg.fillStyle(COLORS.PLUM_INK, 0.16);
        bg.fillRoundedRect(-hw, -hh + 2, w, h, 8);
      }
      bg.fillStyle(hovered ? hoverFill : baseFill, 0.96);
      bg.fillRoundedRect(-hw, -hh + py, w, h, 8);
      bg.lineStyle(1.8, COLORS.PLUM_INK, 0.88);
      bg.strokeRoundedRect(-hw, -hh + py, w, h, 8);

      if (hasDot && spec.dotColor !== undefined) {
        bg.fillStyle(spec.dotColor, 1);
        bg.fillCircle(-hw + 8.5, py, 3.2);
        bg.lineStyle(1, COLORS.PLUM_INK, 0.7);
        bg.strokeCircle(-hw + 8.5, py, 3.2);
      }

      if (levelDots > 0) {
        const startX = hw - 6 - (levelDots - 1) * 5;
        for (let i = 0; i < levelDots; i += 1) {
          bg.fillStyle(0xd9922a, 1);
          bg.fillCircle(startX + i * 5, py, 1.9);
        }
      }

      textObj.setY(-0.5 + py);
    };

    drawPlaque(false, false);

    const hit = this.scene.add
      .zone(0, 0, w + 4, h + 4)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    let hovered = false;
    let pressed = false;

    hit.on('pointerover', () => {
      if (!this.interactive) return;
      hovered = true;
      drawPlaque(true, pressed);
    });
    hit.on('pointerout', () => {
      hovered = false;
      pressed = false;
      drawPlaque(false, false);
    });
    hit.on('pointerdown', () => {
      if (!this.interactive) return;
      pressed = true;
      drawPlaque(hovered, true);
    });
    hit.on('pointerup', () => {
      if (!this.interactive || !pressed) return;
      pressed = false;
      drawPlaque(hovered, false);
      spec.onClick();
    });

    holder.add([bg, textObj, hit]);
    parent.add(holder);
    return { holder, width: w };
  }
}
