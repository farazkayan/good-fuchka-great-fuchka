import Phaser from 'phaser';
import { FONTS } from '../../game/constants';
import { RENDER_BAND_LIMITS_25D } from './depthSorter25d';
import {
  buildWalkableFloorPolygon,
  type FloorObjectRuntimeState,
} from './floorModel25d';

/**
 * Toggleable development debug overlay showing:
 * - Walkable dining floor polygon
 * - Each floor object's sprite bounds (warm gold)
 * - Shadow footprint bounds (soft violet)
 * - Sorting baseline (bright coral horizontal line at `sortingBaselineY`)
 * - Physical floor-contact anchor crosshair `(worldX, worldY)`
 * - Compact label with sort depth and coordinates
 *
 * Hidden by default (`enabled = false`) so the restaurant canvas stays spotless.
 */
export class DebugAnchorsOverlay25D {
  private readonly scene: Phaser.Scene;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();
  private readonly legendText: Phaser.GameObjects.Text;
  private enabled = false;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.graphics = scene.add
      .graphics()
      .setDepth(RENDER_BAND_LIMITS_25D.DEBUG_OVERLAY)
      .setVisible(false);

    this.legendText = scene.add
      .text(
        14,
        12,
        'DEBUG ANCHORS:  + Floor Centroid   • Foot Contacts   — Sort Baseline   [ ] Object Bounds   [ ] Shadow Bounds',
        {
          fontFamily: FONTS.UI,
          fontSize: '12px',
          fontStyle: '700',
          color: '#FFF6E8',
          backgroundColor: 'rgba(26, 17, 13, 0.86)',
          padding: { x: 8, y: 5 },
        },
      )
      .setDepth(RENDER_BAND_LIMITS_25D.DEBUG_OVERLAY + 2)
      .setVisible(false);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(
    enabled: boolean,
    objects: readonly FloorObjectRuntimeState[],
    draggedId: string | null = null,
  ): void {
    this.enabled = enabled;
    this.graphics.setVisible(enabled);
    this.legendText.setVisible(enabled);
    if (!enabled) {
      this.graphics.clear();
      for (const label of this.labels.values()) {
        label.setVisible(false);
      }
      return;
    }
    this.redraw(objects, draggedId);
  }

  public redraw(
    objects: readonly FloorObjectRuntimeState[],
    draggedId: string | null = null,
  ): void {
    if (!this.enabled) return;

    const g = this.graphics;
    g.clear();

    // 1. Walkable floor boundary polygon (soft mint/cyan)
    const floorPoly = buildWalkableFloorPolygon();
    if (floorPoly.length >= 3) {
      g.fillStyle(0x4fd1c5, 0.08);
      g.beginPath();
      g.moveTo(floorPoly[0]!.x, floorPoly[0]!.y);
      for (let i = 1; i < floorPoly.length; i++) {
        g.lineTo(floorPoly[i]!.x, floorPoly[i]!.y);
      }
      g.closePath();
      g.fillPath();

      g.lineStyle(1.6, 0x5eead4, 0.72);
      g.strokePath();
    }

    const seenIds = new Set<string>();

    for (const obj of objects) {
      seenIds.add(obj.spec.id);
      const isDragged = obj.spec.id === draggedId;
      const { interactionRect: r, shadowBounds: s } = obj;

      // 2. Shadow footprint bounds (violet)
      if (s) {
        g.lineStyle(1.3, 0xc084fc, 0.82);
        g.strokeRect(s.x, s.y, s.width, s.height);
      }

      // 3. Object display / interaction bounds (warm amber/gold, brighter when dragged)
      g.lineStyle(isDragged ? 2.4 : 1.3, isDragged ? 0xfef08a : 0xfbbf24, 0.88);
      g.strokeRect(r.x, r.y, r.width, r.height);

      // 4. Horizontal sorting baseline at `obj.sortingBaselineY` (coral-red)
      const baseHalfW = Math.max(24, Math.min(64, r.width * 0.45));
      g.lineStyle(2, 0xfb7185, 0.92);
      g.beginPath();
      g.moveTo(obj.worldX - baseHalfW, obj.sortingBaselineY);
      g.lineTo(obj.worldX + baseHalfW, obj.sortingBaselineY);
      g.strokePath();

      // 4b. Individual measured leg/base foot-contact points (bright sky-cyan dots)
      for (const foot of obj.footContactsWorld) {
        g.fillStyle(0x38bdf8, 0.96);
        g.fillCircle(foot.x, foot.y, 3.1);
        g.lineStyle(1.2, 0x1a110d, 1);
        g.strokeCircle(foot.x, foot.y, 3.1);
      }

      // 5. Physical floor-contact centroid crosshair `(worldX, worldY)` (bright emerald/gold)
      g.fillStyle(isDragged ? 0xfef08a : 0x34d399, 1);
      g.fillCircle(obj.worldX, obj.worldY, isDragged ? 5.2 : 3.8);
      g.lineStyle(1.5, 0x1a110d, 1);
      g.strokeCircle(obj.worldX, obj.worldY, isDragged ? 5.2 : 3.8);

      // Crosshair ticks
      g.lineStyle(1.3, 0xecfdf5, 0.95);
      g.beginPath();
      g.moveTo(obj.worldX - 7, obj.worldY);
      g.lineTo(obj.worldX + 7, obj.worldY);
      g.moveTo(obj.worldX, obj.worldY - 7);
      g.lineTo(obj.worldX, obj.worldY + 7);
      g.strokePath();

      // 6. Compact readable tag
      let label = this.labels.get(obj.spec.id);
      if (!label) {
        label = this.scene.add
          .text(0, 0, '', {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '10px',
            fontStyle: '700',
            color: '#FFFBEB',
            backgroundColor: 'rgba(24, 15, 11, 0.84)',
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5, 0)
          .setDepth(RENDER_BAND_LIMITS_25D.DEBUG_OVERLAY + 1);
        this.labels.set(obj.spec.id, label);
      }

      const shortId = obj.spec.id
        .replace('tabletop_', 'top:')
        .replace('chair_', 'ch:')
        .replace('table_', 'tbl:')
        .replace('plant_', 'plt:')
        .replace('bench_', 'bnc:');
      label
        .setText(`${shortId} y=${Math.round(obj.sortingBaselineY)} z=${obj.renderDepth.toFixed(2)}`)
        .setPosition(
          Math.max(76, Math.min(1204, obj.worldX)),
          Math.min(694, obj.worldY + 7),
        )
        .setVisible(true);
    }

    for (const [id, label] of this.labels) {
      if (!seenIds.has(id)) {
        label.setVisible(false);
      }
    }
  }

  public destroy(): void {
    this.graphics.destroy();
    this.legendText.destroy();
    for (const label of this.labels.values()) {
      label.destroy();
    }
    this.labels.clear();
  }
}
