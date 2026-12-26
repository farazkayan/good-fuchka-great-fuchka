import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../constants';
import {
  getUpcomingSeasonalRoom,
  type SeasonalRoomImage,
  type SeasonalRoomSelection,
} from '../day/seasonalRoomResolver';
import type { ImageLoader } from '../utils/imageLoader';
import { ROOM_DEPTHS, ROOM_OFFSET_Y } from './counterLayout';

const CROSSFADE_MS = 1400;

/**
 * Shows the painted seasonal dining room behind the counter. The visible image is only
 * replaced once the next one is fully decoded, so time-of-day changes never flash.
 */
export class SeasonalRoomView {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly imageLoader: ImageLoader;
  private current: Phaser.GameObjects.Image | null = null;
  private outgoing: Phaser.GameObjects.Image | null = null;

  public constructor(
    scene: Phaser.Scene,
    offsetX: number,
    imageLoader: ImageLoader,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.imageLoader = imageLoader;
  }

  /** Loads the best available image, or resolves to null when none can be loaded. */
  public async prepare(
    selection: SeasonalRoomSelection,
  ): Promise<SeasonalRoomImage | null> {
    for (const candidate of selection.candidates) {
      if (await this.imageLoader.load(candidate.publicUrl)) {
        return candidate;
      }
      console.warn(
        `[SeasonalRoomView] ${candidate.publicUrl} could not be loaded; trying the next background.`,
      );
    }
    return null;
  }

  public show(
    image: SeasonalRoomImage,
    selection: SeasonalRoomSelection,
    instant: boolean,
  ): void {
    if (this.current?.texture.key !== image.textureKey) {
      this.swapTo(image, instant);
    }
    const upcoming = getUpcomingSeasonalRoom(selection)?.candidates[0];
    if (upcoming) {
      void this.imageLoader.load(upcoming.publicUrl);
    }
  }

  private swapTo(image: SeasonalRoomImage, instant: boolean): void {
    const source = this.imageLoader.get(image.publicUrl);
    if (!source) return;
    // A change that lands mid-fade finishes the earlier fade first.
    this.retire(this.outgoing);
    this.outgoing = null;

    if (!this.scene.textures.exists(image.textureKey)) {
      this.scene.textures.addImage(image.textureKey, source);
    }
    const previous = this.current;
    const next = this.scene.add
      .image(this.offsetX, ROOM_OFFSET_Y, image.textureKey)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(ROOM_DEPTHS.ROOM);
    this.current = next;
    if (!previous) return;
    if (instant) {
      this.retire(previous);
      return;
    }

    this.outgoing = previous;
    next.setDepth(ROOM_DEPTHS.ROOM + 0.1).setAlpha(0);
    this.scene.tweens.add({
      targets: next,
      alpha: 1,
      duration: CROSSFADE_MS,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        next.setDepth(ROOM_DEPTHS.ROOM);
        if (this.outgoing === previous) {
          this.outgoing = null;
          this.retire(previous);
        }
      },
    });
  }

  /** Destroys an image together with its GPU texture; the decoded source stays cached. */
  private retire(image: Phaser.GameObjects.Image | null): void {
    if (!image?.active) return;
    const { key } = image.texture;
    this.scene.tweens.killTweensOf(image);
    image.destroy();
    if (this.current?.active && this.current.texture.key === key) return;
    this.scene.textures.remove(key);
  }
}
