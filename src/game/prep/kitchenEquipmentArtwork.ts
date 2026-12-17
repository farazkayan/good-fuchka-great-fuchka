import type Phaser from 'phaser';
import type { KitchenEquipmentId } from '../shop/shopTypes';

const INK = 0x3e2418;
const SOFT_INK = 0x5c3624;
const WOOD_LIGHT = 0xd9a166;
const WOOD_MID = 0xb8763e;
const WOOD_DARK = 0x7a4822;
const BRASS_LIGHT = 0xf6d57a;
const BRASS_MID = 0xdba43d;
const BRASS_DARK = 0x9b6b1d;
const COPPER_LIGHT = 0xe89c68;
const COPPER_MID = 0xc66b38;
const COPPER_DARK = 0x8a3f1d;
const CLAY_MID = 0xc4633e;
const CLAY_DARK = 0x8f3f24;
const SHELL_GOLD = 0xe7ad4f;
const SHELL_SHADE = 0xc17c2a;
const FILLING_GOLD = 0xd49c3a;
const TOK_AMBER = 0x9e3e22;
const TOK_GLOW = 0xc95a34;
const DOI_CREAM = 0xfff7e6;
const DOI_SHADE = 0xeedfc4;
const CHILLER_TEAL = 0x569684;
const CHILLER_LIGHT = 0x8ec4b4;
const CHILLER_DARK = 0x346658;
const CHUTNEY_DARK = 0x6b2615;
const CHUTNEY_GLOSS = 0x9c3f24;

export interface EquipmentDrawOptions {
  /** Render scale factor (default 1). */
  readonly scale?: number;
  /** Optional accent color for the currently active garnish or tok infusion. */
  readonly activeTint?: number;
  /** Whether the machine is hovered or highlighted. */
  readonly highlighted?: boolean;
  /** Whether the machine is currently locked/unowned preview (subtle styling). */
  readonly muted?: boolean;
}

/**
 * Draws a crisp, cozy hand-drawn Bengali kitchen machine centered around `(0, 0)`
 * in local graphics coordinates.
 *
 * Levels 1, 2, and 3 produce clearly escalating visual silhouettes and mechanical
 * craftsmanship so the kitchen visibly evolves as the player invests in upgrades.
 */
export function drawKitchenEquipment(
  g: Phaser.GameObjects.Graphics,
  equipmentId: KitchenEquipmentId,
  level: number,
  options: EquipmentDrawOptions = {},
): void {
  const s = options.scale ?? 1;
  const clampedLevel = Math.max(1, Math.min(3, Math.round(level)));
  const outline = options.highlighted ? 0x6b3a1e : INK;

  switch (equipmentId) {
    case 'shell_staging_rack':
      drawShellStagingRack(g, clampedLevel, s, outline);
      break;
    case 'filling_station':
      drawFillingStation(g, clampedLevel, s, outline);
      break;
    case 'tok_dispenser':
      drawTokDispenser(g, clampedLevel, s, outline, options.activeTint);
      break;
    case 'garnish_board':
      drawGarnishBoard(g, clampedLevel, s, outline, options.activeTint);
      break;
    case 'doi_chiller':
      drawDoiChiller(g, clampedLevel, s, outline);
      break;
  }
}

function drawMiniShell(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  outline: number,
): void {
  g.fillStyle(SHELL_SHADE, 1);
  g.fillCircle(cx, cy + r * 0.14, r);
  g.fillStyle(SHELL_GOLD, 1);
  g.fillCircle(cx, cy, r * 0.94);
  g.fillStyle(0xf8d78e, 0.72);
  g.fillCircle(cx - r * 0.28, cy - r * 0.28, r * 0.34);
  g.lineStyle(Math.max(1.4, r * 0.16), outline, 1);
  g.strokeCircle(cx, cy, r);
}

