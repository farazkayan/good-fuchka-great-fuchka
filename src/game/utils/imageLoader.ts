/** Loads images on demand and keeps them decoded; resolves to null when one is unavailable. */
export class ImageLoader {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly pending = new Map<string, Promise<HTMLImageElement | null>>();

  public get(url: string): HTMLImageElement | null {
    return this.images.get(url) ?? null;
  }

  public load(url: string): Promise<HTMLImageElement | null> {
    const loaded = this.images.get(url);
    if (loaded) return Promise.resolve(loaded);
    const existing = this.pending.get(url);
    if (existing) return existing;

    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.images.set(url, img);
        this.pending.delete(url);
        resolve(img);
      };
      img.onerror = () => {
        // Not remembered as failed, so a later request can recover from a network drop
        this.pending.delete(url);
        resolve(null);
      };
      img.src = url;
    });
    this.pending.set(url, promise);
    return promise;
  }
}
