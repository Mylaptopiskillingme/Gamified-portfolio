/**
 * Key-based Sprite Asset Loader with URL Image Caching.
 *
 * All rendering code requests sprites exclusively by string key (e.g.
 * `player.base.down.idle.0`, `player.hair.red.down.walk.2`, `player.shadow`).
 * Loaded `HTMLImageElement`s are cached by URL so dropping a replacement PNG
 * into `src/assets/sprites/` updates the game with zero code changes.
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

export interface GridSheetOptions {
  readonly cols: number;
  readonly rows: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly keyForCell: (col: number, row: number) => string | null;
}

export class AssetLoader {
  private readonly sprites = new Map<string, SpriteRegion>();
  private readonly imageCache = new Map<string, Promise<HTMLImageElement>>();
  private readonly dataUrlCache = new Map<string, string>();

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

  /** Load an external PNG sprite sheet and slice explicit sub-rectangles into named keys. */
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

  /** Load an external PNG sprite sheet laid out on a uniform grid and register cells by key. */
  public async loadGridSheet(
    url: string,
    options: GridSheetOptions,
  ): Promise<void> {
    const img = await this.loadImage(url);
    for (let row = 0; row < options.rows; row++) {
      for (let col = 0; col < options.cols; col++) {
        const key = options.keyForCell(col, row);
        if (!key) continue;
        this.sprites.set(key, {
          source: img,
          sx: col * options.frameWidth,
          sy: row * options.frameHeight,
          sw: options.frameWidth,
          sh: options.frameHeight,
        });
      }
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

  /** Draw a sprite by key snapped to integer pixel coordinates (optionally scaled nearest-neighbour). */
  public draw(
    ctx: CanvasRenderingContext2D,
    key: string,
    dx: number,
    dy: number,
    dw?: number,
    dh?: number,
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
      dw !== undefined ? Math.round(dw) : sprite.sw,
      dh !== undefined ? Math.round(dh) : sprite.sh,
    );
  }

  /** Draw a sub-region of a sprite (e.g. upper torso+head of rider) at integer pixels. */
  public drawCropped(
    ctx: CanvasRenderingContext2D,
    key: string,
    dx: number,
    dy: number,
    cropW: number,
    cropH: number,
  ): void {
    const sprite = this.get(key);
    const sw = Math.min(sprite.sw, cropW);
    const sh = Math.min(sprite.sh, cropH);
    ctx.drawImage(
      sprite.source,
      sprite.sx,
      sprite.sy,
      sw,
      sh,
      Math.round(dx),
      Math.round(dy),
      sw,
      sh,
    );
  }

  private readonly outlineCache = new Map<string, HTMLCanvasElement>();

  /**
   * Draw a sprite's 1px silhouette outline (no fill) in a flat palette colour.
   * Used for "near interactable" highlights. The outline canvas is cached per key+colour.
   */
  public drawOutline(
    ctx: CanvasRenderingContext2D,
    key: string,
    dx: number,
    dy: number,
    color: string,
    dw?: number,
    dh?: number,
  ): void {
    const cacheKey = `${key}|${color}`;
    let canvas = this.outlineCache.get(cacheKey);
    if (!canvas) {
      const sprite = this.get(key);
      const w = sprite.sw + 2;
      const h = sprite.sh + 2;
      const src = document.createElement('canvas');
      src.width = w;
      src.height = h;
      const sctx = src.getContext('2d', { willReadFrequently: true });
      canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const octx = canvas.getContext('2d');
      if (sctx && octx) {
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(
          sprite.source,
          sprite.sx,
          sprite.sy,
          sprite.sw,
          sprite.sh,
          1,
          1,
          sprite.sw,
          sprite.sh,
        );
        const data = sctx.getImageData(0, 0, w, h).data;
        const opaque = (x: number, y: number): boolean =>
          x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0;
        octx.fillStyle = color;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (opaque(x, y)) continue;
            if (
              opaque(x - 1, y) ||
              opaque(x + 1, y) ||
              opaque(x, y - 1) ||
              opaque(x, y + 1)
            ) {
              octx.fillRect(x, y, 1, 1);
            }
          }
        }
      }
      this.outlineCache.set(cacheKey, canvas);
    }
    if (dw !== undefined && dh !== undefined) {
      ctx.drawImage(
        canvas,
        Math.round(dx) - 1,
        Math.round(dy) - 1,
        Math.round(dw) + 2,
        Math.round(dh) + 2,
      );
    } else {
      ctx.drawImage(canvas, Math.round(dx) - 1, Math.round(dy) - 1);
    }
  }

  /** Render a sprite key to a cached data URL for crisp HTML shop previews. */
  public getDataUrlForSprite(key: string): string {
    const cached = this.dataUrlCache.get(key);
    if (cached) return cached;

    const sprite = this.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = sprite.sw;
    canvas.height = sprite.sh;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite.source,
        sprite.sx,
        sprite.sy,
        sprite.sw,
        sprite.sh,
        0,
        0,
        sprite.sw,
        sprite.sh,
      );
    }
    const dataUrl = canvas.toDataURL('image/png');
    this.dataUrlCache.set(key, dataUrl);
    return dataUrl;
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    const cached = this.imageCache.get(url);
    if (cached) return cached;

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`AssetLoader: failed to load "${url}"`));
      img.src = url;
    });
    this.imageCache.set(url, promise);
    return promise;
  }
}