function drawShellStagingRack(
  g: Phaser.GameObjects.Graphics,
  level: number,
  s: number,
  outline: number,
): void {
  // Soft counter shadow
  g.fillStyle(0x2d170b, 0.22);
  g.fillRoundedRect(-58 * s, 20 * s, 116 * s, 14 * s, 7 * s);

  // Wooden base tray
  g.fillStyle(WOOD_DARK, 1);
  g.fillRoundedRect(-56 * s, 10 * s, 112 * s, 18 * s, 6 * s);
  g.fillStyle(WOOD_MID, 1);
  g.fillRoundedRect(-54 * s, 4 * s, 108 * s, 16 * s, 6 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-56 * s, 4 * s, 112 * s, 24 * s, 6 * s);

  if (level === 1) {
    // Lv 1: Compact carved teak tray with 2 golden shells in woven cradles
    g.fillStyle(WOOD_LIGHT, 1);
    g.fillRoundedRect(-46 * s, -6 * s, 92 * s, 16 * s, 5 * s);
    g.lineStyle(2 * s, outline, 1);
    g.strokeRoundedRect(-46 * s, -6 * s, 92 * s, 16 * s, 5 * s);

    // Brass corner rivets
    g.fillStyle(BRASS_MID, 1);
    g.fillCircle(-48 * s, 16 * s, 3 * s);
    g.fillCircle(48 * s, 16 * s, 3 * s);

    // Two staged shells
    drawMiniShell(g, -20 * s, -8 * s, 12.5 * s, outline);
    drawMiniShell(g, 20 * s, -8 * s, 12.5 * s, outline);
    return;
  }

  if (level === 2) {
    // Lv 2: Two-tier teak & brass rack holding 3 shells + side brass cracker bar
    g.fillStyle(WOOD_DARK, 1);
    g.fillRoundedRect(-52 * s, -20 * s, 8 * s, 32 * s, 3 * s);
    g.fillRoundedRect(44 * s, -20 * s, 8 * s, 32 * s, 3 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeRoundedRect(-52 * s, -20 * s, 8 * s, 32 * s, 3 * s);
    g.strokeRoundedRect(44 * s, -20 * s, 8 * s, 32 * s, 3 * s);

    // Upper shelf plank
    g.fillStyle(WOOD_LIGHT, 1);
    g.fillRoundedRect(-48 * s, -12 * s, 96 * s, 12 * s, 4 * s);
    g.lineStyle(2 * s, outline, 1);
    g.strokeRoundedRect(-48 * s, -12 * s, 96 * s, 12 * s, 4 * s);

    // 3 shells neatly staged
    drawMiniShell(g, -28 * s, -14 * s, 11.5 * s, outline);
    drawMiniShell(g, 0, -14 * s, 11.5 * s, outline);
    drawMiniShell(g, 28 * s, -14 * s, 11.5 * s, outline);

    // Brass batch-crack tapper bar along front
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect(-38 * s, 10 * s, 76 * s, 7 * s, 3.5 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-38 * s, 10 * s, 76 * s, 7 * s, 3.5 * s);
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillCircle(-32 * s, 13.5 * s, 2.4 * s);
    g.fillCircle(0, 13.5 * s, 2.4 * s);
    g.fillCircle(32 * s, 13.5 * s, 2.4 * s);
    return;
  }

  // Lv 3: Master Staging Tower — mahogany & hammered brass double-deck caddy holding 6 shells + cracker arch
  // Back brass arch
  g.lineStyle(4 * s, BRASS_DARK, 1);
  g.strokeRoundedRect(-50 * s, -34 * s, 100 * s, 46 * s, 14 * s);
  g.lineStyle(2.2 * s, BRASS_LIGHT, 1);
  g.strokeRoundedRect(-48 * s, -32 * s, 96 * s, 44 * s, 12 * s);

  // Two teak decks
  g.fillStyle(WOOD_LIGHT, 1);
  g.fillRoundedRect(-46 * s, -22 * s, 92 * s, 10 * s, 4 * s);
  g.fillRoundedRect(-48 * s, -2 * s, 96 * s, 11 * s, 4 * s);
  g.lineStyle(1.8 * s, outline, 1);
  g.strokeRoundedRect(-46 * s, -22 * s, 92 * s, 10 * s, 4 * s);
  g.strokeRoundedRect(-48 * s, -2 * s, 96 * s, 11 * s, 4 * s);

  // 6 golden shells across two tiers
  for (const xOff of [-28, 0, 28]) {
    drawMiniShell(g, xOff * s, -24 * s, 9.8 * s, outline);
    drawMiniShell(g, xOff * s, -4 * s, 10.4 * s, outline);
  }

  // Polished brass center lever & emblem
  g.fillStyle(BRASS_MID, 1);
  g.fillRoundedRect(-42 * s, 10 * s, 84 * s, 10 * s, 5 * s);
  g.lineStyle(1.8 * s, outline, 1);
  g.strokeRoundedRect(-42 * s, 10 * s, 84 * s, 10 * s, 5 * s);
  g.fillStyle(BRASS_LIGHT, 1);
  g.fillCircle(0, -34 * s, 5.5 * s);
  g.lineStyle(1.6 * s, outline, 1);
  g.strokeCircle(0, -34 * s, 5.5 * s);
}

function drawFillingStation(
  g: Phaser.GameObjects.Graphics,
  level: number,
  s: number,
  outline: number,
): void {
  // Base shadow
  g.fillStyle(0x2d170b, 0.24);
  g.fillRoundedRect(-58 * s, 21 * s, 116 * s, 13 * s, 6 * s);

  // Sturdy wooden stand
  g.fillStyle(WOOD_DARK, 1);
  g.fillRoundedRect(-54 * s, 12 * s, 108 * s, 16 * s, 6 * s);
  g.fillStyle(WOOD_MID, 1);
  g.fillRoundedRect(-50 * s, 8 * s, 100 * s, 12 * s, 5 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-54 * s, 8 * s, 108 * s, 20 * s, 6 * s);

  // Brass support pillars
  g.fillStyle(BRASS_DARK, 1);
  g.fillRoundedRect(-44 * s, -16 * s, 8 * s, 28 * s, 3 * s);
  g.fillRoundedRect(36 * s, -16 * s, 8 * s, 28 * s, 3 * s);
  g.lineStyle(1.8 * s, outline, 1);
  g.strokeRoundedRect(-44 * s, -16 * s, 8 * s, 28 * s, 3 * s);
  g.strokeRoundedRect(36 * s, -16 * s, 8 * s, 28 * s, 3 * s);

  // Dispensing nozzles below hopper
  const nozzleOffsets =
    level === 1 ? [0] : level === 2 ? [-16, 16] : [-24, 0, 24];
  for (const nx of nozzleOffsets) {
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect((nx - 5) * s, -2 * s, 10 * s, 13 * s, 3 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect((nx - 5) * s, -2 * s, 10 * s, 13 * s, 3 * s);
    // Warm aloo peek drop
    g.fillStyle(FILLING_GOLD, 1);
    g.fillCircle(nx * s, 11.5 * s, 3.2 * s);
  }

  // Main Aloo & Chola hopper body
  const bodyColor = level === 1 ? CLAY_MID : level === 2 ? COPPER_MID : COPPER_LIGHT;
  const rimColor = level === 1 ? BRASS_MID : BRASS_LIGHT;
  g.fillStyle(bodyColor, 1);
  g.fillRoundedRect(-38 * s, -28 * s, 76 * s, 30 * s, 10 * s);
  g.fillStyle(0xffffff, 0.14);
  g.fillRoundedRect(-30 * s, -24 * s, 16 * s, 20 * s, 6 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-38 * s, -28 * s, 76 * s, 30 * s, 10 * s);

  // Visible spiced Aloo & Chola mound at hopper top
  g.fillStyle(FILLING_GOLD, 1);
  g.fillEllipse(0, -28 * s, 64 * s, 14 * s);
  // Chickpea & herb speckles
  g.fillStyle(0x7c4a1d, 1);
  g.fillCircle(-14 * s, -28 * s, 2.6 * s);
  g.fillCircle(9 * s, -29 * s, 2.6 * s);
  g.fillCircle(19 * s, -26 * s, 2.2 * s);
  g.fillStyle(0x4b8f42, 1);
  g.fillCircle(-4 * s, -26 * s, 2.2 * s);
  g.fillCircle(2 * s, -30 * s, 2 * s);
  g.lineStyle(2 * s, outline, 1);
  g.strokeEllipse(0, -28 * s, 64 * s, 14 * s);

  // Brass hopper collar
  g.fillStyle(rimColor, 1);
  g.fillRoundedRect(-40 * s, -16 * s, 80 * s, 7 * s, 3 * s);
  g.lineStyle(1.6 * s, outline, 1);
  g.strokeRoundedRect(-40 * s, -16 * s, 80 * s, 7 * s, 3 * s);

  // Top press plunger / lever evolves by level
  if (level === 1) {
    // Simple wooden plunger handle
    g.fillStyle(WOOD_DARK, 1);
    g.fillRoundedRect(-3.5 * s, -44 * s, 7 * s, 14 * s, 2.5 * s);
    g.fillStyle(WOOD_LIGHT, 1);
    g.fillRoundedRect(-18 * s, -48 * s, 36 * s, 8 * s, 4 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeRoundedRect(-18 * s, -48 * s, 36 * s, 8 * s, 4 * s);
  } else if (level === 2) {
    // Twin-nozzle curved brass press lever on right side
    g.lineStyle(4 * s, BRASS_DARK, 1);
    g.beginPath();
    g.moveTo(36 * s, -18 * s);
    g.lineTo(52 * s, -36 * s);
    g.strokePath();
    g.fillStyle(CLAY_MID, 1);
    g.fillCircle(53 * s, -37 * s, 6 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeCircle(53 * s, -37 * s, 6 * s);
  } else {
    // Lv 3: Precision brass dial gauge + artisan lever bar
    g.fillStyle(0xfff7e8, 1);
    g.fillCircle(0, -12 * s, 8.5 * s);
    g.lineStyle(2 * s, outline, 1);
    g.strokeCircle(0, -12 * s, 8.5 * s);
    g.lineStyle(1.8 * s, COPPER_DARK, 1);
    g.beginPath();
    g.moveTo(0, -12 * s);
    g.lineTo(4.5 * s, -16 * s);
    g.strokePath();

    // Brass press arch & crimson grip knob
    g.lineStyle(4.2 * s, BRASS_MID, 1);
    g.beginPath();
    g.moveTo(38 * s, -18 * s);
    g.lineTo(54 * s, -38 * s);
    g.strokePath();
    g.fillStyle(0xb93b2a, 1);
    g.fillCircle(55 * s, -39 * s, 6.8 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeCircle(55 * s, -39 * s, 6.8 * s);
  }
}

function drawTokDispenser(
  g: Phaser.GameObjects.Graphics,
  level: number,
  s: number,
  outline: number,
  infusionTint?: number,
): void {
  // Base shadow
  g.fillStyle(0x2d170b, 0.24);
  g.fillEllipse(0, 44 * s, 96 * s, 18 * s);

  // Brass drip tray pedestal
  g.fillStyle(WOOD_DARK, 1);
  g.fillRoundedRect(-46 * s, 30 * s, 92 * s, 16 * s, 6 * s);
  g.fillStyle(BRASS_MID, 1);
  g.fillRoundedRect(-40 * s, 26 * s, 80 * s, 9 * s, 4 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-46 * s, 26 * s, 92 * s, 20 * s, 6 * s);

  // Support stand
  g.fillStyle(BRASS_DARK, 1);
  g.fillRoundedRect(-24 * s, 8 * s, 48 * s, 20 * s, 4 * s);
  g.lineStyle(2 * s, outline, 1);
  g.strokeRoundedRect(-24 * s, 8 * s, 48 * s, 20 * s, 4 * s);

  // Vessel body — evolves from clay urn (Lv1) to glass sight-gauge cylinder (Lv2) to ornate brass tower (Lv3)
  if (level === 1) {
    g.fillStyle(CLAY_MID, 1);
    g.fillRoundedRect(-32 * s, -36 * s, 64 * s, 48 * s, 16 * s);
    g.fillStyle(CLAY_DARK, 0.35);
    g.fillRoundedRect(4 * s, -32 * s, 24 * s, 40 * s, 10 * s);
    // Small amber level window
    g.fillStyle(TOK_AMBER, 1);
    g.fillRoundedRect(-10 * s, -24 * s, 20 * s, 24 * s, 8 * s);
    g.fillStyle(TOK_GLOW, 0.7);
    g.fillRoundedRect(-6 * s, -20 * s, 6 * s, 16 * s, 3 * s);
    g.lineStyle(2.2 * s, outline, 1);
    g.strokeRoundedRect(-32 * s, -36 * s, 64 * s, 48 * s, 16 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-10 * s, -24 * s, 20 * s, 24 * s, 8 * s);
  } else {
    // Glass cylinder framed in brass bands
    g.fillStyle(0xf8ede0, 0.85);
    g.fillRoundedRect(-34 * s, -42 * s, 68 * s, 54 * s, 12 * s);
    // Rich amber tamarind tok fill
    g.fillStyle(TOK_AMBER, 1);
    g.fillRoundedRect(-30 * s, -30 * s, 60 * s, 38 * s, 9 * s);
    g.fillStyle(TOK_GLOW, 0.72);
    g.fillRoundedRect(-26 * s, -26 * s, 14 * s, 30 * s, 5 * s);
    // Tamarind & chili flecks floating in tok
    g.fillStyle(0x521d0d, 0.9);
    g.fillCircle(-8 * s, -16 * s, 2.4 * s);
    g.fillCircle(12 * s, -8 * s, 2.8 * s);
    g.fillCircle(4 * s, -22 * s, 2 * s);
    g.fillStyle(0x5ea243, 0.9);
    g.fillCircle(-14 * s, -6 * s, 2.4 * s);

    // Brass collar bands
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect(-36 * s, -42 * s, 72 * s, 9 * s, 4 * s);
    g.fillRoundedRect(-36 * s, 3 * s, 72 * s, 9 * s, 4 * s);
    g.lineStyle(2.2 * s, outline, 1);
    g.strokeRoundedRect(-34 * s, -42 * s, 68 * s, 54 * s, 12 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-36 * s, -42 * s, 72 * s, 9 * s, 4 * s);
    g.strokeRoundedRect(-36 * s, 3 * s, 72 * s, 9 * s, 4 * s);
  }

  // Top dome / Lv 3 botanical infusion chamber
  if (level === 3) {
    // Clear glass botanical infuser dome on top
    g.fillStyle(0xfdf8ef, 0.9);
    g.fillCircle(0, -52 * s, 16 * s);
    g.fillStyle(infusionTint ?? 0x82b844, 0.88);
    g.fillCircle(0, -51 * s, 10 * s);
    g.fillStyle(0xffffff, 0.5);
    g.fillCircle(-4 * s, -55 * s, 3.5 * s);
    g.lineStyle(2 * s, outline, 1);
    g.strokeCircle(0, -52 * s, 16 * s);
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillRoundedRect(-18 * s, -45 * s, 36 * s, 7 * s, 3 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-18 * s, -45 * s, 36 * s, 7 * s, 3 * s);
  } else {
    // Domed copper lid
    g.fillStyle(COPPER_MID, 1);
    g.fillEllipse(0, -39 * s, 56 * s, 16 * s);
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillCircle(0, -49 * s, 5.5 * s);
    g.lineStyle(2 * s, outline, 1);
    g.strokeEllipse(0, -39 * s, 56 * s, 16 * s);
    g.strokeCircle(0, -49 * s, 5.5 * s);
  }

  // Spout(s) and brass levers
  if (level === 1) {
    // Single central brass tap spout
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillRoundedRect(-5 * s, 10 * s, 10 * s, 15 * s, 3 * s);
    g.fillRoundedRect(2 * s, 6 * s, 18 * s, 6 * s, 3 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeRoundedRect(-5 * s, 10 * s, 10 * s, 15 * s, 3 * s);
    g.strokeRoundedRect(2 * s, 6 * s, 18 * s, 6 * s, 3 * s);
  } else {
    // Twin calibrated 1x and 2x brass tap spouts
    for (const [tx, knobColor] of [
      [-16, BRASS_LIGHT],
      [16, 0xc94a30],
    ] as const) {
      g.fillStyle(BRASS_MID, 1);
      g.fillRoundedRect((tx - 4.5) * s, 10 * s, 9 * s, 14 * s, 3 * s);
      g.lineStyle(1.6 * s, outline, 1);
      g.strokeRoundedRect((tx - 4.5) * s, 10 * s, 9 * s, 14 * s, 3 * s);

      // Lever knob
      g.fillStyle(knobColor, 1);
      g.fillCircle(tx * s, 8 * s, 5 * s);
      g.lineStyle(1.5 * s, outline, 1);
      g.strokeCircle(tx * s, 8 * s, 5 * s);
    }
  }
}

function drawGarnishBoard(
  g: Phaser.GameObjects.Graphics,
  level: number,
  s: number,
  outline: number,
  activeTint?: number,
): void {
  const accent = activeTint ?? 0x4f8c47;

  // Soft shadow
  g.fillStyle(0x2d170b, 0.22);
  g.fillRoundedRect(-58 * s, 18 * s, 116 * s, 14 * s, 7 * s);

  // Teak wooden prep board base
  g.fillStyle(WOOD_DARK, 1);
  g.fillRoundedRect(-56 * s, -4 * s, 112 * s, 28 * s, 8 * s);
  g.fillStyle(WOOD_LIGHT, 1);
  g.fillRoundedRect(-54 * s, -12 * s, 108 * s, 28 * s, 8 * s);

  // Subtle wood grain lines
  g.lineStyle(1.2 * s, WOOD_MID, 0.55);
  g.beginPath();
  g.moveTo(-44 * s, 2 * s);
  g.lineTo(44 * s, 2 * s);
  g.moveTo(-38 * s, 9 * s);
  g.lineTo(36 * s, 9 * s);
  g.strokePath();

  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-56 * s, -12 * s, 112 * s, 36 * s, 8 * s);

  // Brass side grip handles on Lv 2+
  if (level >= 2) {
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect(-62 * s, -2 * s, 8 * s, 14 * s, 3 * s);
    g.fillRoundedRect(54 * s, -2 * s, 8 * s, 14 * s, 3 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-62 * s, -2 * s, 8 * s, 14 * s, 3 * s);
    g.strokeRoundedRect(54 * s, -2 * s, 8 * s, 14 * s, 3 * s);
  }

  // Recessed spice / garnish bowls evolve by level (2 -> 3 -> 4 cups)
  const cupLayout: ReadonlyArray<{ x: number; y: number; r: number; fill: number }> =
    level === 1
      ? [
          { x: -20, y: -10, r: 12, fill: accent },
          { x: 20, y: -10, r: 12, fill: 0xb64b6b },
        ]
      : level === 2
        ? [
            { x: -30, y: -11, r: 11, fill: accent },
            { x: 0, y: -12, r: 12, fill: 0x4f9344 },
            { x: 30, y: -11, r: 11, fill: 0xc27b34 },
          ]
        : [
            { x: -34, y: -13, r: 10.5, fill: accent },
            { x: -11, y: -15, r: 10.5, fill: 0xb64b6b },
            { x: 12, y: -15, r: 10.5, fill: 0x4f9344 },
            { x: 35, y: -13, r: 10.5, fill: 0xd8a238 },
          ];

  for (const cup of cupLayout) {
    // Hammered steel/brass bowl
    g.fillStyle(level === 3 ? BRASS_LIGHT : 0xd8cfc4, 1);
    g.fillCircle(cup.x * s, cup.y * s, cup.r * s);
    g.fillStyle(cup.fill, 1);
    g.fillCircle(cup.x * s, cup.y * s, (cup.r - 3) * s);
    g.fillStyle(0xffffff, 0.28);
    g.fillCircle((cup.x - 2.5) * s, (cup.y - 2.5) * s, 2.5 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeCircle(cup.x * s, cup.y * s, cup.r * s);
  }

  // Brass seasoning scoop / shaker bar
  if (level === 1) {
    // Small wooden spoon resting on front of board
    g.fillStyle(WOOD_DARK, 1);
    g.fillRoundedRect(-22 * s, 7 * s, 32 * s, 4 * s, 2 * s);
    g.fillEllipse(14 * s, 9 * s, 12 * s, 7 * s);
  } else if (level === 2) {
    // Brass multi-cup portion spoon
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect(-28 * s, 6 * s, 44 * s, 5 * s, 2.5 * s);
    g.fillCircle(20 * s, 8.5 * s, 5.5 * s);
    g.lineStyle(1.4 * s, outline, 1);
    g.strokeRoundedRect(-28 * s, 6 * s, 44 * s, 5 * s, 2.5 * s);
  } else {
    // Lv 3: Inlaid brass front trim + chef shaker bar
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect(-44 * s, 5 * s, 88 * s, 8 * s, 4 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-44 * s, 5 * s, 88 * s, 8 * s, 4 * s);
    g.fillStyle(BRASS_LIGHT, 1);
    for (const bx of [-28, 0, 28]) {
      g.fillCircle(bx * s, 9 * s, 2.4 * s);
    }
  }
}

function drawDoiChiller(
  g: Phaser.GameObjects.Graphics,
  level: number,
  s: number,
  outline: number,
): void {
  // Base shadow
  g.fillStyle(0x2d170b, 0.24);
  g.fillEllipse(0, 44 * s, 98 * s, 18 * s);

  // Chilled mint-and-brass drip base
  g.fillStyle(CHILLER_DARK, 1);
  g.fillRoundedRect(-48 * s, 28 * s, 96 * s, 18 * s, 7 * s);
  g.fillStyle(CHILLER_LIGHT, 1);
  g.fillRoundedRect(-42 * s, 25 * s, 84 * s, 8 * s, 4 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-48 * s, 25 * s, 96 * s, 21 * s, 7 * s);

  if (level === 1) {
    // Lv 1: Traditional clay matka nestled in chilled sage-teal brass cradle
    g.fillStyle(CHILLER_TEAL, 1);
    g.fillRoundedRect(-36 * s, -12 * s, 72 * s, 38 * s, 12 * s);
    g.lineStyle(2.2 * s, outline, 1);
    g.strokeRoundedRect(-36 * s, -12 * s, 72 * s, 38 * s, 12 * s);

    // Terracotta matka pot emerging at top
    g.fillStyle(CLAY_MID, 1);
    g.fillEllipse(0, -18 * s, 60 * s, 38 * s);
    g.lineStyle(2.2 * s, outline, 1);
    g.strokeEllipse(0, -18 * s, 60 * s, 38 * s);

    // Chilled creamy Sweet Doi inside matka
    g.fillStyle(DOI_CREAM, 1);
    g.fillEllipse(0, -28 * s, 46 * s, 15 * s);
    g.lineStyle(1.8 * s, SOFT_INK, 0.9);
    g.strokeEllipse(0, -28 * s, 46 * s, 15 * s);

    // Single brass spout on front
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillRoundedRect(-5 * s, 8 * s, 10 * s, 16 * s, 3 * s);
    g.lineStyle(1.6 * s, outline, 1);
    g.strokeRoundedRect(-5 * s, 8 * s, 10 * s, 16 * s, 3 * s);
    return;
  }

  if (level === 2) {
    // Lv 2: Cool ceramic & steel chiller body with sight window + 1x / 2x levers
    g.fillStyle(CHILLER_TEAL, 1);
    g.fillRoundedRect(-38 * s, -42 * s, 76 * s, 68 * s, 14 * s);
    g.fillStyle(CHILLER_LIGHT, 0.5);
    g.fillRoundedRect(-32 * s, -36 * s, 16 * s, 54 * s, 8 * s);
    g.lineStyle(2.2 * s, outline, 1);
    g.strokeRoundedRect(-38 * s, -42 * s, 76 * s, 68 * s, 14 * s);

    // Creamy Sweet Doi sight window
    g.fillStyle(DOI_CREAM, 1);
    g.fillRoundedRect(-22 * s, -30 * s, 44 * s, 28 * s, 10 * s);
    g.fillStyle(DOI_SHADE, 1);
    g.fillRoundedRect(-18 * s, -12 * s, 36 * s, 8 * s, 4 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeRoundedRect(-22 * s, -30 * s, 44 * s, 28 * s, 10 * s);

    // Top frost cap & cooling fin detail
    g.fillStyle(DOI_CREAM, 1);
    g.fillEllipse(0, -43 * s, 56 * s, 14 * s);
    g.lineStyle(1.8 * s, outline, 1);
    g.strokeEllipse(0, -43 * s, 56 * s, 14 * s);

    // Dual 1x and 2x Doi dispenser spouts
    for (const [tx, knob] of [
      [-15, DOI_CREAM],
      [15, BRASS_LIGHT],
    ] as const) {
      g.fillStyle(BRASS_MID, 1);
      g.fillRoundedRect((tx - 4.5) * s, 6 * s, 9 * s, 16 * s, 3 * s);
      g.lineStyle(1.6 * s, outline, 1);
      g.strokeRoundedRect((tx - 4.5) * s, 6 * s, 9 * s, 16 * s, 3 * s);
      g.fillStyle(knob, 1);
      g.fillCircle(tx * s, 4 * s, 5 * s);
      g.lineStyle(1.5 * s, outline, 1);
      g.strokeCircle(tx * s, 4 * s, 5 * s);
    }
    return;
  }

  // Lv 3: Master Platter Dispenser — distinct chilled Sweet Doi chamber (left) + Tamarind Chutney chamber (right)
  // Left chamber: chilled Sweet Doi (cool ceramic teal)
  g.fillStyle(CHILLER_TEAL, 1);
  g.fillRoundedRect(-44 * s, -44 * s, 54 * s, 70 * s, 12 * s);
  g.fillStyle(DOI_CREAM, 1);
  g.fillRoundedRect(-36 * s, -32 * s, 38 * s, 28 * s, 9 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(-44 * s, -44 * s, 54 * s, 70 * s, 12 * s);
  g.lineStyle(1.6 * s, outline, 1);
  g.strokeRoundedRect(-36 * s, -32 * s, 38 * s, 28 * s, 9 * s);

  // Right chamber: distinct Tamarind Chutney column (warm terracotta/brass)
  g.fillStyle(COPPER_MID, 1);
  g.fillRoundedRect(12 * s, -38 * s, 32 * s, 64 * s, 10 * s);
  g.fillStyle(CHUTNEY_DARK, 1);
  g.fillRoundedRect(17 * s, -28 * s, 22 * s, 26 * s, 7 * s);
  g.fillStyle(CHUTNEY_GLOSS, 0.8);
  g.fillRoundedRect(20 * s, -24 * s, 6 * s, 18 * s, 3 * s);
  g.lineStyle(2.2 * s, outline, 1);
  g.strokeRoundedRect(12 * s, -38 * s, 32 * s, 64 * s, 10 * s);
  g.lineStyle(1.6 * s, outline, 1);
  g.strokeRoundedRect(17 * s, -28 * s, 22 * s, 26 * s, 7 * s);

  // Top brass cooling crown & lid caps
  g.fillStyle(BRASS_LIGHT, 1);
  g.fillRoundedRect(-38 * s, -50 * s, 42 * s, 8 * s, 4 * s);
  g.fillRoundedRect(15 * s, -44 * s, 26 * s, 7 * s, 3.5 * s);
  g.lineStyle(1.6 * s, outline, 1);
  g.strokeRoundedRect(-38 * s, -50 * s, 42 * s, 8 * s, 4 * s);
  g.strokeRoundedRect(15 * s, -44 * s, 26 * s, 7 * s, 3.5 * s);

  // Spouts: Twin Doi spouts on left + slender Chutney ribbon spout on right
  for (const [tx, knob] of [
    [-28, DOI_CREAM],
    [-6, BRASS_LIGHT],
    [28, CHUTNEY_GLOSS],
  ] as const) {
    g.fillStyle(BRASS_MID, 1);
    g.fillRoundedRect((tx - 4) * s, 6 * s, 8 * s, 16 * s, 3 * s);
    g.lineStyle(1.5 * s, outline, 1);
    g.strokeRoundedRect((tx - 4) * s, 6 * s, 8 * s, 16 * s, 3 * s);
    g.fillStyle(knob, 1);
    g.fillCircle(tx * s, 4 * s, 4.8 * s);
    g.lineStyle(1.4 * s, outline, 1);
    g.strokeCircle(tx * s, 4 * s, 4.8 * s);
  }
}
