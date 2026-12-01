/**
 * Key-based Sprite Asset Loader.
 *
 * All rendering code requests sprites exclusively by string key (e.g. `player.down.0`,
 * `village.house`, `tile.grass`). In Stage 1, keys resolve to generated placeholder
 * canvases. In later stages, call `loadSpriteSheet` or `registerImage` with PNG URLs
 * for the same keys—zero game logic needs to change.
 */

export type SpriteDrawable = HTMLCanvasElement | HTMLImageElement;

export interface SpriteRegion {
  readonly source: SpriteDrawable;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

export interface SpriteSheetSlice {
  readonly key: string;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

export class AssetLoader {
  private readonly sprites = new Map<string, SpriteRegion>();

  /** Register a full canvas or image under a sprite key. */
  public register(key: string, source: SpriteDrawable): void {
    const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    this.sprites.set(key, { source, sx: 0, sy: 0, sw, sh });
  }

  /** Register a sub-rectangle of a sprite sheet under a sprite key. */
  public registerRegion(key: string, region: SpriteRegion): void {
    this.sprites.set(key, region);
  }

  /**
   * Future-ready helper: load an external PNG sprite sheet and slice it into named keys.
   * Overwrites any placeholder registered under the same key.
   */
  public async loadSpriteSheet(
    url: string,
    slices: readonly SpriteSheetSlice[],
  ): Promise<void> {
    const img = await this.loadImage(url);
    for (const slice of slices) {
      this.sprites.set(slice.key, {
        source: img,
        sx: slice.sx,
        sy: slice.sy,
        sw: slice.sw,
        sh: slice.sh,
      });
    }
  }

  /** Check whether a sprite key is registered. */
  public has(key: string): boolean {
    return this.sprites.has(key);
  }

  /** Retrieve a sprite region by key, throwing early if a key is misspelled. */
  public get(key: string): SpriteRegion {
    const region = this.sprites.get(key);
    if (!region) {
      throw new Error(`AssetLoader: missing sprite key "${key}"`);
    }
    return region;
  }

  /** Draw a sprite by key snapped to integer pixel coordinates. */
  public draw(
    ctx: CanvasRenderingContext2D,
    key: string,
    dx: number,
    dy: number,
  ): void {
    const sprite = this.get(key);
    ctx.drawImage(
      sprite.source,
      sprite.sx,
      sprite.sy,
      sprite.sw,
      sprite.sh,
      Math.round(dx),
      Math.round(dy),
      sprite.sw,
      sprite.sh,
    );
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`AssetLoader: failed to load "${url}"`));
      img.src = url;
    });
  }
}
