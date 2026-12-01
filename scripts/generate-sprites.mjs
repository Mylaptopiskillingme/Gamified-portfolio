/**
 * Deterministic Pixel-Art PNG Sprite-Sheet Generator (Sub-Phase A).
 *
 * Outputs RGBA PNG sprite sheets under `src/assets/sprites/` using strictly the
 * 32-colour Art Bible palette with opaque (alpha=255) pixels and 1px #14121F outlines.
 * Run via: `npm run generate:sprites`
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SPRITES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'sprites');

const PALETTE = {
  INK: '#14121F',
  WHITE: '#FFFFFF',
  LAVENDER: '#B8B5E6',
  DEEP_LAVENDER: '#8C88C8',
  SUNLIT_SAGE: '#B5D99C',
  SAGE: '#8FBF8A',
  LUSH_GREEN: '#6FA876',
  DEEP_SAGE: '#4B8A66',
  PINE_SHADOW: '#2E5E4E',
  WARM_CREAM: '#F5ECD6',
  SAND: '#E8D8B0',
  WARM_WOOD: '#C8AE7D',
  BARK: '#946F48',
  DEEP_TIMBER: '#5E4234',
  LIGHT_STONE: '#D2D1DE',
  MID_STONE: '#A9A8B8',
  DARK_STONE: '#717087',
  POND_SHIMMER: '#6CC5D9',
  POND_WATER: '#4799B8',
  CORAL_LIGHT: '#F49C84',
  CORAL: '#E8735A',
  CORAL_SHADOW: '#B84B39',
  INDIGO_LIGHT: '#8888EE',
  INDIGO: '#5B5BD6',
  INDIGO_SHADOW: '#3B3B99',
  MINT_LIGHT: '#7CE0C8',
  MINT: '#3FC1A5',
  MINT_SHADOW: '#288C78',
  HAIR_RED: '#D94A4A',
  HAIR_RED_DARK: '#9E2B35',
  HAIR_YELLOW: '#F2C94C',
  HAIR_YELLOW_DARK: '#C9942A',
};

const MASTER_HEX_SET = new Set(Object.values(PALETTE).map((h) => h.toUpperCase()));

function hexToRgba(hex) {
  const normalized = hex.toUpperCase();
  if (!MASTER_HEX_SET.has(normalized)) {
    throw new Error(`Off-palette colour used in sprite generator: ${hex}`);
  }
  const clean = normalized.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
    255,
  ];
}

class PixelSurface {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
  }

  set(x, y, hex) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const [r, g, b, a] = hexToRgba(hex);
    const idx = (iy * this.width + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
  }

  fillRect(x, y, w, h, hex) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x + dx, y + dy, hex);
      }
    }
  }

  drawPattern(ox, oy, rows, legend) {
    for (let y = 0; y < rows.length; y++) {
      const line = rows[y];
      for (let x = 0; x < line.length; x++) {
        const ch = line[x];
        if (ch === '.' || ch === ' ') continue;
        const hex = legend[ch];
        if (!hex) {
          throw new Error(`Unknown pattern legend char "${ch}"`);
        }
        this.set(ox + x, oy + y, hex);
      }
    }
  }
}

/* --- Minimal Deterministic PNG Encoder (CRC32 + IHDR + IDAT + IEND) --- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(surface) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(surface.width, 0);
  ihdr.writeUInt32BE(surface.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = surface.width * 4;
  const raw = Buffer.alloc((stride + 1) * surface.height);
  for (let y = 0; y < surface.height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    Buffer.from(surface.data.buffer, y * stride, stride).copy(raw, rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writePng(filename, surface) {
  fs.mkdirSync(SPRITES_DIR, { recursive: true });
  const outPath = path.join(SPRITES_DIR, filename);
  fs.writeFileSync(outPath, encodePng(surface));
  return outPath;
}

/* --- Sub-Phase A: Player Base (16x24, 6 cols x 4 rows = 96x96) --- */
// Rows: 0=down, 1=up, 2=left, 3=right
// Cols: 0=idle0, 1=idle1, 2=walk0 (left step + bob), 3=walk1 (neutral), 4=walk2 (right step + bob), 5=walk3 (neutral)

const DIRECTIONS = ['down', 'up', 'left', 'right'];

function getFrameOffsets(col) {
  // idle0, idle1 (breath settle +1y torso/head?), walk0 (-1y), walk1 (0), walk2 (-1y), walk3 (0)
  // Better: idle0 is base, idle1 lowers head/shoulders by 1px for cozy breathing, walk0 & walk2 bounce up 1px.
  if (col === 1) return { headDy: 1, bodyDy: 1, legPose: 'idle' };
  if (col === 2) return { headDy: -1, bodyDy: -1, legPose: 'stepA' };
  if (col === 4) return { headDy: -1, bodyDy: -1, legPose: 'stepB' };
  return { headDy: 0, bodyDy: 0, legPose: 'idle' };
}

function drawPlayerCell(surface, cellCol, cellRow, dir) {
  const ox = cellCol * 16;
  const oy = cellRow * 24;
  const { headDy, bodyDy, legPose } = getFrameOffsets(cellCol);

  const headY = 4 + headDy;
  const bodyY = 14 + bodyDy;

  // --- 1. Stubby Legs + Ground Line ---
  // Left/right foot offsets by direction & pose
  if (dir === 'down' || dir === 'up') {
    const leftLift = legPose === 'stepA' ? -1 : 0;
    const rightLift = legPose === 'stepB' ? -1 : 0;

    // Left leg (x=4..6)
    surface.fillRect(ox + 4, oy + 19 + leftLift, 3, 3, PALETTE.INK);
    surface.fillRect(ox + 5, oy + 19 + leftLift, 2, 2, PALETTE.WHITE);
    surface.set(ox + 6, oy + 20 + leftLift, PALETTE.LAVENDER);

    // Right leg (x=9..11)
    surface.fillRect(ox + 9, oy + 19 + rightLift, 3, 3, PALETTE.INK);
    surface.fillRect(ox + 9, oy + 19 + rightLift, 2, 2, PALETTE.LAVENDER);
    surface.set(ox + 10, oy + 20 + rightLift, PALETTE.DEEP_LAVENDER);
  } else if (dir === 'left') {
    if (legPose === 'stepA') {
      // Stride apart
      surface.fillRect(ox + 3, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 4, oy + 19, 2, 2, PALETTE.WHITE);
      surface.fillRect(ox + 9, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 10, oy + 19, 1, 2, PALETTE.LAVENDER);
    } else if (legPose === 'stepB') {
      // Trailing leg raised back
      surface.fillRect(ox + 5, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 6, oy + 19, 2, 2, PALETTE.WHITE);
      surface.fillRect(ox + 10, oy + 18, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 11, oy + 19, 1, 1, PALETTE.LAVENDER);
    } else {
      surface.fillRect(ox + 5, oy + 19, 6, 3, PALETTE.INK);
      surface.fillRect(ox + 6, oy + 19, 3, 2, PALETTE.WHITE);
      surface.fillRect(ox + 9, oy + 19, 1, 2, PALETTE.LAVENDER);
    }
  } else {
    // right
    if (legPose === 'stepA') {
      surface.fillRect(ox + 4, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 5, oy + 19, 1, 2, PALETTE.WHITE);
      surface.fillRect(ox + 10, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 10, oy + 19, 2, 2, PALETTE.LAVENDER);
    } else if (legPose === 'stepB') {
      surface.fillRect(ox + 3, oy + 18, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 4, oy + 19, 1, 1, PALETTE.WHITE);
      surface.fillRect(ox + 8, oy + 19, 3, 3, PALETTE.INK);
      surface.fillRect(ox + 9, oy + 19, 2, 2, PALETTE.LAVENDER);
    } else {
      surface.fillRect(ox + 5, oy + 19, 6, 3, PALETTE.INK);
      surface.fillRect(ox + 6, oy + 19, 3, 2, PALETTE.WHITE);
      surface.fillRect(ox + 9, oy + 19, 1, 2, PALETTE.LAVENDER);
    }
  }

  // --- 2. Stubby Chibi Body (1px #14121F outline, top-left white, lower-right lavender) ---
  surface.fillRect(ox + 4, oy + bodyY, 8, 6, PALETTE.INK);
  surface.fillRect(ox + 5, oy + bodyY + 1, 6, 4, PALETTE.WHITE);
  // Neck shadow
  surface.fillRect(ox + 5, oy + bodyY + 1, 6, 1, PALETTE.LAVENDER);
  // Lower-right body shading (top-left light source)
  surface.fillRect(ox + 9, oy + bodyY + 2, 2, 3, PALETTE.LAVENDER);
  surface.set(ox + 10, oy + bodyY + 4, PALETTE.DEEP_LAVENDER);
  surface.set(ox + 9, oy + bodyY + 4, PALETTE.DEEP_LAVENDER);

  // Subtle side arm tuck for left/right walk swing
  if (dir === 'left' || dir === 'right') {
    const armShift = legPose === 'stepA' ? 1 : legPose === 'stepB' ? -1 : 0;
    surface.fillRect(ox + 7 + armShift, oy + bodyY + 2, 2, 2, PALETTE.LAVENDER);
  }

  // --- 3. Big Round Chibi Head (10x10 rounded blob) ---
  // Outline
  surface.fillRect(ox + 4, oy + headY, 8, 1, PALETTE.INK);
  surface.fillRect(ox + 3, oy + headY + 1, 10, 8, PALETTE.INK);
  surface.fillRect(ox + 4, oy + headY + 9, 8, 1, PALETTE.INK);

  // White interior
  surface.fillRect(ox + 4, oy + headY + 1, 8, 8, PALETTE.WHITE);

  // Soft lavender shading on right & lower chin (matching reference)
  surface.fillRect(ox + 11, oy + headY + 2, 1, 6, PALETTE.LAVENDER);
  surface.fillRect(ox + 10, oy + headY + 3, 1, 5, PALETTE.LAVENDER);
  surface.fillRect(ox + 5, oy + headY + 8, 6, 1, PALETTE.LAVENDER);
  // Deep lavender bottom-right corner accent
  surface.set(ox + 10, oy + headY + 8, PALETTE.DEEP_LAVENDER);
  surface.set(ox + 11, oy + headY + 7, PALETTE.DEEP_LAVENDER);

  // --- 4. Two Dot Eyes (No mouth) ---
  if (dir === 'down') {
    surface.fillRect(ox + 5, oy + headY + 4, 2, 2, PALETTE.INK);
    surface.fillRect(ox + 9, oy + headY + 4, 2, 2, PALETTE.INK);
  } else if (dir === 'left') {
    surface.fillRect(ox + 4, oy + headY + 4, 1, 2, PALETTE.INK);
    surface.fillRect(ox + 7, oy + headY + 4, 2, 2, PALETTE.INK);
  } else if (dir === 'right') {
    surface.fillRect(ox + 7, oy + headY + 4, 2, 2, PALETTE.INK);
    surface.fillRect(ox + 11, oy + headY + 4, 1, 2, PALETTE.INK);
  } else {
    // Back of head: extra soft lavender shading, no eyes
    surface.fillRect(ox + 4, oy + headY + 6, 8, 3, PALETTE.LAVENDER);
    surface.fillRect(ox + 6, oy + headY + 8, 5, 1, PALETTE.DEEP_LAVENDER);
  }
}

function buildPlayerBaseSheet() {
  const surface = new PixelSurface(96, 96);
  for (let row = 0; row < DIRECTIONS.length; row++) {
    for (let col = 0; col < 6; col++) {
      drawPlayerCell(surface, col, row, DIRECTIONS[row]);
    }
  }
  return surface;
}

/* --- Hair Variant Overlay Sheets (96x96 matching 16x24 head bob) --- */

const HAIR_PALETTES = {
  red: {
    hi: PALETTE.CORAL_LIGHT,
    mid: PALETTE.HAIR_RED,
    dark: PALETTE.HAIR_RED_DARK,
  },
  blue: {
    hi: PALETTE.INDIGO_LIGHT,
    mid: PALETTE.INDIGO,
    dark: PALETTE.INDIGO_SHADOW,
  },
  yellow: {
    hi: PALETTE.WARM_CREAM,
    mid: PALETTE.HAIR_YELLOW,
    dark: PALETTE.HAIR_YELLOW_DARK,
  },
  green: {
    hi: PALETTE.SUNLIT_SAGE,
    mid: PALETTE.LUSH_GREEN,
    dark: PALETTE.DEEP_SAGE,
  },
};

function getHairPatterns(style) {
  // 12x11 patterns anchored at (ox + 2, oy + headY - 2)
  // Eyes sit at headY + 4..5 -> pattern rows 6..7. Keep eye pixels '.'!
  if (style === 'red') {
    // Tousled bangs + cheeky side tufts
    return {
      down: [
        '....oooo....',
        '..oohmmmoo..',
        '.ohmmmmmmdo.',
        '.ohmmhmmmmdo',
        '.ohmddmhmmdo',
        '.om.o..o.mdo',
        '.oo......oo.',
      ],
      up: [
        '....oooo....',
        '..oohmmmoo..',
        '.ohmmmmmmdo.',
        '.ohmmmmmmmdo',
        '.ommmmmmmmdo',
        '.ommmmmmdddo',
        '.ommmdddddo.',
        '..ommddddoo.',
        '...ooooooo..',
      ],
      left: [
        '....oooo....',
        '..oohmmmoo..',
        '.ohmmmmmmdo.',
        '.ohmmmmmmmdo',
        '.om...mddmdo',
        '......omdddo',
        '.......omddo',
        '........ooo.',
      ],
      right: [
        '....oooo....',
        '..oohmmmoo..',
        '.ohmmmmmmdo.',
        'ohmmmmmmmdo.',
        'ohmmmd...mo.',
        'omddmo......',
        'odddo.......',
        '.ooo........',
      ],
    };
  }

  if (style === 'blue') {
    // Sleek rounded side-part bob
    return {
      down: [
        '...oooooo...',
        '..ohmmmmmo..',
        '.ohmmmmmmdo.',
        '.ohmmddmmdo.',
        '.omd....dmo.',
        '.om......do.',
        '.oo......oo.',
      ],
      up: [
        '...oooooo...',
        '..ohmmmmmo..',
        '.ohmmmmmmdo.',
        '.ohmmmmmmdo.',
        '.ommmmmmmdo.',
        '.ommmmmmddo.',
        '.ommdddddo..',
        '..omddddo...',
        '...ooooo....',
      ],
      left: [
        '...oooooo...',
        '..ohmmmmmo..',
        '.ohmmmmmmdo.',
        '.ohm..mmmdo.',
        '.om...mdddo.',
        '......mdddo.',
        '......odddo.',
        '.......ooo..',
      ],
      right: [
        '...oooooo...',
        '..ohmmmmmo..',
        '.ohmmmmmmdo.',
        '.ohmmm..mdo.',
        '.omddm...mo.',
        '.odddm......',
        '.odddo......',
        '..ooo.......',
      ],
    };
  }

  if (style === 'yellow') {
    // Spiky golden crown tuft
    return {
      down: [
        '..oo..ooo...',
        '.ohmoohmdo..',
        '.ohmmhmmmdo.',
        'ohmmmmmmmmdo',
        '.ommdmmddmo.',
        '.oo......oo.',
      ],
      up: [
        '..oo..ooo...',
        '.ohmoohmdo..',
        '.ohmmhmmmdo.',
        'ohmmmmmmmmdo',
        '.ommmmmmmdo.',
        '.ommmmmmddo.',
        '.ommdddddo..',
        '..ooooooo...',
      ],
      left: [
        '..oo..ooo...',
        '.ohmoohmdo..',
        '.ohmmhmmmdo.',
        'ohmm..mmmdo.',
        '.omo..mdddo.',
        '......odddo.',
        '.......ooo..',
      ],
      right: [
        '...ooo..oo..',
        '..ohmmoohdo.',
        '.ohmmhmmmdo.',
        'ohmmm..mmmdo',
        '.odddm..omo.',
        '.odddo......',
        '..ooo.......',
      ],
    };
  }

  // green: cozy rounded leaf-cap hair
  return {
    down: [
      '...oooooo...',
      '..ohmmmmmo..',
      '.ohmmmmmmmo.',
      '.ohmmhhmddo.',
      '.omd....dmo.',
      '.omo....dmo.',
      '.oo......oo.',
    ],
    up: [
      '...oooooo...',
      '..ohmmmmmo..',
      '.ohmmmmmmmo.',
      '.ohmmmmmmdo.',
      '.ommmmmmmdo.',
      '.ommddddmdo.',
      '.ommdddddo..',
      '..omddddo...',
      '...ooooo....',
    ],
    left: [
      '...oooooo...',
      '..ohmmmmmo..',
      '.ohmmmmmmmo.',
      '.ohm..mmmdo.',
      '.om...mmddo.',
      '......mdddo.',
      '......odddo.',
      '.......ooo..',
    ],
    right: [
      '...oooooo...',
      '..ohmmmmmo..',
      '.ohmmmmmmmo.',
      '.ohmmm..mdo.',
      '.omddm...mo.',
      '.odddm......',
      '.odddo......',
      '..ooo.......',
    ],
  };
}

function buildHairSheet(style) {
  const surface = new PixelSurface(96, 96);
  const colors = HAIR_PALETTES[style];
  const patterns = getHairPatterns(style);
  const legend = {
    o: PALETTE.INK,
    h: colors.hi,
    m: colors.mid,
    d: colors.dark,
  };

  for (let row = 0; row < DIRECTIONS.length; row++) {
    const dir = DIRECTIONS[row];
    const pattern = patterns[dir];
    for (let col = 0; col < 6; col++) {
      const ox = col * 16;
      const oy = row * 24;
      const { headDy } = getFrameOffsets(col);
      surface.drawPattern(ox + 2, oy + 4 + headDy - 2, pattern, legend);
    }
  }
  return surface;
}

/* --- Player FX Sheet (40x8): 16x8 shadow + three 8x8 walk dust puffs --- */

function buildPlayerFxSheet() {
  const surface = new PixelSurface(40, 8);

  // 1. Contact shadow (16x8 at x=0, y=0) — thin dark ground line + soft pine/ink oval
  surface.drawPattern(
    0,
    0,
    [
      '................',
      '................',
      '................',
      '....ssssssss....',
      '..ssiiiiiiiiiss.',
      '...ssiiiiiiiss..',
      '.....sssssss....',
      '................',
    ],
    {
      i: PALETTE.INK,
      s: PALETTE.PINE_SHADOW,
    },
  );

  // 2. fx.dust.0 (8x8 at x=16, y=0)
  surface.drawPattern(
    16,
    0,
    [
      '........',
      '........',
      '..ccc...',
      '.csssc..',
      '.sssss..',
      '..sss...',
      '........',
      '........',
    ],
    {
      c: PALETTE.WARM_CREAM,
      s: PALETTE.SAND,
    },
  );

  // 3. fx.dust.1 (8x8 at x=24, y=0)
  surface.drawPattern(
    24,
    0,
    [
      '........',
      '.cc..c..',
      'css..sc.',
      'sss..ss.',
      '.s....s.',
      '........',
      '........',
      '........',
    ],
    {
      c: PALETTE.WARM_CREAM,
      s: PALETTE.SAND,
    },
  );

  // 4. fx.dust.2 (8x8 at x=32, y=0)
  surface.drawPattern(
    32,
    0,
    [
      '........',
      's.....s.',
      '........',
      '..s..s..',
      '........',
      '........',
      '........',
      '........',
    ],
    {
      s: PALETTE.SAND,
    },
  );

  return surface;
}

/* ============================================================================
 * SUB-PHASE B: VILLAGE TILESET, 3 DISTINCT HOUSES, AND PROPS
 * ========================================================================== */

/** Helper: draw a 1px #14121F outline around every non-transparent pixel inside a bounding box. */
function outlineBox(surface, bx, by, bw, bh, outlineHex = PALETTE.INK) {
  const toOutline = [];
  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      const idx = (y * surface.width + x) * 4;
      if (surface.data[idx + 3] !== 0) continue;
      const dirs = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of dirs) {
        if (nx < bx || nx >= bx + bw || ny < by || ny >= by + bh) continue;
        const nIdx = (ny * surface.width + nx) * 4;
        if (surface.data[nIdx + 3] !== 0) {
          toOutline.push([x, y]);
          break;
        }
      }
    }
  }
  for (const [x, y] of toOutline) {
    surface.set(x, y, outlineHex);
  }
}

/** 1. village_tiles.png (128x48 = 8 cols x 3 rows of 16x16 tiles) */
function buildVillageTilesSheet() {
  const s = new PixelSurface(128, 48);

  const fillGrassBase = (ox, oy) => {
    s.fillRect(ox, oy, 16, 16, PALETTE.SAGE);
    // Subtle lush variation pixels
    s.set(ox + 2, oy + 4, PALETTE.LUSH_GREEN);
    s.set(ox + 11, oy + 12, PALETTE.LUSH_GREEN);
    s.set(ox + 13, oy + 3, PALETTE.SUNLIT_SAGE);
  };

  // (0,0) tile.grass.0 — calm open breathing-room grass
  fillGrassBase(0, 0);

  // (1,0) tile.grass.1 — sunlit V-tufts
  fillGrassBase(16, 0);
  const drawTuft = (tx, ty) => {
    s.set(tx, ty, PALETTE.SUNLIT_SAGE);
    s.set(tx + 2, ty, PALETTE.SUNLIT_SAGE);
    s.set(tx + 1, ty + 1, PALETTE.LUSH_GREEN);
  };
  drawTuft(16 + 4, 4);
  drawTuft(16 + 10, 10);

  // (2,0) tile.grass.2 — taller lush blade cluster
  fillGrassBase(32, 0);
  s.set(32 + 5, 6, PALETTE.SUNLIT_SAGE);
  s.set(32 + 5, 7, PALETTE.LUSH_GREEN);
  s.set(32 + 6, 8, PALETTE.DEEP_SAGE);
  s.set(32 + 7, 6, PALETTE.LUSH_GREEN);
  s.set(32 + 7, 7, PALETTE.DEEP_SAGE);
  s.set(32 + 12, 12, PALETTE.SUNLIT_SAGE);
  s.set(32 + 12, 13, PALETTE.DEEP_SAGE);

  // (3,0) tile.flower.coral — coral wildflowers on sage grass
  fillGrassBase(48, 0);
  const drawFlower = (fx, fy, petal, center) => {
    s.set(fx, fy - 1, petal);
    s.set(fx - 1, fy, petal);
    s.set(fx + 1, fy, petal);
    s.set(fx, fy + 1, petal);
    s.set(fx, fy, center);
    s.set(fx, fy + 2, PALETTE.DEEP_SAGE);
    s.set(fx - 1, fy + 2, PALETTE.LUSH_GREEN);
  };
  drawFlower(48 + 4, 5, PALETTE.CORAL, PALETTE.HAIR_YELLOW);
  drawFlower(48 + 11, 11, PALETTE.CORAL_LIGHT, PALETTE.HAIR_YELLOW);

  // (4,0) tile.flower.yellow — white & golden daisies on sage grass
  fillGrassBase(64, 0);
  drawFlower(64 + 5, 11, PALETTE.WHITE, PALETTE.HAIR_YELLOW);
  drawFlower(64 + 11, 5, PALETTE.HAIR_YELLOW, PALETTE.HAIR_YELLOW_DARK);

  // (5,0) tile.sand.center — warm textured sand path
  const fillSandBase = (ox, oy) => {
    s.fillRect(ox, oy, 16, 16, PALETTE.SAND);
    s.fillRect(ox + 3, oy + 3, 2, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 11, oy + 9, 2, 1, PALETTE.WARM_CREAM);
    s.set(ox + 6, oy + 12, PALETTE.WARM_WOOD);
    s.set(ox + 12, oy + 4, PALETTE.WARM_WOOD);
    s.set(ox + 2, oy + 10, PALETTE.WARM_WOOD);
  };
  fillSandBase(80, 0);

  // (6,0) tile.stone.0 & (7,0) tile.stone.1 — cobblestone plaza tiles
  const drawCobble = (ox, oy, x, y, w, h) => {
    s.fillRect(ox + x, oy + y, w, h, PALETTE.MID_STONE);
    s.fillRect(ox + x, oy + y, w - 1, 1, PALETTE.LIGHT_STONE);
    s.fillRect(ox + x, oy + y, 1, h - 1, PALETTE.LIGHT_STONE);
    s.fillRect(ox + x + 1, oy + y + h - 1, w - 1, 1, PALETTE.DARK_STONE);
    s.fillRect(ox + x + w - 1, oy + y + 1, 1, h - 1, PALETTE.DARK_STONE);
  };
  s.fillRect(96, 0, 16, 16, PALETTE.SAND);
  drawCobble(96, 0, 1, 1, 6, 6);
  drawCobble(96, 0, 8, 1, 7, 5);
  drawCobble(96, 0, 1, 8, 8, 7);
  drawCobble(96, 0, 10, 7, 5, 8);

  s.fillRect(112, 0, 16, 16, PALETTE.SAND);
  drawCobble(112, 0, 1, 1, 8, 5);
  drawCobble(112, 0, 10, 1, 5, 7);
  drawCobble(112, 0, 1, 7, 5, 8);
  drawCobble(112, 0, 7, 9, 8, 6);

  // --- Row 1: Organic Grass-to-Sand Edge Tiles ---
  // (0,1) sand.n
  fillSandBase(0, 16);
  for (let x = 0; x < 16; x++) {
    const depth = 2 + ((x * 5 + 1) % 3 === 0 ? 1 : 0);
    s.fillRect(x, 16, 1, depth, PALETTE.SAGE);
    s.set(x, 16 + depth - 1, PALETTE.LUSH_GREEN);
    s.set(x, 16 + depth, PALETTE.WARM_CREAM);
  }
  // (1,1) sand.s
  fillSandBase(16, 16);
  for (let x = 0; x < 16; x++) {
    const depth = 2 + ((x * 3 + 2) % 3 === 0 ? 1 : 0);
    s.fillRect(16 + x, 32 - depth, 1, depth, PALETTE.SAGE);
    s.set(16 + x, 32 - depth - 1, PALETTE.WARM_WOOD);
    s.set(16 + x, 32 - depth, PALETTE.SUNLIT_SAGE);
  }
  // (2,1) sand.w
  fillSandBase(32, 16);
  for (let y = 0; y < 16; y++) {
    const depth = 2 + ((y * 5) % 3 === 0 ? 1 : 0);
    s.fillRect(32, 16 + y, depth, 1, PALETTE.SAGE);
    s.set(32 + depth - 1, 16 + y, PALETTE.LUSH_GREEN);
    s.set(32 + depth, 16 + y, PALETTE.WARM_CREAM);
  }
  // (3,1) sand.e
  fillSandBase(48, 16);
  for (let y = 0; y < 16; y++) {
    const depth = 2 + ((y * 3 + 1) % 3 === 0 ? 1 : 0);
    s.fillRect(64 - depth, 16 + y, depth, 1, PALETTE.SAGE);
    s.set(64 - depth - 1, 16 + y, PALETTE.WARM_WOOD);
    s.set(64 - depth, 16 + y, PALETTE.SUNLIT_SAGE);
  }

  // Outer rounded sand corners (4,1)=nw, (5,1)=ne, (6,1)=sw, (7,1)=se
  const buildCorner = (ox, oy, isNorth, isWest) => {
    fillGrassBase(ox, oy);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = isWest ? 15 - x : x;
        const dy = isNorth ? 15 - y : y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 12.5) {
          s.set(ox + x, oy + y, PALETTE.SAND);
          if (dist > 11.2) {
            s.set(
              ox + x,
              oy + y,
              isNorth || isWest ? PALETTE.WARM_CREAM : PALETTE.WARM_WOOD,
            );
          }
        }
      }
    }
  };
  buildCorner(64, 16, true, true); // nw
  buildCorner(80, 16, true, false); // ne
  buildCorner(96, 16, false, true); // sw
  buildCorner(112, 16, false, false); // se

  // --- Row 2: Pond Water & Banks (y=32) ---
  const drawWaterFrame = (ox, oy, frame) => {
    s.fillRect(ox, oy, 16, 16, PALETTE.POND_WATER);
    const shift = frame === 0 ? 0 : 3;
    s.fillRect(ox + ((2 + shift) % 12), oy + 4, 4, 1, PALETTE.POND_SHIMMER);
    s.fillRect(ox + ((8 + shift) % 11), oy + 11, 5, 1, PALETTE.POND_SHIMMER);
    s.set(ox + ((3 + shift) % 13), oy + 4, PALETTE.WHITE);
    s.set(ox + ((10 + shift) % 13), oy + 11, PALETTE.WHITE);
  };
  // (0,2) water.0 & (1,2) water.1
  drawWaterFrame(0, 32, 0);
  drawWaterFrame(16, 32, 1);

  // (2,2) pond.n — grass -> stone bank -> water
  fillGrassBase(32, 32);
  s.fillRect(32, 36, 16, 4, PALETTE.MID_STONE);
  s.fillRect(32, 35, 16, 1, PALETTE.LIGHT_STONE);
  s.fillRect(32, 39, 16, 2, PALETTE.DARK_STONE);
  s.fillRect(32, 41, 16, 7, PALETTE.POND_WATER);
  s.fillRect(32, 41, 16, 1, PALETTE.POND_SHIMMER);
  s.fillRect(35, 44, 4, 1, PALETTE.POND_SHIMMER);

  // (3,2) pond.s — water -> foam -> stone edge -> grass
  fillGrassBase(48, 32);
  s.fillRect(48, 32, 16, 9, PALETTE.POND_WATER);
  s.fillRect(48, 40, 16, 1, PALETTE.POND_SHIMMER);
  s.fillRect(48, 41, 16, 2, PALETTE.DARK_STONE);
  s.fillRect(48, 43, 16, 1, PALETTE.SUNLIT_SAGE);
  s.fillRect(52, 35, 4, 1, PALETTE.POND_SHIMMER);

  // (4,2) pond.w — left grass/stone bank into water
  fillGrassBase(64, 32);
  s.fillRect(68, 32, 3, 16, PALETTE.MID_STONE);
  s.fillRect(67, 32, 1, 16, PALETTE.LIGHT_STONE);
  s.fillRect(71, 32, 1, 16, PALETTE.DARK_STONE);
  s.fillRect(72, 32, 8, 16, PALETTE.POND_WATER);
  s.fillRect(72, 32, 1, 16, PALETTE.POND_SHIMMER);

  // (5,2) pond.e — water into right bank
  fillGrassBase(80, 32);
  s.fillRect(80, 32, 8, 16, PALETTE.POND_WATER);
  s.fillRect(87, 32, 1, 16, PALETTE.POND_SHIMMER);
  s.fillRect(88, 32, 1, 16, PALETTE.DARK_STONE);
  s.fillRect(89, 32, 3, 16, PALETTE.MID_STONE);
  s.fillRect(91, 32, 1, 16, PALETTE.LUSH_GREEN);

  // (6,2) lilypad.0 & (7,2) lilypad.1
  const drawLilypad = (ox, oy, frame) => {
    drawWaterFrame(ox, oy, frame);
    s.drawPattern(
      ox + 4,
      oy + 4,
      [
        '..gggg..',
        '.gllggb.',
        'glllgggg',
        'glllgppg',
        'gggggppg',
        '.ggggdg.',
        '..dddd..',
      ],
      {
        l: PALETTE.SUNLIT_SAGE,
        g: PALETTE.SAGE,
        d: PALETTE.DEEP_SAGE,
        b: PALETTE.POND_WATER,
        p: PALETTE.CORAL_LIGHT,
      },
    );
  };
  drawLilypad(96, 32, 0);
  drawLilypad(112, 32, 1);

  return s;
}

/** 2. village_houses.png (360x72 = 5 houses of 72x72) */
function buildVillageHousesSheet() {
  const s = new PixelSurface(360, 72);

  // --- House 0: ABOUT ME — Warm Coral Half-Timber Cottage (ox=0) ---
  {
    const ox = 0;
    // Ground contact shadow
    s.fillRect(ox + 6, 66, 58, 3, PALETTE.PINE_SHADOW);

    // Lower cream & timber walls (x=8..62, y=34..66)
    s.fillRect(ox + 8, 34, 54, 32, PALETTE.WARM_CREAM);
    // Shaded right wall & lower wainscot
    s.fillRect(ox + 54, 34, 8, 32, PALETTE.SAND);
    s.fillRect(ox + 8, 52, 54, 14, PALETTE.SAND);
    // Half-timber wood beams
    s.fillRect(ox + 8, 34, 54, 2, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 8, 51, 54, 2, PALETTE.BARK);
    s.fillRect(ox + 8, 34, 2, 32, PALETTE.BARK);
    s.fillRect(ox + 60, 34, 2, 32, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 41, 34, 2, 18, PALETTE.BARK);

    // Steep pitched Coral Cottage Roof (peak at x=35, y=7 -> eave y=35)
    for (let row = 0; row <= 28; row++) {
      const halfSpan = Math.min(31, 4 + Math.round(row * 0.96));
      const rx = 35 - halfSpan;
      const rw = halfSpan * 2;
      const y = 7 + row;
      // Left sunlit slope -> right shaded slope
      const split = Math.round(rw * 0.52);
      s.fillRect(ox + rx, y, split, 1, PALETTE.CORAL);
      s.fillRect(ox + rx + split, y, rw - split, 1, PALETTE.CORAL_SHADOW);
      // Top-left sunlit highlight & shingle stripes
      if (row % 4 === 0) {
        s.fillRect(ox + rx + 1, y, Math.max(2, split - 2), 1, PALETTE.CORAL_LIGHT);
      }
      s.fillRect(ox + rx, y, 2, 1, PALETTE.CORAL_LIGHT);
    }
    // Roof ridge beam & eave trim
    s.fillRect(ox + 33, 6, 4, 3, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 4, 34, 62, 2, PALETTE.DEEP_TIMBER);

    // Stone chimney on right roof slope
    s.fillRect(ox + 49, 10, 8, 16, PALETTE.MID_STONE);
    s.fillRect(ox + 49, 10, 3, 16, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 55, 10, 2, 16, PALETTE.DARK_STONE);
    s.fillRect(ox + 48, 9, 10, 2, PALETTE.DARK_STONE);

    // Cozy ivy draping over eave above door
    s.drawPattern(
      ox + 16,
      32,
      [
        '..ggg..gggg...',
        '.gllggllggdg..',
        '..ddg.gddg....',
      ],
      { l: PALETTE.SUNLIT_SAGE, g: PALETTE.SAGE, d: PALETTE.DEEP_SAGE },
    );

    // Gable window
    s.fillRect(ox + 31, 18, 8, 9, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 32, 19, 6, 7, PALETTE.POND_WATER);
    s.fillRect(ox + 32, 19, 2, 3, PALETTE.POND_SHIMMER);
    s.set(ox + 33, 20, PALETTE.WHITE);

    // Front cottage door (centered at ox+32 -> x=25..38)
    s.fillRect(ox + 24, 48, 16, 18, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 26, 50, 12, 16, PALETTE.BARK);
    s.fillRect(ox + 27, 51, 9, 14, PALETTE.WARM_WOOD);
    s.fillRect(ox + 35, 57, 2, 2, PALETTE.HAIR_YELLOW);
    // Stone step
    s.fillRect(ox + 23, 66, 18, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 23, 68, 18, 1, PALETTE.DARK_STONE);

    // Right window + coral flowerbox
    s.fillRect(ox + 45, 39, 11, 9, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 46, 40, 9, 7, PALETTE.POND_WATER);
    s.fillRect(ox + 46, 40, 3, 4, PALETTE.POND_SHIMMER);
    s.set(ox + 47, 41, PALETTE.WHITE);
    s.fillRect(ox + 44, 48, 13, 3, PALETTE.BARK);
    s.set(ox + 46, 47, PALETTE.CORAL);
    s.set(ox + 48, 47, PALETTE.HAIR_YELLOW);
    s.set(ox + 51, 47, PALETTE.CORAL_LIGHT);
    s.set(ox + 54, 47, PALETTE.SAGE);

    // Potted plant on left porch
    s.fillRect(ox + 12, 59, 6, 6, PALETTE.CORAL);
    s.fillRect(ox + 11, 53, 8, 6, PALETTE.SAGE);
    s.fillRect(ox + 12, 54, 4, 3, PALETTE.SUNLIT_SAGE);

    outlineBox(s, ox, 0, 72, 69);
  }

  // --- House 1: MY WORK — Indigo Design Gallery / Studio (ox=72) ---
  {
    const ox = 72;
    s.fillRect(ox + 4, 66, 64, 3, PALETTE.PINE_SHADOW);

    // Crisp architectural white/stone facade (x=7..59, y=32..66)
    s.fillRect(ox + 7, 32, 52, 34, PALETTE.WHITE);
    s.fillRect(ox + 51, 32, 8, 34, PALETTE.LIGHT_STONE);
    // Stone base plinth & corner quoins
    s.fillRect(ox + 7, 56, 52, 10, PALETTE.MID_STONE);
    s.fillRect(ox + 7, 55, 52, 1, PALETTE.DARK_STONE);
    for (let q = 34; q < 54; q += 6) {
      s.fillRect(ox + 7, q, 3, 3, PALETTE.LIGHT_STONE);
      s.fillRect(ox + 56, q, 3, 3, PALETTE.MID_STONE);
    }

    // Mansard / Gambrel Indigo Slate Roof with central skylight dormer (y=8..33)
    for (let row = 0; row <= 24; row++) {
      const inset = row < 8 ? Math.round((8 - row) * 1.4) : 0;
      const rx = 5 + inset;
      const rw = 56 - inset * 2;
      const y = 9 + row;
      const split = Math.round(rw * 0.58);
      s.fillRect(ox + rx, y, split, 1, PALETTE.INDIGO);
      s.fillRect(ox + rx + split, y, rw - split, 1, PALETTE.INDIGO_SHADOW);
      if (row % 5 === 0) {
        s.fillRect(ox + rx + 1, y, Math.max(2, split - 2), 1, PALETTE.INDIGO_LIGHT);
      }
      s.fillRect(ox + rx, y, 2, 1, PALETTE.INDIGO_LIGHT);
    }
    // Roof cornice & skylight dormer
    s.fillRect(ox + 4, 32, 58, 2, PALETTE.INDIGO_SHADOW);
    s.fillRect(ox + 25, 13, 16, 12, PALETTE.INDIGO_LIGHT);
    s.fillRect(ox + 27, 15, 12, 8, PALETTE.POND_SHIMMER);
    s.fillRect(ox + 28, 16, 4, 5, PALETTE.WHITE);

    // Wide Indigo Studio Front Door (centered at ox+32 -> x=24..39)
    s.fillRect(ox + 24, 46, 16, 20, PALETTE.INDIGO_SHADOW);
    s.fillRect(ox + 26, 48, 12, 18, PALETTE.INDIGO);
    s.fillRect(ox + 27, 49, 4, 15, PALETTE.INDIGO_LIGHT);
    s.fillRect(ox + 35, 56, 2, 2, PALETTE.HAIR_YELLOW);
    // Stone threshold
    s.fillRect(ox + 22, 66, 20, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 22, 68, 20, 1, PALETTE.DARK_STONE);

    // Large Studio Showcase Window (right of door) + Left Narrow Window
    s.fillRect(ox + 43, 38, 12, 15, PALETTE.INDIGO_SHADOW);
    s.fillRect(ox + 44, 39, 10, 13, PALETTE.POND_WATER);
    s.fillRect(ox + 45, 40, 4, 10, PALETTE.POND_SHIMMER);
    s.fillRect(ox + 45, 40, 2, 4, PALETTE.WHITE);
    s.fillRect(ox + 44, 45, 10, 1, PALETTE.INDIGO_SHADOW);

    s.fillRect(ox + 12, 39, 8, 12, PALETTE.INDIGO_SHADOW);
    s.fillRect(ox + 13, 40, 6, 10, PALETTE.POND_WATER);
    s.fillRect(ox + 13, 40, 2, 5, PALETTE.POND_SHIMMER);

    // Hanging gallery sign bracket on right wall (nod to user's house reference!)
    s.fillRect(ox + 59, 41, 8, 2, PALETTE.DARK_STONE);
    s.fillRect(ox + 61, 43, 7, 7, PALETTE.INDIGO);
    s.fillRect(ox + 62, 44, 5, 5, PALETTE.WARM_CREAM);
    s.fillRect(ox + 63, 45, 3, 3, PALETTE.INDIGO_LIGHT);

    outlineBox(s, ox, 0, 72, 69);
  }

  // --- House 2: HOW I USE AI — Asymmetrical Mint Workshop (ox=144) ---
  {
    const ox = 144;
    s.fillRect(ox + 5, 66, 61, 3, PALETTE.PINE_SHADOW);

    // Asymmetrical walls: taller left workshop bay (x=7..43, y=28..66) + lower right lab bay (x=43..63, y=38..66)
    s.fillRect(ox + 7, 28, 36, 38, PALETTE.WARM_CREAM);
    s.fillRect(ox + 43, 38, 20, 28, PALETTE.SAND);
    // Masonry lower course across both bays
    s.fillRect(ox + 7, 54, 56, 12, PALETTE.MID_STONE);
    s.fillRect(ox + 55, 54, 8, 12, PALETTE.DARK_STONE);
    s.fillRect(ox + 7, 53, 56, 1, PALETTE.DARK_STONE);

    // Left pitched Mint Standing-Seam Roof (x=5..45, y=10..30)
    for (let row = 0; row <= 19; row++) {
      const halfSpan = Math.min(20, 5 + Math.round(row * 0.85));
      const rx = 25 - halfSpan;
      const rw = halfSpan * 2;
      const y = 10 + row;
      const split = Math.round(rw * 0.55);
      s.fillRect(ox + rx, y, split, 1, PALETTE.MINT);
      s.fillRect(ox + rx + split, y, rw - split, 1, PALETTE.MINT_SHADOW);
      s.fillRect(ox + rx, y, 2, 1, PALETTE.MINT_LIGHT);
      // Standing-seam vertical ribs
      for (let seam = rx + 4; seam < rx + rw - 2; seam += 5) {
        s.set(ox + seam, y, seam < rx + split ? PALETTE.MINT_LIGHT : PALETTE.MINT);
      }
    }
    s.fillRect(ox + 5, 29, 40, 2, PALETTE.MINT_SHADOW);

    // Right lower sloped skylight bay roof (x=43..65, y=27..39)
    for (let row = 0; row <= 11; row++) {
      const y = 27 + row;
      const rw = 16 + Math.round(row * 0.55);
      s.fillRect(ox + 43, y, rw, 1, row < 4 ? PALETTE.MINT_LIGHT : PALETTE.MINT);
      s.fillRect(ox + 43 + rw - 3, y, 3, 1, PALETTE.MINT_SHADOW);
    }
    s.fillRect(ox + 43, 38, 22, 2, PALETTE.MINT_SHADOW);

    // Twin workshop exhaust pipes + tiny pixel antenna
    s.fillRect(ox + 47, 17, 4, 10, PALETTE.MID_STONE);
    s.fillRect(ox + 47, 17, 1, 10, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 53, 20, 4, 7, PALETTE.MID_STONE);
    s.fillRect(ox + 15, 7, 2, 9, PALETTE.DARK_STONE);
    s.set(ox + 15, 6, PALETTE.MINT_LIGHT);

    // Glowing round/chamfered Mint Lab Window (right bay)
    s.fillRect(ox + 47, 42, 10, 9, PALETTE.DARK_STONE);
    s.fillRect(ox + 48, 43, 8, 7, PALETTE.MINT_LIGHT);
    s.fillRect(ox + 49, 44, 3, 2, PALETTE.WHITE);
    s.fillRect(ox + 49, 47, 6, 2, PALETTE.MINT);

    // Upper left workshop window
    s.fillRect(ox + 20, 34, 10, 8, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 21, 35, 8, 6, PALETTE.POND_WATER);
    s.fillRect(ox + 21, 35, 3, 3, PALETTE.POND_SHIMMER);

    // Workshop Front Door (centered at ox+29 -> x=22..35)
    s.fillRect(ox + 22, 48, 14, 18, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 24, 50, 10, 16, PALETTE.BARK);
    s.fillRect(ox + 25, 51, 8, 4, PALETTE.MINT_LIGHT);
    s.fillRect(ox + 31, 58, 2, 2, PALETTE.MINT_LIGHT);
    s.fillRect(ox + 21, 66, 16, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 21, 68, 16, 1, PALETTE.DARK_STONE);

    // Wooden supply crate beside right wall
    s.fillRect(ox + 56, 58, 8, 8, PALETTE.WARM_WOOD);
    s.fillRect(ox + 56, 58, 8, 2, PALETTE.WARM_CREAM);
    s.fillRect(ox + 60, 60, 4, 6, PALETTE.BARK);

    outlineBox(s, ox, 0, 72, 69);
  }

  // --- House 3: PET SHOP — Sunny Striped Boutique (ox=216) ---
  {
    const ox = 216;
    s.fillRect(ox + 5, 66, 62, 3, PALETTE.PINE_SHADOW);

    // Cream & lavender facade walls (x=8..62, y=30..66)
    s.fillRect(ox + 8, 30, 54, 36, PALETTE.WARM_CREAM);
    s.fillRect(ox + 54, 30, 8, 36, PALETTE.LAVENDER);
    s.fillRect(ox + 8, 56, 54, 10, PALETTE.LAVENDER);
    s.fillRect(ox + 8, 55, 54, 1, PALETTE.DEEP_LAVENDER);

    // Rounded boutique roof (x=6..64, y=10..30) in warm yellow/coral trim
    for (let row = 0; row <= 19; row++) {
      const inset = row < 5 ? (5 - row) * 2 : 0;
      const rx = 6 + inset;
      const rw = 60 - inset * 2;
      const y = 10 + row;
      s.fillRect(ox + rx, y, rw, 1, PALETTE.HAIR_YELLOW);
      s.fillRect(ox + rx + Math.round(rw * 0.62), y, rw - Math.round(rw * 0.62), 1, PALETTE.HAIR_YELLOW_DARK);
      s.fillRect(ox + rx, y, 2, 1, PALETTE.WARM_CREAM);
    }
    // Cute paw-print roof emblem
    s.fillRect(ox + 32, 14, 8, 8, PALETTE.WHITE);
    s.set(ox + 34, 15, PALETTE.CORAL);
    s.set(ox + 37, 15, PALETTE.CORAL);
    s.fillRect(ox + 34, 17, 4, 3, PALETTE.CORAL);

    // Striped Yellow & White Shop Awning (x=6..64, y=29..37)
    for (let x = 6; x < 64; x++) {
      const stripe = Math.floor((x - 6) / 6) % 2 === 0;
      s.fillRect(ox + x, 29, 1, 7, stripe ? PALETTE.HAIR_YELLOW : PALETTE.WHITE);
      s.set(ox + x, 36, stripe ? PALETTE.HAIR_YELLOW_DARK : PALETTE.LAVENDER);
    }
    s.fillRect(ox + 6, 28, 58, 1, PALETTE.HAIR_YELLOW_DARK);

    // Wide showcase window on right with tiny dog silhouette
    s.fillRect(ox + 42, 40, 14, 12, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 43, 41, 12, 10, PALETTE.POND_WATER);
    s.fillRect(ox + 43, 41, 4, 5, PALETTE.POND_SHIMMER);
    s.fillRect(ox + 46, 46, 5, 4, PALETTE.CORAL);
    s.fillRect(ox + 46, 44, 3, 2, PALETTE.CORAL_LIGHT);

    // Left boutique window
    s.fillRect(ox + 12, 41, 9, 10, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 13, 42, 7, 8, PALETTE.POND_WATER);
    s.fillRect(ox + 13, 42, 2, 4, PALETTE.POND_SHIMMER);

    // Front Pet Shop door (centered at ox+32 -> x=25..38)
    s.fillRect(ox + 25, 47, 14, 19, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 27, 49, 10, 17, PALETTE.CORAL);
    s.fillRect(ox + 28, 50, 8, 6, PALETTE.POND_SHIMMER);
    s.fillRect(ox + 34, 58, 2, 2, PALETTE.HAIR_YELLOW);
    s.fillRect(ox + 24, 66, 16, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 24, 68, 16, 1, PALETTE.DARK_STONE);

    // Coral food bowl by front step
    s.fillRect(ox + 15, 62, 7, 4, PALETTE.CORAL);
    s.fillRect(ox + 16, 62, 5, 1, PALETTE.WARM_CREAM);

    outlineBox(s, ox, 0, 72, 69);
  }

  // --- House 4: THE FARM — Rustic Red Gambrel Barn (ox=288) ---
  {
    const ox = 288;
    s.fillRect(ox + 4, 66, 64, 3, PALETTE.PINE_SHADOW);

    // Red vertical plank barn walls (x=7..63, y=32..66)
    s.fillRect(ox + 7, 32, 56, 34, PALETTE.HAIR_RED);
    s.fillRect(ox + 55, 32, 8, 34, PALETTE.HAIR_RED_DARK);
    // Plank seams
    for (let px = 11; px < 61; px += 5) {
      s.fillRect(ox + px, 33, 1, 32, PALETTE.HAIR_RED_DARK);
    }
    // White corner trim & foundation
    s.fillRect(ox + 7, 33, 2, 33, PALETTE.WHITE);
    s.fillRect(ox + 61, 33, 2, 33, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 7, 63, 56, 3, PALETTE.MID_STONE);

    // Classic Gambrel Barn Roof (y=6..33)
    for (let row = 0; row <= 26; row++) {
      let halfSpan;
      if (row < 9) {
        halfSpan = 6 + row * 2;
      } else {
        halfSpan = Math.min(31, 22 + Math.round((row - 9) * 0.55));
      }
      const rx = 35 - halfSpan;
      const rw = halfSpan * 2;
      const y = 6 + row;
      const split = Math.round(rw * 0.52);
      s.fillRect(ox + rx, y, split, 1, PALETTE.BARK);
      s.fillRect(ox + rx + split, y, rw - split, 1, PALETTE.DEEP_TIMBER);
      s.fillRect(ox + rx, y, 2, 1, PALETTE.WARM_WOOD);
    }
    // Crisp white barn roof fascia trim
    s.fillRect(ox + 4, 32, 62, 2, PALETTE.WHITE);

    // Upper Hayloft Window with X-brace
    s.fillRect(ox + 28, 17, 14, 11, PALETTE.WHITE);
    s.fillRect(ox + 30, 19, 10, 8, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 32, 23, 6, 4, PALETTE.HAIR_YELLOW);

    // Wide Double Barn Door (centered at ox+32 -> x=23..40)
    s.fillRect(ox + 23, 45, 18, 21, PALETTE.WHITE);
    s.fillRect(ox + 25, 47, 14, 19, PALETTE.HAIR_RED_DARK);
    // White barn door X-bracing
    for (let i = 0; i < 12; i++) {
      s.set(ox + 26 + i, 49 + Math.round((i * 14) / 12), PALETTE.WHITE);
      s.set(ox + 37 - i, 49 + Math.round((i * 14) / 12), PALETTE.WHITE);
    }
    s.fillRect(ox + 31, 47, 2, 19, PALETTE.WHITE);
    // Barn stone threshold
    s.fillRect(ox + 22, 66, 20, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 22, 68, 20, 1, PALETTE.DARK_STONE);

    // Golden hay bales stacked on right
    s.fillRect(ox + 48, 56, 11, 10, PALETTE.HAIR_YELLOW);
    s.fillRect(ox + 48, 56, 11, 2, PALETTE.WARM_CREAM);
    s.fillRect(ox + 56, 56, 3, 10, PALETTE.HAIR_YELLOW_DARK);
    s.fillRect(ox + 48, 60, 11, 1, PALETTE.HAIR_YELLOW_DARK);

    outlineBox(s, ox, 0, 72, 69);
  }

  return s;
}

/** 3. village_props.png (128x64 atlas of trees, lampposts, signpost, bench, fences, bushes, rocks) */
function buildVillagePropsSheet() {
  const s = new PixelSurface(128, 64);

  // --- (0,0,32,40) village.tree.oak — Lush round canopy oak ---
  {
    const ox = 0;
    const oy = 0;
    // Ground shadow
    s.fillRect(ox + 7, oy + 36, 18, 3, PALETTE.PINE_SHADOW);
    // Trunk & roots
    s.fillRect(ox + 12, oy + 24, 8, 13, PALETTE.BARK);
    s.fillRect(ox + 12, oy + 24, 2, 13, PALETTE.WARM_WOOD);
    s.fillRect(ox + 17, oy + 24, 3, 13, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 11, oy + 35, 10, 2, PALETTE.DEEP_TIMBER);

    // Layered round leaf clusters (top-left sunlit -> bottom-right shade)
    const drawBlob = (cx, cy, r, col) => {
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          if (x * x + y * y <= r * r + 1) {
            s.set(ox + cx + x, oy + cy + y, col);
          }
        }
      }
    };
    drawBlob(16, 16, 11, PALETTE.DEEP_SAGE);
    drawBlob(15, 14, 10, PALETTE.LUSH_GREEN);
    drawBlob(14, 12, 8, PALETTE.SAGE);
    drawBlob(12, 9, 5, PALETTE.SUNLIT_SAGE);
    drawBlob(20, 18, 5, PALETTE.DEEP_SAGE);
    s.fillRect(ox + 11, oy + 6, 3, 2, PALETTE.SUNLIT_SAGE);
    s.fillRect(ox + 15, oy + 23, 6, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 19, oy + 21, 4, 2, PALETTE.PINE_SHADOW);

    outlineBox(s, ox, oy, 32, 38);
  }

  // --- (32,0,32,40) village.tree.pine — Tiered evergreen pine ---
  {
    const ox = 32;
    const oy = 0;
    s.fillRect(ox + 8, oy + 36, 16, 3, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 13, oy + 27, 6, 10, PALETTE.BARK);
    s.fillRect(ox + 13, oy + 27, 2, 10, PALETTE.WARM_WOOD);
    s.fillRect(ox + 17, oy + 27, 2, 10, PALETTE.DEEP_TIMBER);

    const drawTier = (topY, height, maxHalf) => {
      for (let r = 0; r < height; r++) {
        const half = Math.max(1, Math.round(((r + 1) / height) * maxHalf));
        const y = oy + topY + r;
        s.fillRect(ox + 16 - half, y, half, 1, PALETTE.LUSH_GREEN);
        s.fillRect(ox + 16, y, half, 1, PALETTE.DEEP_SAGE);
        if (r < height - 2) {
          s.fillRect(ox + 16 - half, y, Math.max(1, Math.floor(half / 2)), 1, PALETTE.SAGE);
        }
        if (r === height - 1) {
          s.fillRect(ox + 16 - half, y, half * 2, 1, PALETTE.PINE_SHADOW);
        }
      }
    };
    drawTier(16, 13, 12);
    drawTier(9, 11, 9);
    drawTier(3, 9, 6);
    s.set(ox + 15, oy + 4, PALETTE.SUNLIT_SAGE);

    outlineBox(s, ox, oy, 32, 38);
  }

  // --- (64,0,16,32) village.lamppost — Iron post + warm glowing lantern ---
  {
    const ox = 64;
    const oy = 0;
    s.fillRect(ox + 5, oy + 29, 6, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 6, oy + 26, 4, 4, PALETTE.DARK_STONE);
    s.fillRect(ox + 7, oy + 11, 2, 16, PALETTE.MID_STONE);
    s.set(ox + 7, oy + 12, PALETTE.LIGHT_STONE);
    // Lantern head
    s.fillRect(ox + 5, oy + 4, 6, 7, PALETTE.DARK_STONE);
    s.fillRect(ox + 6, oy + 5, 4, 5, PALETTE.HAIR_YELLOW);
    s.fillRect(ox + 6, oy + 5, 2, 2, PALETTE.WHITE);
    s.fillRect(ox + 4, oy + 3, 8, 2, PALETTE.DARK_STONE);
    s.fillRect(ox + 7, oy + 2, 2, 1, PALETTE.LIGHT_STONE);
    outlineBox(s, ox, oy, 16, 31);
  }

  // --- (80,0,24,24) village.signpost — Crossroads wooden signpost ---
  {
    const ox = 80;
    const oy = 0;
    s.fillRect(ox + 8, oy + 21, 8, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 10, oy + 4, 4, 18, PALETTE.BARK);
    s.fillRect(ox + 10, oy + 4, 1, 18, PALETTE.WARM_WOOD);
    // Upper arrow board (pointing right)
    s.fillRect(ox + 5, oy + 5, 15, 5, PALETTE.WARM_WOOD);
    s.fillRect(ox + 5, oy + 5, 14, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 19, oy + 6, 2, 3, PALETTE.WARM_WOOD);
    s.fillRect(ox + 7, oy + 7, 9, 1, PALETTE.DEEP_TIMBER);
    // Lower arrow board (pointing left)
    s.fillRect(ox + 4, oy + 12, 14, 5, PALETTE.WARM_WOOD);
    s.fillRect(ox + 4, oy + 12, 14, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 3, oy + 13, 1, 3, PALETTE.WARM_WOOD);
    s.fillRect(ox + 7, oy + 14, 8, 1, PALETTE.DEEP_TIMBER);
    outlineBox(s, ox, oy, 24, 23);
  }

  // --- (104,0,24,20) village.bench — Cozy wooden bench ---
  {
    const ox = 104;
    const oy = 0;
    s.fillRect(ox + 2, oy + 16, 20, 2, PALETTE.PINE_SHADOW);
    // Backrest & seat slats
    s.fillRect(ox + 3, oy + 4, 18, 5, PALETTE.WARM_WOOD);
    s.fillRect(ox + 3, oy + 4, 18, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 3, oy + 6, 18, 1, PALETTE.BARK);
    s.fillRect(ox + 2, oy + 10, 20, 4, PALETTE.WARM_WOOD);
    s.fillRect(ox + 2, oy + 10, 20, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 2, oy + 13, 20, 1, PALETTE.BARK);
    // Legs
    s.fillRect(ox + 4, oy + 14, 3, 3, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 17, oy + 14, 3, 3, PALETTE.DEEP_TIMBER);
    outlineBox(s, ox, oy, 24, 19);
  }

  // --- (0,40,16,16) village.fence.h — Horizontal wooden rail fence ---
  {
    const ox = 0;
    const oy = 40;
    s.fillRect(ox, oy + 5, 16, 3, PALETTE.WARM_WOOD);
    s.fillRect(ox, oy + 5, 16, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox, oy + 10, 16, 3, PALETTE.BARK);
    s.fillRect(ox, oy + 10, 16, 1, PALETTE.WARM_WOOD);
    s.fillRect(ox + 2, oy + 2, 4, 13, PALETTE.BARK);
    s.fillRect(ox + 2, oy + 2, 2, 12, PALETTE.WARM_WOOD);
    s.set(ox + 3, oy + 2, PALETTE.WARM_CREAM);
    s.fillRect(ox + 10, oy + 2, 4, 13, PALETTE.BARK);
    s.fillRect(ox + 10, oy + 2, 2, 12, PALETTE.WARM_WOOD);
    s.set(ox + 11, oy + 2, PALETTE.WARM_CREAM);
    outlineBox(s, ox, oy, 16, 16);
  }

  // --- (16,40,16,16) village.fence.post — Single end fence post ---
  {
    const ox = 16;
    const oy = 40;
    s.fillRect(ox + 6, oy + 3, 4, 12, PALETTE.BARK);
    s.fillRect(ox + 6, oy + 3, 2, 11, PALETTE.WARM_WOOD);
    s.fillRect(ox + 6, oy + 2, 4, 1, PALETTE.WARM_CREAM);
    outlineBox(s, ox, oy, 16, 16);
  }

  // --- (32,40,20,16) village.bush — Leafy berry bush ---
  {
    const ox = 32;
    const oy = 40;
    s.fillRect(ox + 3, oy + 13, 14, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 4, oy + 4, 12, 9, PALETTE.LUSH_GREEN);
    s.fillRect(ox + 2, oy + 6, 16, 7, PALETTE.LUSH_GREEN);
    s.fillRect(ox + 4, oy + 4, 8, 5, PALETTE.SAGE);
    s.fillRect(ox + 5, oy + 4, 4, 2, PALETTE.SUNLIT_SAGE);
    s.fillRect(ox + 4, oy + 11, 12, 2, PALETTE.DEEP_SAGE);
    // Tiny coral berries
    s.set(ox + 6, oy + 8, PALETTE.CORAL);
    s.set(ox + 12, oy + 6, PALETTE.CORAL);
    s.set(ox + 14, oy + 10, PALETTE.CORAL_LIGHT);
    outlineBox(s, ox, oy, 20, 15);
  }

  // --- (52,40,20,16) village.rock.lg — Mossy faceted boulder ---
  {
    const ox = 52;
    const oy = 40;
    s.fillRect(ox + 3, oy + 13, 14, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 4, oy + 5, 11, 8, PALETTE.MID_STONE);
    s.fillRect(ox + 3, oy + 7, 14, 6, PALETTE.MID_STONE);
    s.fillRect(ox + 4, oy + 5, 6, 4, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 12, oy + 8, 5, 5, PALETTE.DARK_STONE);
    s.fillRect(ox + 4, oy + 11, 5, 2, PALETTE.SAGE);
    s.set(ox + 5, oy + 10, PALETTE.SUNLIT_SAGE);
    outlineBox(s, ox, oy, 20, 15);
  }

  // --- (72,40,16,12) village.rock.sm — Twin pebbles ---
  {
    const ox = 72;
    const oy = 40;
    s.fillRect(ox + 2, oy + 5, 6, 5, PALETTE.MID_STONE);
    s.fillRect(ox + 2, oy + 5, 3, 2, PALETTE.LIGHT_STONE);
    s.fillRect(ox + 5, oy + 8, 3, 2, PALETTE.DARK_STONE);
    s.fillRect(ox + 10, oy + 7, 4, 3, PALETTE.MID_STONE);
    s.set(ox + 10, oy + 7, PALETTE.LIGHT_STONE);
    outlineBox(s, ox, oy, 16, 12);
  }

  return s;
}

/* ============================================================================
 * PET SHOP (6 DOGS) + FARM MOUNTS (6 ANIMALS) + COINS & STALL PROPS
 * ========================================================================== */

/** Copy a cell horizontally mirrored into (destOx, destOy). */
function mirrorCell(surface, srcOx, srcOy, destOx, destOy, cellW, cellH) {
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const si = ((srcOy + y) * surface.width + (srcOx + x)) * 4;
      const di = ((destOy + y) * surface.width + (destOx + (cellW - 1 - x))) * 4;
      surface.data[di] = surface.data[si];
      surface.data[di + 1] = surface.data[si + 1];
      surface.data[di + 2] = surface.data[si + 2];
      surface.data[di + 3] = surface.data[si + 3];
    }
  }
}

/** Shift a cell's pixels down so its lowest opaque pixel lands exactly on row `cellH - 1`. */
function bottomAlignCell(surface, ox, oy, cellW, cellH) {
  let maxY = -1;
  for (let y = cellH - 1; y >= 0; y--) {
    for (let x = 0; x < cellW; x++) {
      const idx = ((oy + y) * surface.width + (ox + x)) * 4;
      if (surface.data[idx + 3] > 0) {
        maxY = y;
        break;
      }
    }
    if (maxY !== -1) break;
  }
  const shift = cellH - 1 - maxY;
  if (maxY === -1 || shift <= 0) return;

  for (let y = cellH - 1; y >= 0; y--) {
    for (let x = 0; x < cellW; x++) {
      const srcY = y - shift;
      const di = ((oy + y) * surface.width + (ox + x)) * 4;
      if (srcY >= 0) {
        const si = ((oy + srcY) * surface.width + (ox + x)) * 4;
        surface.data[di] = surface.data[si];
        surface.data[di + 1] = surface.data[si + 1];
        surface.data[di + 2] = surface.data[si + 2];
        surface.data[di + 3] = surface.data[si + 3];
      } else {
        surface.data[di] = 0;
        surface.data[di + 1] = 0;
        surface.data[di + 2] = 0;
        surface.data[di + 3] = 0;
      }
    }
  }
}

/** Measure the topmost opaque back/saddle row at x=13..16 inside a cell. */
function measureSaddleY(surface, ox, oy, cellH) {
  for (let y = 0; y < cellH; y++) {
    let hits = 0;
    for (let x = 13; x <= 16; x++) {
      const idx = ((oy + y) * surface.width + (ox + x)) * 4;
      if (surface.data[idx + 3] > 0) hits++;
    }
    if (hits >= 3) return y;
  }
  return Math.floor(cellH / 2);
}

/**
 * 4. pets.png (80x108 = 4 cols x 6 rows of 20x18)
 * Cols: 0=left.0, 1=left.1, 2=right.0, 3=right.1
 * Rows: 0=shepherd, 1=golden, 2=dachshund, 3=corgi, 4=rottweiler, 5=poodle
 */
function buildPetsSheet() {
  const cellW = 20;
  const cellH = 18;
  const s = new PixelSurface(cellW * 4, cellH * 6);

  const drawPetRow = (row, frames, legend) => {
    const oy = row * cellH;
    s.drawPattern(0, oy, frames[0], legend);
    outlineBox(s, 0, oy, cellW, cellH);
    bottomAlignCell(s, 0, oy, cellW, cellH);

    s.drawPattern(cellW, oy, frames[1], legend);
    outlineBox(s, cellW, oy, cellW, cellH);
    bottomAlignCell(s, cellW, oy, cellW, cellH);

    mirrorCell(s, 0, oy, cellW * 2, oy, cellW, cellH);
    mirrorCell(s, cellW, oy, cellW * 3, oy, cellW, cellH);
  };

  // 0: Shepherd (tan coat, dark saddle & muzzle, tall pointed ears)
  drawPetRow(
    0,
    [
      [
        '....................',
        '....................',
        '.....bb.............',
        '....byb.............',
        '...mmbb.............',
        '...mebbbbbb.........',
        '....bbbdddddb.......',
        '.....byddddddbb.....',
        '.....byyydddyb.b....',
        '.....byyyyyyyb......',
        '.....by.byy.by......',
        '.....by.b.b..b......',
        '.....b..b.b..b......',
        '....................',
      ],
      [
        '....................',
        '.....bb.............',
        '....byb.............',
        '...mmbb.............',
        '...mebbbbbb.........',
        '....bbbdddddb..b....',
        '.....byddddddbb.....',
        '.....byyydddyb......',
        '.....byyyyyyyb......',
        '....by..by.by.......',
        '....b...b...b.......',
        '....................',
        '....................',
        '....................',
      ],
    ],
    {
      b: PALETTE.WARM_WOOD,
      y: PALETTE.SAND,
      d: PALETTE.DEEP_TIMBER,
      m: PALETTE.BARK,
      e: PALETTE.INK,
    },
  );

  // 1: Golden (sunny yellow coat, cream chest, floppy golden ear)
  drawPetRow(
    1,
    [
      [
        '....................',
        '....................',
        '....gggg............',
        '...ggeggg...........',
        '..mmggddg...........',
        '...ggggdddggg..d....',
        '....ccgggggggdd.....',
        '.....cggggggggd.....',
        '.....ccggggggg......',
        '.....gg.gg..gg......',
        '.....g..g...g.......',
        '....................',
      ],
      [
        '....................',
        '....gggg............',
        '...ggeggg...........',
        '..mmggddg......d....',
        '...ggggdddgggdd.....',
        '....ccggggggggd.....',
        '.....cgggggggg......',
        '....gg..gg..gg......',
        '....g....g...g......',
        '....................',
        '....................',
        '....................',
      ],
    ],
    {
      g: PALETTE.HAIR_YELLOW,
      d: PALETTE.HAIR_YELLOW_DARK,
      c: PALETTE.WARM_CREAM,
      m: PALETTE.INK,
      e: PALETTE.INK,
    },
  );

  // 2: Dachshund (long low sausage body, short legs, dark muzzle)
  drawPetRow(
    2,
    [
      [
        '....................',
        '....................',
        '....................',
        '....bbbb............',
        '..mmebdd............',
        '...bbdddrrrrrrrr....',
        '....bbrrrrrrrrrrb.r.',
        '.....rrrrrrrrrrrb...',
        '.....rr..rr...rr....',
        '.....r...r....r.....',
        '....................',
      ],
      [
        '....................',
        '....................',
        '....bbbb............',
        '..mmebdd............',
        '...bbdddrrrrrrrr..r.',
        '....bbrrrrrrrrrrb...',
        '.....rrrrrrrrrrrb...',
        '....rr..rr...rr.....',
        '....r....r....r.....',
        '....................',
        '....................',
      ],
    ],
    {
      r: PALETTE.CORAL_SHADOW,
      b: PALETTE.CORAL,
      d: PALETTE.DEEP_TIMBER,
      m: PALETTE.INK,
      e: PALETTE.INK,
    },
  );

  // 3: Corgi (foxy ears, coral-gold coat, crisp white chest & paws)
  drawPetRow(
    3,
    [
      [
        '....................',
        '....................',
        '....c..c............',
        '...coccc............',
        '..mweoooccccc.......',
        '...wwwoooooood......',
        '....wwwoooooood.....',
        '.....wwwooooow......',
        '.....ww..ww.ww......',
        '....................',
      ],
      [
        '....................',
        '....c..c............',
        '...coccc............',
        '..mweoooccccc.......',
        '...wwwoooooood......',
        '....wwwoooooood.....',
        '.....wwwooooow......',
        '....ww..ww..ww......',
        '....................',
        '....................',
      ],
    ],
    {
      o: PALETTE.CORAL,
      c: PALETTE.HAIR_YELLOW,
      d: PALETTE.CORAL_SHADOW,
      w: PALETTE.WHITE,
      m: PALETTE.INK,
      e: PALETTE.INK,
    },
  );

  // 4: Rottweiler (slate-dark coat so 1px ink outline pops, tan cheeks & legs)
  drawPetRow(
    4,
    [
      [
        '....................',
        '....................',
        '....ssss............',
        '...ssesds...........',
        '..mmstttsssss.......',
        '...tttsssssssss.....',
        '....ttssssssssdd....',
        '.....ttsssssssd.....',
        '.....tt..tt..tt.....',
        '.....t...t...t......',
        '....................',
      ],
      [
        '....................',
        '....ssss............',
        '...ssesds...........',
        '..mmstttsssss.......',
        '...tttsssssssss.....',
        '....ttssssssssdd....',
        '.....ttsssssssd.....',
        '....tt..tt...tt.....',
        '....t....t....t.....',
        '....................',
        '....................',
      ],
    ],
    {
      s: PALETTE.DARK_STONE,
      d: PALETTE.INK,
      t: PALETTE.CORAL,
      m: PALETTE.CORAL_SHADOW,
      e: PALETTE.INK,
    },
  );

  // 5: Poodle (fluffy white head & chest puff, pastel coral-lavender coat, pom tail)
  drawPetRow(
    5,
    [
      [
        '....................',
        '....................',
        '....wwww............',
        '...wweww............',
        '..mpppww......ww....',
        '...ppwwwllll..ww....',
        '....pwwwllllllp.....',
        '.....wwllllllp......',
        '.....p..pp..pp......',
        '.....w..w...w.......',
        '....................',
      ],
      [
        '....................',
        '....wwww............',
        '...wweww......ww....',
        '..mpppww......ww....',
        '...ppwwwllllppp.....',
        '....pwwwllllllp.....',
        '.....wwllllllp......',
        '....pp..pp..pp......',
        '....w....w...w......',
        '....................',
        '....................',
      ],
    ],
    {
      w: PALETTE.WHITE,
      p: PALETTE.CORAL_LIGHT,
      l: PALETTE.LAVENDER,
      m: PALETTE.INK,
      e: PALETTE.INK,
    },
  );

  return s;
}

/**
 * 5. mounts.png (336x156 = 12 cols x 6 rows of 28x26)
 * Cols:
 *   0=down.0, 1=down.1, 2=down.2, 3=down.head
 *   4=up.0,   5=up.1,   6=up.2,   7=up.tail
 *   8=left.0, 9=left.1, 10=right.0, 11=right.1
 * Rows: 0=pig, 1=sheep, 2=cow, 3=llama, 4=ostrich, 5=horse
 */
function buildMountsSheet() {
  const cellW = 28;
  const cellH = 26;
  const s = new PixelSurface(cellW * 12, cellH * 6);

  const mountNames = ['pig', 'sheep', 'cow', 'llama', 'ostrich', 'horse'];
  const drawGroundedCell = (col, row, pattern, legend) => {
    const ox = col * cellW;
    const oy = row * cellH;
    s.drawPattern(ox, oy, pattern, legend);
    outlineBox(s, ox, oy, cellW, cellH);
    bottomAlignCell(s, ox, oy, cellW, cellH);
  };
  const drawOverlayCell = (col, row, pattern, legend) => {
    const ox = col * cellW;
    const oy = row * cellH;
    s.drawPattern(ox, oy, pattern, legend);
    outlineBox(s, ox, oy, cellW, cellH);
  };

  const drawMountRow = (row, data, legend) => {
    const oy = row * cellH;
    // Down (front): cols 0..2 body/legs bottom-aligned, col 3 head overlay
    drawGroundedCell(0, row, data.down[0], legend);
    drawGroundedCell(1, row, data.down[1], legend);
    drawGroundedCell(2, row, data.down[2], legend);
    drawOverlayCell(3, row, data.downHead, legend);

    // Up (back): cols 4..6 hindquarters bottom-aligned, col 7 tail overlay
    drawGroundedCell(4, row, data.up[0], legend);
    drawGroundedCell(5, row, data.up[1], legend);
    drawGroundedCell(6, row, data.up[2], legend);
    drawOverlayCell(7, row, data.upTail, legend);

    // Side: cols 8..9 left bottom-aligned, cols 10..11 right mirrored
    drawGroundedCell(8, row, data.left[0], legend);
    drawGroundedCell(9, row, data.left[1], legend);
    mirrorCell(s, cellW * 8, oy, cellW * 10, oy, cellW, cellH);
    mirrorCell(s, cellW * 9, oy, cellW * 11, oy, cellW, cellH);

    const saddleY = measureSaddleY(s, cellW * 8, oy, cellH);
    const frontChestY = measureSaddleY(s, 0, oy, cellH);
    console.log(
      `Mount "${mountNames[row]}" -> side saddleY=${saddleY}, vertical topY=${frontChestY}`,
    );
  };

  const padBottom = (rows) => {
    const pad = Math.max(0, 24 - rows.length);
    return new Array(pad).fill('.'.repeat(28)).concat(rows);
  };

  const overlay = (rowsMap) => {
    const grid = new Array(26).fill('.'.repeat(28));
    for (const [rIdx, str] of Object.entries(rowsMap)) {
      grid[Number(rIdx)] = str;
    }
    return grid;
  };

  // 0: Rosy Pig
  drawMountRow(
    0,
    {
      down: [
        [
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........ppppppppdd.........',
          '.........ppppppppdd.........',
          '.........pppppppddd.........',
          '..........ppddddddd.........',
          '..........pp....pp..........',
          '..........dd....dd..........',
        ],
        [
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........ppppppppdd.........',
          '.........ppppppppdd.........',
          '.........pppppppddd.........',
          '..........ppddddddd.........',
          '..........dd....pp..........',
          '................dd..........',
        ],
        [
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........ppppppppdd.........',
          '.........ppppppppdd.........',
          '.........pppppppddd.........',
          '..........ppddddddd.........',
          '..........pp....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      downHead: overlay({
        13: '.........pp......pp.........',
        14: '..........pphhpppp..........',
        15: '..........pepppppe..........',
        16: '..........pphsshpp..........',
        17: '..........ppehhepp..........',
        18: '...........ssddss...........',
      }),
      up: [
        [
          '........pp........pp........',
          '............................',
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........pppppppddd.........',
          '.........ppppppdddd.........',
          '.........ppdddddddd.........',
          '..........dddddddd..........',
          '..........pp....pp..........',
          '..........dd....dd..........',
        ],
        [
          '........pp........pp........',
          '............................',
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........pppppppddd.........',
          '.........ppppppdddd.........',
          '.........ppdddddddd.........',
          '..........dddddddd..........',
          '..........dd....pp..........',
          '................dd..........',
        ],
        [
          '........pp........pp........',
          '............................',
          '..........pppppppp..........',
          '.........pppppppppp.........',
          '.........pppppppddd.........',
          '.........ppppppdddd.........',
          '.........ppdddddddd.........',
          '..........dddddddd..........',
          '..........pp....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      upTail: overlay({
        17: '............ppp.............',
        18: '............p.d.............',
        19: '.............d..............',
      }),
      left: [
        [
          '......pp...pp...............',
          '.....pppppppp...............',
          '....pphpppppppppppp.........',
          '...sspeppppppppppppp.p......',
          '...ssppppppppppppppdp.......',
          '....pppppppppppppppdd.......',
          '.....ppppddddddddddd........',
          '......pp.pp......pp.........',
          '......dd.dd......dd.........',
        ],
        [
          '......pp...pp...............',
          '.....pppppppp...............',
          '....pphpppppppppppp..p......',
          '...sspeppppppppppppp........',
          '...ssppppppppppppppdp.......',
          '....pppppppppppppppdd.......',
          '.....ppppddddddddddd........',
          '.....pp..pp.....pp..........',
          '.....dd..dd.....dd..........',
        ],
      ].map((rows) => new Array(12).fill('.'.repeat(28)).concat(rows)),
    },
    {
      p: PALETTE.CORAL_LIGHT,
      h: PALETTE.WARM_CREAM,
      d: PALETTE.CORAL,
      s: PALETTE.CORAL,
      e: PALETTE.INK,
    },
  );

  // 1: Cloud Sheep
  drawMountRow(
    1,
    {
      down: [
        [
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........bb....bb..........',
          '..........dd....dd..........',
        ],
        [
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........dd....bb..........',
          '................dd..........',
        ],
        [
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........bb....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      downHead: overlay({
        13: '...........wwwwww...........',
        14: '.........bbffffffbb.........',
        15: '.........b.fefeff.b.........',
        16: '...........ffffff...........',
        17: '...........ffddff...........',
      }),
      up: [
        [
          '........bb........bb........',
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........bb....bb..........',
          '..........dd....dd..........',
        ],
        [
          '........bb........bb........',
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........dd....bb..........',
          '................dd..........',
        ],
        [
          '........bb........bb........',
          '..........wwwwwwww..........',
          '........wwwwwwwwwwww........',
          '........wwwwwwwwwwdd........',
          '........wwwwwwwwwddd........',
          '.........wwwddddddd.........',
          '..........dddddddd..........',
          '..........bb....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      upTail: overlay({
        17: '............wwww............',
        18: '............wwdd............',
      }),
      left: [
        [
          '........wwwwww..............',
          '......wwwwwwwwww............',
          '....bbwwffwwwwwwwww.........',
          '...bbfffefwwwwwwwwwww.......',
          '....bfffffwwwwwwwwwwdd......',
          '.....wwwwwdddddddddwwd......',
          '......wwwwwddddddddd........',
          '.......bb.bb....bb.bb.......',
          '.......dd.dd....dd.dd.......',
        ],
        [
          '......wwwwwwwwww............',
          '....bbwwffwwwwwwwww.........',
          '...bbfffefwwwwwwwwwww.......',
          '....bfffffwwwwwwwwwwdd......',
          '.....wwwwwdddddddddwwd......',
          '......wwwwwddddddddd........',
          '......bb..bb...bb..bb.......',
          '......dd..dd...dd..dd.......',
          '............................',
        ],
      ].map((rows) => new Array(11).fill('.'.repeat(28)).concat(rows)),
    },
    {
      w: PALETTE.WHITE,
      d: PALETTE.LIGHT_STONE,
      f: PALETTE.WARM_CREAM,
      b: PALETTE.BARK,
      e: PALETTE.INK,
    },
  );

  // 2: Spotted Cow
  drawMountRow(
    2,
    {
      down: [
        [
          '.........wwwwdwwwww.........',
          '........wwwdddwwdwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........ww....dw..........',
          '..........dd....dd..........',
        ],
        [
          '.........wwwwdwwwww.........',
          '........wwwdddwwdwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........dd....dw..........',
          '................dd..........',
        ],
        [
          '.........wwwwdwwwww.........',
          '........wwwdddwwdwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........ww....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      downHead: overlay({
        12: '.........h........h.........',
        13: '........dwwwwwwwwwwd........',
        14: '..........wwdwwwwd..........',
        15: '..........wewwwwew..........',
        16: '.........ssssssssss.........',
        17: '.........ssessssess.........',
        18: '..........ssssssss..........',
      }),
      up: [
        [
          '........h..........h........',
          '........dwwwwdwwwwwd........',
          '........wwwwdddwwwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........ww....dw..........',
          '..........dd....dd..........',
        ],
        [
          '........h..........h........',
          '........dwwwwdwwwwwd........',
          '........wwwwdddwwwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........dd....dw..........',
          '................dd..........',
        ],
        [
          '........h..........h........',
          '........dwwwwdwwwwwd........',
          '........wwwwdddwwwww........',
          '........wwddddwwwwdd........',
          '........wwwwwwdddwww........',
          '.........wwwwwwwwdd.........',
          '..........wwddddww..........',
          '..........ww....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      upTail: overlay({
        17: '.............ww.............',
        18: '.............wd.............',
        19: '.............wd.............',
        20: '............ddd.............',
      }),
      left: [
        [
          '.....h....h.................',
          '....dwwwwwwd................',
          '...dwwdwwdwwwwwwwwwww.......',
          '..sswewwwwdwwwwddwwwwd......',
          '..sswwwwwwwwwddddddwwdw.....',
          '...wwwwwwwwddwwwwddwww.w....',
          '....wwwwdddwwwwwwwwddd.w....',
          '.....ww..ww......ww.ww......',
          '.....dd..dd......dd.dd......',
        ],
        [
          '....dwwwwwwd................',
          '...dwwdwwdwwwwwwwwwww.......',
          '..sswewwwwdwwwwddwwwwd......',
          '..sswwwwwwwwwddddddwwdw.....',
          '...wwwwwwwwddwwwwddwww.w....',
          '....wwwwdddwwwwwwwwddd......',
          '....ww...ww.....ww..ww......',
          '....dd...dd.....dd..dd......',
          '............................',
        ],
      ].map((rows) => new Array(11).fill('.'.repeat(28)).concat(rows)),
    },
    {
      w: PALETTE.WHITE,
      d: PALETTE.DARK_STONE,
      s: PALETTE.CORAL_LIGHT,
      h: PALETTE.SAND,
      e: PALETTE.INK,
    },
  );

  // 3: Woolly Llama
  drawMountRow(
    3,
    {
      down: [
        [
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........bb....bb..........',
          '..........dd....dd..........',
        ],
        [
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........dd....bb..........',
          '................dd..........',
        ],
        [
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........bb....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      downHead: overlay({
        9: '........c..........c........',
        10: '........cc........cc........',
        11: '.........c........c.........',
        12: '.........cccccccccc.........',
        13: '..........cccccccc..........',
        14: '..........ceccccec..........',
        15: '..........cssssssc..........',
        16: '..........cssddssc..........',
        17: '...........cccccc...........',
        18: '...........cccccc...........',
        19: '...........ccwwcc...........',
        20: '............wwww............',
      }),
      up: [
        [
          '........c..........c........',
          '........cc........cc........',
          '............................',
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........bb....bb..........',
          '..........dd....dd..........',
        ],
        [
          '........c..........c........',
          '........cc........cc........',
          '............................',
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........dd....bb..........',
          '................dd..........',
        ],
        [
          '........c..........c........',
          '........cc........cc........',
          '............................',
          '..........bbbbbbbb..........',
          '.........bbbbbbbbbb.........',
          '.........bbbbbbdddd.........',
          '.........bbbbbbdddd.........',
          '..........bbdddddd..........',
          '..........bb....bb..........',
          '..........bb....dd..........',
          '..........dd................',
        ],
      ].map(padBottom),
      upTail: overlay({
        16: '............wwww............',
        17: '............wccw............',
        18: '.............cc.............',
      }),
      left: [
        [
          '.....c..c...................',
          '.....c..c...................',
          '.....cccc...................',
          '....sscecc..................',
          '....sscccc..................',
          '.....ccccc..................',
          '.....ccccc..................',
          '.....ccccwbbbbbbbbb.........',
          '.....cccccbbbbbbbbbbbww.....',
          '......bbbbbbbbbbbbbbbw......',
          '......bbbdddddddddddd.......',
          '......bb..bb.....bb.bb......',
          '......dd..dd.....dd.dd......',
        ],
        [
          '.....c..c...................',
          '.....cccc...................',
          '....sscecc..................',
          '....sscccc..................',
          '.....ccccc..................',
          '.....ccccc..................',
          '.....ccccwbbbbbbbbb.........',
          '.....cccccbbbbbbbbbbbww.....',
          '......bbbbbbbbbbbbbbbw......',
          '......bbbdddddddddddd.......',
          '.....bb...bb....bb..bb......',
          '.....dd...dd....dd..dd......',
          '............................',
        ],
      ].map((rows) => new Array(7).fill('.'.repeat(28)).concat(rows)),
    },
    {
      c: PALETTE.WARM_CREAM,
      s: PALETTE.SAND,
      w: PALETTE.WHITE,
      b: PALETTE.WARM_WOOD,
      d: PALETTE.BARK,
      e: PALETTE.INK,
    },
  );

  // 4: Sprint Ostrich
  drawMountRow(
    4,
    {
      down: [
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '...........c....c...........',
          '..........cc....cc..........',
        ],
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '..........cc....c...........',
          '................cc..........',
        ],
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '...........c....cc..........',
          '..........cc................',
        ],
      ].map(padBottom),
      downHead: overlay({
        12: '............cccc............',
        13: '............ceec............',
        14: '...........cppppc...........',
        15: '............pppp............',
        16: '.............cc.............',
        17: '.............cc.............',
        18: '.............cc.............',
        19: '............cccc............',
      }),
      up: [
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '...........c....c...........',
          '..........cc....cc..........',
        ],
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '..........cc....c...........',
          '................cc..........',
        ],
        [
          '..........bbbbbbbb..........',
          '........wbbbbbbbbbbw........',
          '........wbbbbbddddbw........',
          '.........bbbbdddddd.........',
          '..........dddddddd..........',
          '...........c....c...........',
          '...........c....cc..........',
          '..........cc................',
        ],
      ].map(padBottom),
      upTail: overlay({
        16: '............wwww............',
        17: '...........wwccww...........',
        18: '............cccc............',
      }),
      left: [
        [
          '.......ccc..................',
          '......ccec..................',
          '....ppcccc..................',
          '.......cc...................',
          '.......cc...................',
          '.......cc...................',
          '.......ccbbbbbbbbb..........',
          '......ccbbbbbbbbbbbww.......',
          '......bbbbbbbbbbbbbww.......',
          '.......bbbddddddddww........',
          '........dddddddddd..........',
          '.........cc...cc............',
          '.........cc...cc............',
          '........cc....cc............',
        ],
        [
          '......ccc...................',
          '.....ccec...................',
          '...ppcccc...................',
          '......cc....................',
          '......cc....................',
          '......cc....................',
          '......ccbbbbbbbbb...........',
          '.....ccbbbbbbbbbbbww........',
          '.....bbbbbbbbbbbbbww........',
          '......bbbddddddddww.........',
          '.......dddddddddd...........',
          '.......cc.....cc............',
          '......cc.......cc...........',
          '............................',
        ],
      ].map((rows) => new Array(6).fill('.'.repeat(28)).concat(rows)),
    },
    {
      c: PALETTE.WARM_CREAM,
      p: PALETTE.CORAL_LIGHT,
      b: PALETTE.WARM_WOOD,
      d: PALETTE.MID_STONE,
      w: PALETTE.WHITE,
      e: PALETTE.INK,
    },
  );

  // 5: Chestnut Horse
  drawMountRow(
    5,
    {
      down: [
        [
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........bb....bb..........',
          '..........hh....hh..........',
        ],
        [
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........hh....bb..........',
          '................hh..........',
        ],
        [
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........bb....hh..........',
          '..........hh................',
        ],
      ].map(padBottom),
      downHead: overlay({
        10: '........b..........b........',
        11: '........bm........mb........',
        12: '.........bbbmmmmbbb.........',
        13: '..........bbbsbbbb..........',
        14: '..........bebssbeb..........',
        15: '...........bbssbb...........',
        16: '...........ssssss...........',
        17: '...........sessse...........',
        18: '............dddd............',
      }),
      up: [
        [
          '........b..........b........',
          '........bm........mb........',
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........bb....bb..........',
          '..........hh....hh..........',
        ],
        [
          '........b..........b........',
          '........bm........mb........',
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........hh....bb..........',
          '................hh..........',
        ],
        [
          '........b..........b........',
          '........bm........mb........',
          '.........bbbbbbbbbb.........',
          '........bbbbbbbbbbbb........',
          '........bbbbbbdddddd........',
          '........bbbbbbdddddd........',
          '.........bbdddddddd.........',
          '..........bb....bb..........',
          '..........bb....hh..........',
          '..........hh................',
        ],
      ].map(padBottom),
      upTail: overlay({
        16: '............mmmm............',
        17: '............mmdd............',
        18: '............mmdd............',
        19: '............mmdd............',
        20: '.............dd.............',
      }),
      left: [
        [
          '.....b..b...................',
          '....bbbbm...................',
          '...bbebbm...................',
          '..ssbbbbbm..................',
          '...bbbbbmm..................',
          '.....bbbbmmmm...............',
          '.....bbbbbbbbbbbbbb.........',
          '.....bbbbbbbbbbbbbbbbmm.....',
          '......bbbbbbbbbbbbbbbmm.....',
          '......bbbddddddddddddmm.....',
          '......bb..bb.....bb.bmm.....',
          '......bb..bb.....bb..b......',
          '......hh..hh.....hh..h......',
        ],
        [
          '....b..b....................',
          '...bbbbm....................',
          '..bbebbm....................',
          '.ssbbbbbm...................',
          '..bbbbbmm...................',
          '....bbbbmmmm................',
          '....bbbbbbbbbbbbbb..........',
          '....bbbbbbbbbbbbbbbbmm......',
          '.....bbbbbbbbbbbbbbbmm......',
          '.....bbbddddddddddddmm......',
          '....bb...bb....bb...bm......',
          '....hh...hh....hh...h.......',
          '............................',
        ],
      ].map((rows) => new Array(7).fill('.'.repeat(28)).concat(rows)),
    },
    {
      b: PALETTE.BARK,
      s: PALETTE.WARM_WOOD,
      d: PALETTE.DEEP_TIMBER,
      m: PALETTE.DEEP_TIMBER,
      h: PALETTE.DARK_STONE,
      e: PALETTE.INK,
    },
  );

  return s;
}

/** 6. companions_fx.png (112x24): spinning gold coins + pet bed + hay stall + grounded shadows */
function buildCompanionsFxSheet() {
  const s = new PixelSurface(112, 24);

  // coin.0 (0, 0, 12, 12)
  s.drawPattern(
    0,
    0,
    [
      '............',
      '...oooooo...',
      '..oyhhhhyo..',
      '.oyhggggdyo.',
      '.oyhgddgdyo.',
      '.oyhgddgdyo.',
      '.oyhgddgdyo.',
      '.oygdddddyo.',
      '..oddddddo..',
      '...oooooo...',
      '............',
    ],
    {
      o: PALETTE.INK,
      y: PALETTE.HAIR_YELLOW,
      h: PALETTE.WHITE,
      g: PALETTE.HAIR_YELLOW,
      d: PALETTE.HAIR_YELLOW_DARK,
    },
  );

  // coin.1 (12, 0, 12, 12) — narrow spin frame
  s.drawPattern(
    12,
    0,
    [
      '............',
      '....oooo....',
      '...oyhhyo...',
      '...oyhdyo...',
      '...oyhdyo...',
      '...oyhdyo...',
      '...oyhdyo...',
      '...oyddyo...',
      '...oddddo...',
      '....oooo....',
      '............',
    ],
    {
      o: PALETTE.INK,
      y: PALETTE.HAIR_YELLOW,
      h: PALETTE.WHITE,
      d: PALETTE.HAIR_YELLOW_DARK,
    },
  );

  // prop.petbed (24, 0, 24, 18)
  {
    const ox = 24;
    const oy = 0;
    s.fillRect(ox + 2, oy + 4, 20, 12, PALETTE.CORAL);
    s.fillRect(ox + 3, oy + 4, 18, 2, PALETTE.CORAL_LIGHT);
    s.fillRect(ox + 4, oy + 6, 16, 8, PALETTE.WARM_CREAM);
    s.fillRect(ox + 4, oy + 12, 16, 2, PALETTE.SAND);
    s.fillRect(ox + 2, oy + 14, 20, 2, PALETTE.CORAL_SHADOW);
    outlineBox(s, ox, oy, 24, 18);
  }

  // prop.haystall (48, 0, 24, 18)
  {
    const ox = 48;
    const oy = 0;
    s.fillRect(ox + 2, oy + 5, 20, 11, PALETTE.BARK);
    s.fillRect(ox + 2, oy + 5, 20, 2, PALETTE.WARM_WOOD);
    s.fillRect(ox + 4, oy + 7, 16, 7, PALETTE.HAIR_YELLOW);
    s.fillRect(ox + 5, oy + 8, 12, 2, PALETTE.WARM_CREAM);
    s.fillRect(ox + 4, oy + 12, 16, 2, PALETTE.HAIR_YELLOW_DARK);
    outlineBox(s, ox, oy, 24, 18);
  }

  // pet.shadow (72, 0, 16, 6) — compact grounded shadow right under paws
  s.drawPattern(
    72,
    0,
    [
      '................',
      '....ssssssss....',
      '..ssiiiiiiiiss..',
      '..ssiiiiiiiiss..',
      '....ssssssss....',
      '................',
    ],
    {
      i: PALETTE.INK,
      s: PALETTE.PINE_SHADOW,
    },
  );

  // mount.shadow (88, 0, 24, 6) — wide grounded shadow right under hooves
  s.drawPattern(
    88,
    0,
    [
      '........................',
      '....ssssssssssssssss....',
      '..ssiiiiiiiiiiiiiiiiss..',
      '..ssiiiiiiiiiiiiiiiiss..',
      '....ssssssssssssssss....',
      '........................',
    ],
    {
      i: PALETTE.INK,
      s: PALETTE.PINE_SHADOW,
    },
  );

  return s;
}

/* ======================================================================
 * Sub-Phase C: Interiors (interior_tiles.png + interior_props.png)
 * ====================================================================== */

const INK = PALETTE.INK;
const rect = (s, x, y, w, h, c) => s.fillRect(x, y, w, h, c);
const dot = (s, x, y, c) => s.set(x, y, c);

function ellipsePixels(s, cx, cy, rx, ry, pick) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) {
        const c = pick(x - cx, y - cy);
        if (c) s.set(x, y, c);
      }
    }
  }
}

/** Foliage-style blobs: ink outline pass, then shaded fill (light top-left, shade lower-right). */
function drawBlobs(s, ox, oy, blobs, base, light, shade) {
  for (const [cx, cy, rx, ry] of blobs) {
    ellipsePixels(s, ox + cx, oy + cy, rx + 1, ry + 1, () => INK);
  }
  for (const [cx, cy, rx, ry] of blobs) {
    ellipsePixels(s, ox + cx, oy + cy, rx, ry, (dx, dy) => {
      const t = (dx + dy) / (rx + ry);
      if (t > 0.35) return shade;
      if (t < -0.35) return light;
      return base;
    });
  }
}

/** Ink-outlined box with optional top/left highlight and bottom/right shade. */
function frameBox(s, x, y, w, h, fill, light, dark) {
  rect(s, x, y, w, h, INK);
  rect(s, x + 1, y + 1, w - 2, h - 2, fill);
  if (light) {
    rect(s, x + 1, y + 1, w - 2, 1, light);
    rect(s, x + 1, y + 1, 1, h - 2, light);
  }
  if (dark) {
    rect(s, x + 1, y + h - 2, w - 2, 1, dark);
    rect(s, x + w - 2, y + 1, 1, h - 2, dark);
  }
}

function copyRegion(s, sx, sy, w, h, dx, dy) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = ((sy + y) * s.width + (sx + x)) * 4;
      const di = ((dy + y) * s.width + (dx + x)) * 4;
      for (let k = 0; k < 4; k++) s.data[di + k] = s.data[si + k];
    }
  }
}

const ROOM_IDS = ['about', 'work', 'ai', 'petshop', 'farm'];

const ROOM_COLORS = {
  about: { shade: PALETTE.BARK, light: PALETTE.CORAL_LIGHT, base: PALETTE.CORAL, dark: PALETTE.CORAL_SHADOW },
  work: { shade: PALETTE.MID_STONE, light: PALETTE.INDIGO_LIGHT, base: PALETTE.INDIGO, dark: PALETTE.INDIGO_SHADOW },
  ai: { shade: PALETTE.MID_STONE, light: PALETTE.MINT_LIGHT, base: PALETTE.MINT, dark: PALETTE.MINT_SHADOW },
  petshop: { shade: PALETTE.WARM_WOOD, light: PALETTE.WARM_CREAM, base: PALETTE.HAIR_YELLOW, dark: PALETTE.HAIR_YELLOW_DARK },
  farm: { shade: PALETTE.WARM_WOOD, light: PALETTE.CORAL_LIGHT, base: PALETTE.CORAL, dark: PALETTE.CORAL_SHADOW },
};

function drawPlanks(s, ox, oy, base, seam, hi, joints) {
  rect(s, ox, oy, 16, 16, base);
  for (const y of [7, 15]) rect(s, ox, oy + y, 16, 1, seam);
  rect(s, ox, oy, 16, 1, hi);
  rect(s, ox, oy + 8, 16, 1, hi);
  rect(s, ox + 3, oy + 1, 1, 6, seam);
  rect(s, ox + 11, oy + 9, 1, 6, seam);
  for (const [x, y] of joints) dot(s, ox + x, oy + y, seam);
}

function drawFloorTile(s, ox, oy, id) {
  if (id === 'about') {
    drawPlanks(s, ox, oy, PALETTE.WARM_WOOD, PALETTE.BARK, PALETTE.SAND, [[8, 3], [14, 5], [5, 11], [9, 13]]);
  } else if (id === 'work') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const alt = (x < 8) !== (y < 8);
        dot(s, ox + x, oy + y, alt ? PALETTE.LIGHT_STONE : PALETTE.WARM_CREAM);
      }
    }
    dot(s, ox + 2, oy + 2, PALETTE.WHITE);
    dot(s, ox + 3, oy + 2, PALETTE.WHITE);
    dot(s, ox + 10, oy + 10, PALETTE.WHITE);
    dot(s, ox + 11, oy + 10, PALETTE.WHITE);
  } else if (id === 'ai') {
    rect(s, ox, oy, 16, 16, PALETTE.LIGHT_STONE);
    rect(s, ox + 15, oy, 1, 16, PALETTE.MID_STONE);
    rect(s, ox, oy + 15, 16, 1, PALETTE.MID_STONE);
    rect(s, ox, oy, 16, 1, PALETTE.WHITE);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) dot(s, ox + x, oy + y, PALETTE.DARK_STONE);
    rect(s, ox + 6, oy + 7, 4, 1, PALETTE.MINT_LIGHT);
  } else if (id === 'petshop') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const alt = (x < 8) !== (y < 8);
        dot(s, ox + x, oy + y, alt ? PALETTE.SAND : PALETTE.WARM_CREAM);
      }
    }
    dot(s, ox + 3, oy + 3, PALETTE.WHITE);
    dot(s, ox + 11, oy + 11, PALETTE.WHITE);
  } else {
    drawPlanks(s, ox, oy, PALETTE.SAND, PALETTE.WARM_WOOD, PALETTE.WARM_CREAM, [[5, 4], [12, 12]]);
  }
}

function drawWallTile(s, ox, oy, id, withBase) {
  const c = ROOM_COLORS[id];
  if (id === 'about') {
    rect(s, ox, oy, 16, 16, PALETTE.CORAL);
    for (let y = 0; y < 16; y++) dot(s, ox, oy + y, PALETTE.CORAL_LIGHT);
    for (let y = 2; y < 16; y += 6) {
      dot(s, ox + 4, oy + y, PALETTE.CORAL_SHADOW);
      dot(s, ox + 3, oy + y + 1, PALETTE.CORAL_SHADOW);
      dot(s, ox + 5, oy + y + 1, PALETTE.CORAL_SHADOW);
      dot(s, ox + 4, oy + y + 2, PALETTE.CORAL_SHADOW);
      dot(s, ox + 12, oy + y + 3, PALETTE.CORAL_LIGHT);
    }
  } else if (id === 'work') {
    rect(s, ox, oy, 16, 16, PALETTE.LAVENDER);
    rect(s, ox, oy + 8, 16, 1, PALETTE.DEEP_LAVENDER);
    rect(s, ox, oy, 1, 16, PALETTE.DEEP_LAVENDER);
    rect(s, ox + 1, oy + 9, 15, 1, PALETTE.INDIGO_LIGHT);
    dot(s, ox + 8, oy + 3, PALETTE.LIGHT_STONE);
    dot(s, ox + 3, oy + 12, PALETTE.LIGHT_STONE);
  } else if (id === 'ai') {
    rect(s, ox, oy, 16, 16, PALETTE.MINT);
    rect(s, ox, oy + 7, 16, 1, PALETTE.MINT_SHADOW);
    rect(s, ox + 7, oy, 1, 16, PALETTE.MINT_SHADOW);
    rect(s, ox, oy, 16, 1, PALETTE.MINT_LIGHT);
    for (const [x, y] of [[2, 2], [12, 2], [2, 10], [12, 10]]) dot(s, ox + x, oy + y, PALETTE.MINT_LIGHT);
  } else if (id === 'petshop') {
    for (let x = 0; x < 16; x++) {
      const stripe = x % 8 < 4;
      rect(s, ox + x, oy, 1, 16, stripe ? PALETTE.HAIR_YELLOW : PALETTE.WARM_CREAM);
    }
    rect(s, ox, oy + 7, 16, 1, PALETTE.HAIR_YELLOW_DARK);
  } else {
    rect(s, ox, oy, 16, 16, PALETTE.CORAL);
    rect(s, ox + 7, oy, 1, 16, PALETTE.CORAL_SHADOW);
    rect(s, ox + 15, oy, 1, 16, PALETTE.CORAL_SHADOW);
    rect(s, ox, oy, 16, 1, PALETTE.CORAL_LIGHT);
    dot(s, ox + 3, oy + 6, PALETTE.CORAL_SHADOW);
    dot(s, ox + 11, oy + 10, PALETTE.CORAL_SHADOW);
  }
  if (withBase) {
    rect(s, ox, oy + 12, 16, 1, c.light);
    rect(s, ox, oy + 13, 16, 2, c.dark);
    rect(s, ox, oy + 15, 16, 1, INK);
  }
}

function buildInteriorTilesSheet() {
  const s = new PixelSurface(80, 64);
  ROOM_IDS.forEach((id, col) => {
    const ox = col * 16;
    drawFloorTile(s, ox, 0, id);
    // floortop: floor with wall-shadow dither
    copyRegion(s, ox, 0, 16, 16, ox, 16);
    const sh = ROOM_COLORS[id].shade;
    rect(s, ox, 16, 16, 1, sh);
    for (let x = 0; x < 16; x++) {
      if (x % 2 === 0) dot(s, ox + x, 17, sh);
      if (x % 4 === 1) dot(s, ox + x, 18, sh);
    }
    drawWallTile(s, ox, 32, id, false);
    drawWallTile(s, ox, 48, id, true);
  });
  return s;
}

/* --- Props --- */

function drawBookshelf(s, ox, oy) {
  rect(s, ox, oy, 28, 22, INK);
  rect(s, ox + 1, oy + 1, 26, 20, PALETTE.BARK);
  rect(s, ox + 1, oy + 1, 26, 1, PALETTE.WARM_WOOD);
  rect(s, ox + 1, oy + 1, 1, 20, PALETTE.WARM_WOOD);
  rect(s, ox + 26, oy + 1, 1, 20, PALETTE.DEEP_TIMBER);
  const rows = [
    [
      [PALETTE.CORAL, 3, 6], [PALETTE.INDIGO, 2, 5], [PALETTE.MINT, 3, 6], [PALETTE.HAIR_YELLOW, 2, 4],
      [PALETTE.WARM_CREAM, 3, 6], [PALETTE.CORAL_SHADOW, 2, 5], [PALETTE.INDIGO_LIGHT, 3, 6], [PALETTE.MINT_SHADOW, 2, 5],
    ],
    [
      [PALETTE.HAIR_YELLOW, 2, 5], [PALETTE.MINT_LIGHT, 3, 6], [PALETTE.CORAL_LIGHT, 2, 4], [PALETTE.INDIGO, 3, 6],
      [PALETTE.WARM_CREAM, 2, 5], [PALETTE.CORAL, 3, 6], [PALETTE.MINT, 2, 4], [PALETTE.INDIGO_SHADOW, 3, 6],
    ],
  ];
  [3, 12].forEach((cy, r) => {
    rect(s, ox + 3, oy + cy, 22, 7, PALETTE.DEEP_TIMBER);
    let x = ox + 4;
    for (const [c, w, h] of rows[r]) {
      rect(s, x, oy + cy + 7 - h, w, h, c);
      dot(s, x, oy + cy + 7 - h, PALETTE.WHITE);
      x += w;
    }
  });
  rect(s, ox + 1, oy + 19, 26, 2, PALETTE.DEEP_TIMBER);
}

function drawDesk(s, ox, oy) {
  // slab
  rect(s, ox, oy + 4, 28, 12, INK);
  rect(s, ox + 1, oy + 5, 26, 8, PALETTE.WARM_WOOD);
  rect(s, ox + 1, oy + 5, 26, 1, PALETTE.SAND);
  rect(s, ox + 1, oy + 12, 26, 1, PALETTE.BARK);
  rect(s, ox + 1, oy + 13, 26, 2, PALETTE.BARK);
  rect(s, ox + 1, oy + 14, 26, 1, PALETTE.DEEP_TIMBER);
  // legs
  for (const lx of [1, 23]) {
    rect(s, ox + lx, oy + 16, 4, 6, INK);
    rect(s, ox + lx + 1, oy + 16, 2, 5, PALETTE.BARK);
  }
  // laptop
  rect(s, ox + 11, oy + 1, 9, 7, INK);
  rect(s, ox + 12, oy + 2, 7, 5, PALETTE.MINT_SHADOW);
  rect(s, ox + 13, oy + 3, 4, 1, PALETTE.MINT_LIGHT);
  rect(s, ox + 13, oy + 5, 5, 1, PALETTE.MINT_LIGHT);
  rect(s, ox + 10, oy + 8, 11, 4, INK);
  rect(s, ox + 11, oy + 9, 9, 2, PALETTE.LIGHT_STONE);
  // lamp
  rect(s, ox + 2, oy, 7, 4, INK);
  rect(s, ox + 3, oy + 1, 5, 2, PALETTE.HAIR_YELLOW);
  dot(s, ox + 3, oy + 1, PALETTE.WARM_CREAM);
  rect(s, ox + 5, oy + 4, 1, 5, PALETTE.DARK_STONE);
  rect(s, ox + 3, oy + 9, 5, 3, INK);
  rect(s, ox + 4, oy + 9, 3, 2, PALETTE.DARK_STONE);
  // mug
  rect(s, ox + 22, oy + 6, 5, 5, INK);
  rect(s, ox + 22, oy + 7, 3, 3, PALETTE.CORAL);
  dot(s, ox + 22, oy + 7, PALETTE.CORAL_LIGHT);
  dot(s, ox + 25, oy + 8, INK);
}

function drawPhoto(s, ox, oy) {
  // side table
  rect(s, ox + 3, oy + 13, 22, 4, INK);
  rect(s, ox + 4, oy + 14, 20, 2, PALETTE.WARM_WOOD);
  rect(s, ox + 4, oy + 14, 20, 1, PALETTE.SAND);
  for (const lx of [4, 20]) {
    rect(s, ox + lx, oy + 17, 4, 5, INK);
    rect(s, ox + lx + 1, oy + 17, 2, 4, PALETTE.BARK);
  }
  // frame
  rect(s, ox + 7, oy, 14, 14, INK);
  rect(s, ox + 8, oy + 1, 12, 12, PALETTE.WARM_WOOD);
  rect(s, ox + 8, oy + 1, 12, 1, PALETTE.SAND);
  rect(s, ox + 8, oy + 12, 12, 1, PALETTE.BARK);
  rect(s, ox + 10, oy + 3, 8, 8, PALETTE.POND_SHIMMER);
  rect(s, ox + 10, oy + 8, 8, 3, PALETTE.SAGE);
  rect(s, ox + 10, oy + 10, 8, 1, PALETTE.LUSH_GREEN);
  dot(s, ox + 16, oy + 4, PALETTE.HAIR_YELLOW);
  rect(s, ox + 13, oy + 5, 2, 2, PALETTE.WHITE);
  rect(s, ox + 13, oy + 7, 2, 2, PALETTE.INDIGO);
}

function drawPlant(s, ox, oy) {
  drawBlobs(s, ox, oy, [[8, 9, 5, 4], [19, 9, 5, 4], [14, 5, 5, 5], [14, 10, 4, 3]],
    PALETTE.LUSH_GREEN, PALETTE.SUNLIT_SAGE, PALETTE.DEEP_SAGE);
  rect(s, ox + 8, oy + 13, 12, 9, INK);
  rect(s, ox + 9, oy + 14, 10, 7, PALETTE.CORAL);
  rect(s, ox + 9, oy + 14, 10, 2, PALETTE.CORAL_LIGHT);
  rect(s, ox + 17, oy + 16, 2, 5, PALETTE.CORAL_SHADOW);
  rect(s, ox + 9, oy + 16, 8, 1, PALETTE.CORAL_SHADOW);
}

function drawNoticeboard(s, ox, oy) {
  for (const lx of [5, 19]) {
    rect(s, ox + lx, oy + 16, 4, 6, INK);
    rect(s, ox + lx + 1, oy + 16, 2, 5, PALETTE.BARK);
  }
  rect(s, ox + 1, oy, 26, 17, INK);
  rect(s, ox + 2, oy + 1, 24, 15, PALETTE.BARK);
  rect(s, ox + 3, oy + 2, 22, 13, PALETTE.WARM_WOOD);
  for (const [x, y] of [[5, 12], [12, 3], [21, 13], [16, 12]]) dot(s, ox + x, oy + y, PALETTE.SAND);
  rect(s, ox + 5, oy + 3, 6, 7, PALETTE.WHITE);
  rect(s, ox + 6, oy + 5, 4, 1, PALETTE.MID_STONE);
  rect(s, ox + 6, oy + 7, 3, 1, PALETTE.MID_STONE);
  rect(s, ox + 13, oy + 4, 5, 5, PALETTE.HAIR_YELLOW);
  rect(s, ox + 14, oy + 6, 3, 1, PALETTE.HAIR_YELLOW_DARK);
  rect(s, ox + 19, oy + 3, 5, 6, PALETTE.CORAL_LIGHT);
  rect(s, ox + 20, oy + 5, 3, 1, PALETTE.CORAL_SHADOW);
  rect(s, ox + 11, oy + 10, 8, 4, PALETTE.MINT_LIGHT);
  rect(s, ox + 12, oy + 12, 5, 1, PALETTE.MINT_SHADOW);
  for (const [x, y] of [[7, 3], [15, 4], [21, 3], [14, 10]]) dot(s, ox + x, oy + y, PALETTE.HAIR_RED);
}

function drawMonitorBench(s, ox, oy, frame) {
  // front
  rect(s, ox, oy + 9, 28, 13, INK);
  rect(s, ox + 1, oy + 10, 26, 5, PALETTE.WARM_WOOD);
  rect(s, ox + 1, oy + 10, 26, 1, PALETTE.SAND);
  rect(s, ox + 1, oy + 14, 26, 1, PALETTE.BARK);
  rect(s, ox + 1, oy + 15, 26, 6, PALETTE.BARK);
  rect(s, ox + 1, oy + 15, 26, 1, PALETTE.DEEP_TIMBER);
  rect(s, ox + 4, oy + 17, 8, 3, PALETTE.DEEP_TIMBER);
  rect(s, ox + 16, oy + 17, 8, 3, PALETTE.DEEP_TIMBER);
  dot(s, ox + 7, oy + 18, PALETTE.WARM_WOOD);
  dot(s, ox + 19, oy + 18, PALETTE.WARM_WOOD);
  // monitor
  rect(s, ox + 8, oy, 12, 10, INK);
  rect(s, ox + 9, oy + 1, 10, 7, PALETTE.DARK_STONE);
  rect(s, ox + 10, oy + 2, 8, 5, frame === 0 ? PALETTE.MINT_SHADOW : PALETTE.MINT);
  if (frame === 0) {
    rect(s, ox + 11, oy + 3, 4, 1, PALETTE.MINT_LIGHT);
    rect(s, ox + 11, oy + 5, 6, 1, PALETTE.MINT_LIGHT);
  } else {
    rect(s, ox + 11, oy + 3, 6, 1, PALETTE.WHITE);
    rect(s, ox + 11, oy + 5, 3, 1, PALETTE.WHITE);
    dot(s, ox + 15, oy + 5, PALETTE.MINT_LIGHT);
    // dithered screen glow outside the outline
    for (const [x, y] of [[6, 2], [6, 6], [21, 2], [21, 6]]) {
      if (y >= 0 && x >= 0) dot(s, ox + x, oy + y, PALETTE.MINT_LIGHT);
    }
  }
  rect(s, ox + 13, oy + 8, 2, 1, PALETTE.DARK_STONE);
  // keyboard
  rect(s, ox + 9, oy + 11, 10, 3, INK);
  rect(s, ox + 10, oy + 12, 8, 1, PALETTE.LIGHT_STONE);
  // mouse + cube
  rect(s, ox + 21, oy + 12, 3, 2, INK);
  dot(s, ox + 22, oy + 12, PALETTE.WHITE);
  rect(s, ox + 2, oy + 11, 4, 3, INK);
  rect(s, ox + 3, oy + 12, 2, 1, PALETTE.MINT_LIGHT);
}

function drawWhiteboard(s, ox, oy) {
  for (const lx of [4, 22]) {
    rect(s, ox + lx, oy + 18, 3, 4, INK);
    rect(s, ox + lx + 1, oy + 18, 1, 3, PALETTE.DARK_STONE);
  }
  rect(s, ox, oy, 28, 18, INK);
  rect(s, ox + 1, oy + 1, 26, 16, PALETTE.LIGHT_STONE);
  rect(s, ox + 2, oy + 2, 24, 14, PALETTE.WHITE);
  rect(s, ox + 3, oy + 16, 22, 1, PALETTE.MID_STONE);
  // tray
  rect(s, ox + 3, oy + 17, 22, 2, INK);
  rect(s, ox + 4, oy + 17, 20, 1, PALETTE.DARK_STONE);
  dot(s, ox + 7, oy + 17, PALETTE.CORAL);
  dot(s, ox + 9, oy + 17, PALETTE.INDIGO);
  dot(s, ox + 11, oy + 17, PALETTE.MINT);
  // doodles
  rect(s, ox + 4, oy + 4, 7, 5, PALETTE.INDIGO);
  rect(s, ox + 5, oy + 5, 5, 3, PALETTE.WHITE);
  rect(s, ox + 11, oy + 6, 3, 1, PALETTE.MINT);
  rect(s, ox + 13, oy + 5, 1, 3, PALETTE.MINT);
  dot(s, ox + 14, oy + 6, PALETTE.MINT);
  rect(s, ox + 16, oy + 4, 7, 6, PALETTE.CORAL);
  rect(s, ox + 17, oy + 5, 5, 4, PALETTE.WHITE);
  for (const [x, y] of [[16, 4], [22, 4], [16, 9], [22, 9]]) dot(s, ox + x, oy + y, PALETTE.WHITE);
  for (const [x, y] of [[6, 11], [5, 12], [6, 12], [7, 12], [6, 13]]) dot(s, ox + x, oy + y, PALETTE.HAIR_YELLOW);
  [[10, 13], [12, 12], [14, 13], [16, 12], [18, 13], [20, 12]].forEach(([x, y]) => {
    rect(s, ox + x, oy + y, 2, 1, PALETTE.DEEP_LAVENDER);
  });
}

function drawNotes(s, ox, oy) {
  for (const lx of [5, 19]) {
    rect(s, ox + lx, oy + 16, 4, 6, INK);
    rect(s, ox + lx + 1, oy + 16, 2, 5, PALETTE.DARK_STONE);
  }
  rect(s, ox + 1, oy, 26, 17, INK);
  rect(s, ox + 2, oy + 1, 24, 15, PALETTE.MINT_SHADOW);
  rect(s, ox + 3, oy + 2, 22, 13, PALETTE.MINT);
  rect(s, ox + 3, oy + 2, 22, 1, PALETTE.MINT_LIGHT);
  rect(s, ox + 5, oy + 3, 6, 6, PALETTE.HAIR_YELLOW);
  rect(s, ox + 6, oy + 5, 4, 1, PALETTE.HAIR_YELLOW_DARK);
  rect(s, ox + 6, oy + 7, 3, 1, PALETTE.HAIR_YELLOW_DARK);
  rect(s, ox + 12, oy + 5, 6, 6, PALETTE.CORAL_LIGHT);
  rect(s, ox + 13, oy + 7, 4, 1, PALETTE.CORAL_SHADOW);
  rect(s, ox + 13, oy + 9, 3, 1, PALETTE.CORAL_SHADOW);
  rect(s, ox + 19, oy + 3, 5, 5, PALETTE.WHITE);
  rect(s, ox + 20, oy + 5, 3, 1, PALETTE.MID_STONE);
  rect(s, ox + 9, oy + 10, 7, 4, PALETTE.MINT_LIGHT);
  rect(s, ox + 10, oy + 12, 4, 1, PALETTE.MINT_SHADOW);
  rect(s, ox + 18, oy + 10, 5, 4, PALETTE.LAVENDER);
  for (const [x, y] of [[7, 3], [15, 5], [21, 3], [12, 10], [20, 10]]) dot(s, ox + x, oy + y, PALETTE.HAIR_RED);
}

function drawFrameBase(s, ox, oy) {
  rect(s, ox, oy, 28, 20, INK);
  rect(s, ox + 1, oy + 1, 26, 18, PALETTE.INDIGO);
  rect(s, ox + 1, oy + 1, 26, 1, PALETTE.INDIGO_LIGHT);
  rect(s, ox + 1, oy + 1, 1, 18, PALETTE.INDIGO_LIGHT);
  rect(s, ox + 1, oy + 18, 26, 1, PALETTE.INDIGO_SHADOW);
  rect(s, ox + 26, oy + 1, 1, 18, PALETTE.INDIGO_SHADOW);
  rect(s, ox + 3, oy + 3, 22, 14, PALETTE.WHITE);
  rect(s, ox + 4, oy + 4, 20, 12, PALETTE.LAVENDER);
}

function drawThumb(s, ox, oy, kind) {
  if (kind === 0) {
    rect(s, ox, oy, 20, 12, PALETTE.POND_SHIMMER);
    rect(s, ox + 13, oy + 2, 4, 4, PALETTE.HAIR_YELLOW);
    rect(s, ox + 3, oy + 3, 5, 1, PALETTE.WHITE);
    rect(s, ox + 4, oy + 2, 3, 1, PALETTE.WHITE);
    rect(s, ox, oy + 7, 20, 5, PALETTE.SAGE);
    rect(s, ox + 3, oy + 6, 8, 1, PALETTE.SAGE);
    rect(s, ox, oy + 10, 20, 2, PALETTE.LUSH_GREEN);
    rect(s, ox + 6, oy + 9, 4, 1, PALETTE.LUSH_GREEN);
  } else if (kind === 1) {
    rect(s, ox, oy, 20, 12, PALETTE.LAVENDER);
    rect(s, ox, oy, 20, 3, PALETTE.INDIGO);
    rect(s, ox + 1, oy + 1, 3, 1, PALETTE.WHITE);
    rect(s, ox + 2, oy + 4, 7, 4, PALETTE.WHITE);
    rect(s, ox + 11, oy + 4, 7, 4, PALETTE.WHITE);
    rect(s, ox + 3, oy + 5, 4, 1, PALETTE.MID_STONE);
    rect(s, ox + 12, oy + 5, 4, 1, PALETTE.MID_STONE);
    rect(s, ox + 6, oy + 9, 8, 2, PALETTE.CORAL);
  } else if (kind === 2) {
    rect(s, ox, oy, 20, 12, PALETTE.CORAL);
    ellipsePixels(s, ox + 7, oy + 6, 4, 4, () => PALETTE.WHITE);
    rect(s, ox + 12, oy, 3, 12, PALETTE.INDIGO);
    rect(s, ox + 16, oy + 3, 3, 3, PALETTE.HAIR_YELLOW);
    rect(s, ox, oy + 10, 20, 2, PALETTE.CORAL_SHADOW);
  } else {
    rect(s, ox, oy, 20, 12, PALETTE.WARM_CREAM);
    rect(s, ox + 2, oy + 6, 3, 5, PALETTE.MINT);
    rect(s, ox + 6, oy + 3, 3, 8, PALETTE.INDIGO);
    rect(s, ox + 10, oy + 5, 3, 6, PALETTE.CORAL);
    rect(s, ox + 14, oy + 2, 3, 9, PALETTE.HAIR_YELLOW);
    rect(s, ox + 1, oy + 11, 18, 1, PALETTE.MID_STONE);
  }
}

function drawDoorMat(s, ox, oy, id) {
  const c = ROOM_COLORS[id];
  rect(s, ox, oy, 24, 10, INK);
  rect(s, ox + 1, oy + 1, 22, 8, c.base);
  rect(s, ox + 1, oy + 1, 22, 1, c.light);
  rect(s, ox + 3, oy + 3, 18, 4, c.light);
  rect(s, ox + 4, oy + 4, 16, 2, c.dark);
  for (let x = 6; x < 19; x += 4) dot(s, ox + x, oy + 4, c.light);
  rect(s, ox + 1, oy + 8, 22, 1, c.dark);
}

function drawLightStrip(s, ox, oy) {
  rect(s, ox, oy, 24, 4, INK);
  rect(s, ox + 1, oy + 1, 22, 2, PALETTE.WARM_CREAM);
  rect(s, ox + 2, oy + 1, 20, 1, PALETTE.WHITE);
}

function drawLightCone(s, ox, oy) {
  for (let y = 0; y < 34; y++) {
    const half = 12 + Math.round((y / 33) * 6);
    for (let x = 18 - half; x < 18 + half; x++) {
      const checker = (x + y) % 2 === 0;
      let on;
      if (y < 12) on = checker;
      else if (y < 24) on = checker && y % 2 === 0;
      else on = x % 4 === 0 && y % 4 === 0;
      if (on) dot(s, ox + x, oy + y, PALETTE.WHITE);
    }
  }
}

function roundedRows(s, ox, oy, w, h, inset, c) {
  for (let y = 0; y < h; y++) {
    const edge = y === 0 || y === h - 1 ? 2 : y === 1 || y === h - 2 ? 1 : 0;
    rect(s, ox + inset + edge, oy + inset + y, w - 2 * (inset + edge), 1, c);
  }
}

function drawRug(s, ox, oy) {
  const W = 56;
  const H = 36;
  const layer = (inset, c) => {
    for (let y = inset; y < H - inset; y++) {
      const rel = Math.min(y - inset, H - inset - 1 - y);
      const edge = rel === 0 ? 2 : rel === 1 ? 1 : 0;
      rect(s, ox + inset + edge, oy + y, W - 2 * (inset + edge), 1, c);
    }
  };
  layer(0, INK);
  layer(1, PALETTE.CORAL_SHADOW);
  layer(3, PALETTE.WARM_CREAM);
  layer(4, PALETTE.CORAL_LIGHT);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.abs(x - 28 + 0.5);
      const dy = Math.abs(y - 18 + 0.5);
      if (dx / 14 + dy / 9 <= 1) dot(s, ox + x, oy + y, PALETTE.CORAL);
      if (dx / 8 + dy / 5 <= 1) dot(s, ox + x, oy + y, PALETTE.WARM_CREAM);
      if (dx / 3 + dy / 2 <= 1) dot(s, ox + x, oy + y, PALETTE.CORAL_SHADOW);
    }
  }
}

function drawWorkRug(s, ox, oy) {
  const W = 96;
  const H = 32;
  const layer = (inset, c) => {
    for (let y = inset; y < H - inset; y++) {
      const rel = Math.min(y - inset, H - inset - 1 - y);
      const edge = rel === 0 ? 2 : rel === 1 ? 1 : 0;
      rect(s, ox + inset + edge, oy + y, W - 2 * (inset + edge), 1, c);
    }
  };
  layer(0, INK);
  layer(1, PALETTE.INDIGO_SHADOW);
  layer(3, PALETTE.WARM_CREAM);
  layer(4, PALETTE.INDIGO_LIGHT);
  for (const cx of [20, 48, 76]) {
    for (let y = 0; y < H; y++) {
      for (let x = cx - 12; x <= cx + 12; x++) {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - 16 + 0.5);
        if (dx / 11 + dy / 8 <= 1) dot(s, ox + x, oy + y, PALETTE.INDIGO);
        if (dx / 6 + dy / 4 <= 1) dot(s, ox + x, oy + y, PALETTE.WARM_CREAM);
        if (dx / 2.5 + dy / 2 <= 1) dot(s, ox + x, oy + y, PALETTE.INDIGO_SHADOW);
      }
    }
  }
}

function drawBench(s, ox, oy) {
  rect(s, ox, oy, 32, 10, INK);
  rect(s, ox + 1, oy + 1, 30, 8, PALETTE.INDIGO);
  rect(s, ox + 1, oy + 1, 30, 1, PALETTE.INDIGO_LIGHT);
  rect(s, ox + 1, oy + 8, 30, 1, PALETTE.INDIGO_SHADOW);
  for (const lx of [3, 25]) {
    rect(s, ox + lx, oy + 10, 4, 6, INK);
    rect(s, ox + lx + 1, oy + 10, 2, 5, PALETTE.DEEP_TIMBER);
  }
}

function drawPegboard(s, ox, oy) {
  rect(s, ox, oy, 32, 16, INK);
  rect(s, ox + 1, oy + 1, 30, 14, PALETTE.LIGHT_STONE);
  rect(s, ox + 1, oy + 1, 30, 1, PALETTE.WHITE);
  for (let y = 3; y < 13; y += 4) for (let x = 3; x < 30; x += 4) dot(s, ox + x, oy + y, PALETTE.MID_STONE);
  rect(s, ox + 4, oy + 4, 1, 7, PALETTE.BARK);
  rect(s, ox + 3, oy + 3, 3, 2, PALETTE.DARK_STONE);
  rect(s, ox + 10, oy + 5, 1, 7, PALETTE.DARK_STONE);
  rect(s, ox + 9, oy + 3, 3, 3, PALETTE.MID_STONE);
  rect(s, ox + 16, oy + 4, 1, 5, PALETTE.MINT);
  rect(s, ox + 16, oy + 9, 1, 3, PALETTE.DARK_STONE);
  rect(s, ox + 22, oy + 4, 1, 7, PALETTE.CORAL);
  rect(s, ox + 24, oy + 4, 1, 7, PALETTE.CORAL);
  rect(s, ox + 22, oy + 3, 3, 1, PALETTE.CORAL_SHADOW);
  rect(s, ox + 28, oy + 5, 1, 6, PALETTE.HAIR_YELLOW_DARK);
  rect(s, ox + 1, oy + 13, 30, 1, PALETTE.MID_STONE);
}

function drawWindow(s, ox, oy) {
  rect(s, ox, oy, 24, 20, INK);
  rect(s, ox + 1, oy + 1, 22, 18, PALETTE.WARM_CREAM);
  rect(s, ox + 3, oy + 3, 18, 14, PALETTE.POND_SHIMMER);
  rect(s, ox + 14, oy + 5, 3, 3, PALETTE.HAIR_YELLOW);
  rect(s, ox + 5, oy + 6, 4, 1, PALETTE.WHITE);
  rect(s, ox + 6, oy + 5, 2, 1, PALETTE.WHITE);
  rect(s, ox + 3, oy + 13, 18, 4, PALETTE.SAGE);
  rect(s, ox + 3, oy + 15, 18, 2, PALETTE.LUSH_GREEN);
  rect(s, ox + 11, oy + 3, 2, 14, PALETTE.WARM_CREAM);
  rect(s, ox + 3, oy + 9, 18, 2, PALETTE.WARM_CREAM);
  rect(s, ox + 1, oy + 18, 22, 1, PALETTE.WARM_WOOD);
  rect(s, ox + 1, oy + 17, 22, 1, PALETTE.LIGHT_STONE);
}

function drawPlantSmall(s, ox, oy) {
  drawBlobs(s, ox, oy, [[4, 5, 3, 3], [9, 5, 3, 3], [7, 3, 3, 3]],
    PALETTE.LUSH_GREEN, PALETTE.SUNLIT_SAGE, PALETTE.DEEP_SAGE);
  rect(s, ox + 3, oy + 9, 8, 9, INK);
  rect(s, ox + 4, oy + 10, 6, 7, PALETTE.CORAL);
  rect(s, ox + 4, oy + 10, 6, 1, PALETTE.CORAL_LIGHT);
  rect(s, ox + 8, oy + 12, 2, 5, PALETTE.CORAL_SHADOW);
}

function drawCrate(s, ox, oy) {
  rect(s, ox, oy, 20, 18, INK);
  rect(s, ox + 1, oy + 1, 18, 16, PALETTE.WARM_WOOD);
  rect(s, ox + 1, oy + 1, 18, 1, PALETTE.SAND);
  rect(s, ox + 1, oy + 6, 18, 1, PALETTE.BARK);
  rect(s, ox + 1, oy + 11, 18, 1, PALETTE.BARK);
  rect(s, ox + 1, oy + 16, 18, 1, PALETTE.BARK);
  rect(s, ox + 18, oy + 1, 1, 15, PALETTE.BARK);
  for (let i = 0; i < 14; i++) dot(s, ox + 3 + i, oy + 2 + i, PALETTE.BARK);
  rect(s, ox + 7, oy + 7, 6, 4, PALETTE.MINT_LIGHT);
  rect(s, ox + 8, oy + 8, 4, 2, PALETTE.MINT);
}

/** Layout is mirrored in src/assets/spriteSheets.ts (INTERIOR_PROP_SLICES). */
function buildInteriorPropsSheet() {
  const s = new PixelSurface(256, 112);
  drawBookshelf(s, 0, 0);
  drawDesk(s, 28, 0);
  drawPhoto(s, 56, 0);
  drawPlant(s, 84, 0);
  drawNoticeboard(s, 112, 0);
  drawMonitorBench(s, 140, 0, 0);
  drawMonitorBench(s, 168, 0, 1);
  drawWhiteboard(s, 196, 0);
  drawNotes(s, 224, 0);

  drawFrameBase(s, 0, 22);
  for (let i = 0; i < 4; i++) drawThumb(s, 28 + i * 20, 22, i);
  ROOM_IDS.forEach((id, i) => drawDoorMat(s, 108 + i * 24, 22, id));
  drawLightStrip(s, 230, 22);

  drawLightCone(s, 0, 42);
  drawRug(s, 36, 42);
  drawBench(s, 92, 42);
  drawPegboard(s, 124, 42);
  drawWindow(s, 156, 42);
  drawPlantSmall(s, 180, 42);
  drawCrate(s, 194, 42);
  drawWorkRug(s, 0, 80);
  return s;
}


/* ======================================================================
 * Sub-Phase D: UI Icons Sheet (ui_icons.png, 96x16)
 *   (0,0,16,16)  ui.icon.sound_on
 *   (16,0,16,16) ui.icon.sound_off
 *   (32,0,16,16) ui.icon.help
 *   (48,0,16,16) ui.icon.pin
 *   (64,0,16,16) ui.icon.house
 *   (80,0,9,9)   ui.visitedTick
 * ====================================================================== */
function buildUiIconsSheet() {
  const s = new PixelSurface(96, 16);
  const L = {
    i: PALETTE.INK,
    w: PALETTE.WHITE,
    l: PALETTE.LIGHT_STONE,
    m: PALETTE.MID_STONE,
    d: PALETTE.DARK_STONE,
    c: PALETTE.CORAL,
    h: PALETTE.CORAL_LIGHT,
    r: PALETTE.HAIR_RED,
    g: PALETTE.SAGE,
    t: PALETTE.MINT,
    s: PALETTE.MINT_SHADOW,
    y: PALETTE.HAIR_YELLOW,
    k: PALETTE.WARM_CREAM,
    b: PALETTE.BARK,
    n: PALETTE.INDIGO,
  };

  // 0: ui.icon.sound_on (0, 0, 16, 16)
  s.drawPattern(
    0,
    0,
    [
      '................',
      '......ii........',
      '.....iwi........',
      '....iwwi...i....',
      '..iiwlwi..iti...',
      '.iwwwlwi.it.ti..',
      '.iwlllwi..i..ti.',
      '.iwmmdwi.iti..ti',
      '.iwmmdwi..i..ti.',
      '.iimmdwi.it.ti..',
      '..iiidwi..iti...',
      '....iddi...i....',
      '.....idi........',
      '......ii........',
      '................',
      '................',
    ],
    L,
  );

  // 1: ui.icon.sound_off (16, 0, 16, 16)
  s.drawPattern(
    16,
    0,
    [
      '................',
      '......ii........',
      '.....iwi........',
      '....iwwi........',
      '..iiwlwi.ii..ii.',
      '.iwwwlwi.iriiri.',
      '.iwlllwi..irri..',
      '.iwmmdwi...ii...',
      '.iwmmdwi..irri..',
      '.iimmdwi.iriiri.',
      '..iiidwi.ii..ii.',
      '....iddi........',
      '.....idi........',
      '......ii........',
      '................',
      '................',
    ],
    L,
  );

  // 2: ui.icon.help (32, 0, 16, 16)
  s.drawPattern(
    32,
    0,
    [
      '................',
      '....iiiiiiii....',
      '...iwwwwwwwwi...',
      '..iwiiiiiiiwli..',
      '..iwiwwwwwiwli..',
      '..iwiwiiiwiwli..',
      '..iwiwi.iwiwli..',
      '..iwiii.iwiwli..',
      '..iwwwwiwiwwli..',
      '..iwwwiwiwwwli..',
      '..iwwwiiiwwwli..',
      '..iwwwwwwwwwli..',
      '..iwwwiiiwwwli..',
      '...iillllllii...',
      '....iiiiiiii....',
      '................',
    ],
    L,
  );

  // 3: ui.icon.pin (48, 0, 16, 16)
  s.drawPattern(
    48,
    0,
    [
      '................',
      '.....iiiiii.....',
      '....ihhhhhci....',
      '...ihhwwwwcci...',
      '...ihwiiiiwci...',
      '...icwi..iwci...',
      '...icwi..iwci...',
      '...iccwwwwcci...',
      '....icccccci....',
      '....icccccci....',
      '.....icccci.....',
      '......icci......',
      '.......ii.......',
      '.....iimmii.....',
      '......iiii......',
      '................',
    ],
    L,
  );

  // 4: ui.icon.house (64, 0, 16, 16)
  s.drawPattern(
    64,
    0,
    [
      '................',
      '.......ii.......',
      '......ihci..ii..',
      '.....ihhcci.ibi.',
      '....ihhhccciibi.',
      '...ihhhhccccibi.',
      '..ihhhhhcccccii.',
      '.iiiiiiiiiiiiii.',
      '..ikkkkkkkkkki..',
      '..ikiiikkkiiik..',
      '..ikibikkkilik..',
      '..ikibikkkiiik..',
      '..ikibikkkkkki..',
      '..iiiiiiiiiiii..',
      '................',
      '................',
    ],
    L,
  );

  // 5: ui.visitedTick (80, 0, 9, 9)
  s.drawPattern(
    80,
    0,
    [
      'iiiiiiiii',
      'igggggggi',
      'igggggwgi',
      'iggggwggi',
      'igwggwggi',
      'igwwgwggi',
      'iggwwgggi',
      'igggggggi',
      'iiiiiiiii',
    ],
    L,
  );

  return s;
}


/* ======================================================================
 * Stage 4 Sub-Phase A: Ambient Village & Interior Creatures
 * ambient_creatures.png (96x64)
 *   Row y=0  (12x12): coral/yellow/mint butterfly wings open/closed
 *   Row y=14 (16x14): bird left/right (idle + flap), pond duck left/right
 *   Row y=30 (16x16): chicken left/right (idle + walk), green slime (idle + hop)
 *   Row y=48 (16x16): About Me cat (idle.0/1), mushroom (12x12), petal & leaf (6x6)
 * ====================================================================== */
function buildAmbientCreaturesSheet() {
  const s = new PixelSurface(96, 64);

  const drawButterfly = (ox, colorA, colorB) => {
    const leg = { i: PALETTE.INK, a: colorA, b: colorB, w: PALETTE.WHITE };
    // Frame 0: wings wide
    s.drawPattern(
      ox,
      0,
      [
        '............',
        '..ii....ii..',
        '.iaai..iaai.',
        '.iawii.iwai.',
        '.ibaaibaabi.',
        '..iibiiibi..',
        '..iaaiiaai..',
        '..ibbiibbi..',
        '...ii..ii...',
        '............',
        '............',
        '............',
      ],
      leg,
    );
    // Frame 1: wings fluttered up
    s.drawPattern(
      ox + 12,
      0,
      [
        '............',
        '....ii.ii...',
        '...iaaiaai..',
        '...iawiawi..',
        '...ibaibbi..',
        '....iiiii...',
        '....ibbbi...',
        '.....iii....',
        '............',
        '............',
        '............',
        '............',
      ],
      leg,
    );
  };

  drawButterfly(0, PALETTE.CORAL_LIGHT, PALETTE.CORAL);
  drawButterfly(24, PALETTE.HAIR_YELLOW, PALETTE.HAIR_YELLOW_DARK);
  drawButterfly(48, PALETTE.MINT_LIGHT, PALETTE.MINT);

  const birdLegend = {
    i: PALETTE.INK,
    b: PALETTE.INDIGO_LIGHT,
    d: PALETTE.INDIGO,
    w: PALETTE.WARM_CREAM,
    y: PALETTE.HAIR_YELLOW,
  };

  // Bird left idle (0, 14, 16, 14)
  s.drawPattern(
    0,
    14,
    [
      '................',
      '................',
      '.....iiii.......',
      '....ibbbbi......',
      '...iibibbbi.....',
      '..iyyibbbbbi....',
      '...iiibwwwddi...',
      '.....ibwwwdddi..',
      '......iwwdddi...',
      '.......iiiii....',
      '.......i...i....',
      '......ii..ii....',
      '................',
      '................',
    ],
    birdLegend,
  );

  // Bird left wing-flap (16, 14, 16, 14)
  s.drawPattern(
    16,
    14,
    [
      '................',
      '........iii.....',
      '.....iiiibbi....',
      '....ibbbibbi....',
      '...iibibbbbi....',
      '..iyyibbbddi....',
      '...iiibwwwddi...',
      '.....ibwwwdddi..',
      '......iwwdddi...',
      '.......iiiii....',
      '........i.i.....',
      '................',
      '................',
      '................',
    ],
    birdLegend,
  );

  mirrorCell(s, 0, 14, 32, 14, 16, 14);
  mirrorCell(s, 16, 14, 48, 14, 16, 14);

  // Pond duck left (64, 14, 16, 14)
  const duckLegend = {
    i: PALETTE.INK,
    g: PALETTE.DEEP_SAGE,
    l: PALETTE.SAGE,
    w: PALETTE.WHITE,
    b: PALETTE.WARM_WOOD,
    d: PALETTE.BARK,
    y: PALETTE.HAIR_YELLOW,
    s: PALETTE.POND_SHIMMER,
  };
  s.drawPattern(
    64,
    14,
    [
      '................',
      '....iiii........',
      '...iggggi.......',
      '..igiggggi......',
      '.iyyigggi.......',
      '..iiigwwi.......',
      '....ibbbbbbii...',
      '...ibbbbbddbbi..',
      '...ibbbbddddbi..',
      '....iiiiiiiii...',
      '..ss.wwwwwww.ss.',
      '....ss.....ss...',
      '................',
      '................',
    ],
    duckLegend,
  );
  mirrorCell(s, 64, 14, 80, 14, 16, 14);

  // --- Row y=30: Chickens (left.0, left.1, right.0, right.1) + Green Slime (0, 1) ---
  const chickenLegend = {
    i: PALETTE.INK,
    w: PALETTE.WHITE,
    l: PALETTE.LAVENDER,
    r: PALETTE.HAIR_RED,
    y: PALETTE.HAIR_YELLOW,
  };
  // Chicken left idle (0, 30, 16, 16)
  s.drawPattern(
    0,
    30,
    [
      '................',
      '.....iii........',
      '....irri........',
      '...iirrii.......',
      '...iwwwi....ii..',
      '..iyiwwi...iwi..',
      '.iyyirwwiiiwwi..',
      '..iiirwwwwwwwi..',
      '....iwwwwwwwli..',
      '....iwwwwwwlli..',
      '.....iwwwllli...',
      '......iiiiii....',
      '......iy..iy....',
      '.....iyy.iyy....',
      '......ii..ii....',
      '................',
    ],
    chickenLegend,
  );
  // Chicken left walk (16, 30, 16, 16)
  s.drawPattern(
    16,
    30,
    [
      '................',
      '....iii.........',
      '...irri.........',
      '..iirrii........',
      '..iwwwi.....ii..',
      '.iyiwwi....iwi..',
      'iyyirwwiiiwwi...',
      '.iiirwwwwwwwi...',
      '...iwwwwwwwli...',
      '...iwwwwwwlli...',
      '....iwwwllli....',
      '.....iiiiii.....',
      '....iy....iy....',
      '...iyy.....iyy..',
      '....ii......ii..',
      '................',
    ],
    chickenLegend,
  );
  mirrorCell(s, 0, 30, 32, 30, 16, 16);
  mirrorCell(s, 16, 30, 48, 30, 16, 16);

  // Green Slime idle/squashed (64, 30, 16, 16) & mid-hop stretched (80, 30, 16, 16)
  const slimeLegend = {
    i: PALETTE.INK,
    h: PALETTE.WHITE,
    s: PALETTE.SUNLIT_SAGE,
    g: PALETTE.SAGE,
    l: PALETTE.LUSH_GREEN,
    d: PALETTE.DEEP_SAGE,
  };
  s.drawPattern(
    64,
    30,
    [
      '................',
      '................',
      '................',
      '................',
      '.....iiiiii.....',
      '...iisssssgii...',
      '..ishhssgggggi..',
      '..ishgggggggli..',
      '.isggigggigggli.',
      '.isggigggigggdi.',
      '.iggggggggllldi.',
      '.iglllllllddddi.',
      '..iddddddddddi..',
      '...iiiiiiiiii...',
      '................',
      '................',
    ],
    slimeLegend,
  );
  s.drawPattern(
    80,
    30,
    [
      '................',
      '.....iiiiii.....',
      '....isssssgi....',
      '...ishhssgggi...',
      '...ishgggggli...',
      '..isggggggggli..',
      '..isgigggiggli..',
      '..isgigggiggdi..',
      '..iggggggglldi..',
      '..iglllllddddi..',
      '...iddddddddi...',
      '....iiiiiiii....',
      '................',
      '................',
      '................',
      '................',
    ],
    slimeLegend,
  );

  // --- Row y=48: Cozy Cat for About Me (idle.0, idle.1), Mushroom (12x12), Petal & Leaf ---
  const catLegend = {
    i: PALETTE.INK,
    c: PALETTE.CORAL_LIGHT,
    o: PALETTE.CORAL,
    d: PALETTE.CORAL_SHADOW,
    w: PALETTE.WARM_CREAM,
    p: PALETTE.WHITE,
  };
  // Cat idle 0 (0, 48, 16, 16) — cozy curled-up orange cat facing right
  s.drawPattern(
    0,
    48,
    [
      '................',
      '................',
      '................',
      '................',
      '..ii...ii.......',
      '.icii.ici.......',
      '.icccccci.......',
      '.icicicciii.....',
      '.icwwcccoooii...',
      '..icccccoooooi..',
      '..iioooooooodi..',
      '.iiooddddddooi..',
      '.iooodddddddoi..',
      '..iiiiiiiiiii...',
      '................',
      '................',
    ],
    catLegend,
  );
  // Cat idle 1 (16, 48, 16, 16) — happy blink + tail tip flicked up
  s.drawPattern(
    16,
    48,
    [
      '................',
      '................',
      '................',
      '................',
      '..ii...ii....ii.',
      '.icii.ici...icoi',
      '.icccccci....ioi',
      '.iiciccci...iioi',
      '.icwwcccoooiioi.',
      '..icccccoooooi..',
      '..iioooooooodi..',
      '..iooddddddooi..',
      '..ioodddddddoi..',
      '..iiiiiiiiiii...',
      '................',
      '................',
    ],
    catLegend,
  );

  // Spotted red mushroom decoration (32, 48, 12, 12)
  const mushLegend = {
    i: PALETTE.INK,
    r: PALETTE.HAIR_RED,
    d: PALETTE.HAIR_RED_DARK,
    w: PALETTE.WHITE,
    k: PALETTE.WARM_CREAM,
    s: PALETTE.SAND,
  };
  s.drawPattern(
    32,
    48,
    [
      '............',
      '...iiiiii...',
      '..irrwwrri..',
      '.irrrwwrrdi.',
      '.iwrriirddi.',
      '.irrrrrdddi.',
      '..iiiiiiii..',
      '....ikski...',
      '....ikssi...',
      '....ikssi...',
      '....iiiii...',
      '............',
    ],
    mushLegend,
  );

  // Coral petal (48, 48, 6, 6) & sunlit-sage leaf (56, 48, 6, 6)
  s.drawPattern(
    48,
    48,
    [
      '.ii...',
      'ihci..',
      'icci..',
      '.ii...',
      '......',
      '......',
    ],
    { i: PALETTE.INK, h: PALETTE.CORAL_LIGHT, c: PALETTE.CORAL },
  );
  s.drawPattern(
    56,
    48,
    [
      '..ii..',
      '.isgi.',
      'isggi.',
      '.iii..',
      '......',
      '......',
    ],
    { i: PALETTE.INK, s: PALETTE.SUNLIT_SAGE, g: PALETTE.LUSH_GREEN },
  );

  return s;
}

/* ======================================================================
 * Playable Characters (6 distinct 16x24 heroes, 96x96 each: 6 cols x 4 rows)
 * Matches user's 6-character pixel reference using strictly the 32-colour Art Bible palette.
 * ====================================================================== */

const CHARACTER_CONFIGS = {
  sunhat: {
    skin: PALETTE.WARM_CREAM,
    skinShade: PALETTE.CORAL_LIGHT,
    eye: PALETTE.MINT_SHADOW,
    shirt: PALETTE.WHITE,
    shirtShade: PALETTE.LAVENDER,
    pants: PALETTE.WHITE,
    shoe: PALETTE.DARK_STONE,
    hand: PALETTE.WARM_CREAM,
  },
  beanie: {
    skin: PALETTE.WARM_CREAM,
    skinShade: PALETTE.CORAL_LIGHT,
    eye: PALETTE.INK,
    shirt: PALETTE.WARM_CREAM,
    shirtShade: PALETTE.SAND,
    pants: PALETTE.MINT,
    shoe: PALETTE.BARK,
    hand: PALETTE.WARM_CREAM,
  },
  cap: {
    skin: PALETTE.WARM_WOOD,
    skinShade: PALETTE.BARK,
    eye: PALETTE.INK,
    shirt: PALETTE.WHITE,
    shirtShade: PALETTE.POND_WATER,
    pants: PALETTE.DARK_STONE,
    shoe: PALETTE.INDIGO_SHADOW,
    hand: PALETTE.WARM_WOOD,
  },
  lab: {
    skin: PALETTE.WARM_WOOD,
    skinShade: PALETTE.BARK,
    eye: PALETTE.INK,
    shirt: PALETTE.WHITE,
    shirtShade: PALETTE.LIGHT_STONE,
    pants: PALETTE.MID_STONE,
    shoe: PALETTE.DEEP_SAGE,
    hand: PALETTE.WARM_WOOD,
  },
  spiky: {
    skin: PALETTE.WARM_WOOD,
    skinShade: PALETTE.BARK,
    eye: PALETTE.INK,
    shirt: PALETTE.DARK_STONE,
    shirtShade: PALETTE.INK,
    pants: PALETTE.CORAL,
    shoe: PALETTE.BARK,
    hand: PALETTE.WARM_WOOD,
  },
  blonde: {
    skin: PALETTE.WARM_CREAM,
    skinShade: PALETTE.CORAL_LIGHT,
    eye: PALETTE.MINT_SHADOW,
    shirt: PALETTE.DARK_STONE,
    shirtShade: PALETTE.INK,
    pants: PALETTE.INK,
    shoe: PALETTE.HAIR_RED_DARK,
    hand: PALETTE.WARM_CREAM,
  },
};

function drawCharacterCell(s, col, row, dir, charId) {
  const ox = col * 16;
  const oy = row * 24;
  const { headDy, bodyDy, legPose } = getFrameOffsets(col);
  const cfg = CHARACTER_CONFIGS[charId];

  const headY = 5 + headDy;
  const bodyY = 14 + bodyDy;

  // --- 1. Grounded Feet / Legs (4-direction walk cycle) ---
  if (dir === 'down' || dir === 'up') {
    const leftLift = legPose === 'stepA' ? -1 : 0;
    const rightLift = legPose === 'stepB' ? -1 : 0;

    // Left leg
    s.fillRect(ox + 4, oy + 19 + leftLift, 3, 4, PALETTE.INK);
    s.fillRect(ox + 5, oy + 19 + leftLift, 2, 2, cfg.pants);
    s.fillRect(ox + 5, oy + 21 + leftLift, 2, 1, cfg.shoe);

    // Right leg
    s.fillRect(ox + 9, oy + 19 + rightLift, 3, 4, PALETTE.INK);
    s.fillRect(ox + 9, oy + 19 + rightLift, 2, 2, cfg.pants);
    s.fillRect(ox + 9, oy + 21 + rightLift, 2, 1, cfg.shoe);
  } else {
    const stride = legPose === 'stepA' ? 2 : legPose === 'stepB' ? -1 : 0;
    if (stride === 0) {
      s.fillRect(ox + 5, oy + 19, 6, 4, PALETTE.INK);
      s.fillRect(ox + 6, oy + 19, 4, 2, cfg.pants);
      s.fillRect(ox + 6, oy + 21, 4, 1, cfg.shoe);
    } else {
      const lx = stride > 0 ? 4 : 5;
      const rx = stride > 0 ? 9 : 8;
      s.fillRect(ox + lx, oy + 19, 3, 4, PALETTE.INK);
      s.fillRect(ox + lx + 1, oy + 19, 1, 2, cfg.pants);
      s.fillRect(ox + lx + 1, oy + 21, 1, 1, cfg.shoe);
      s.fillRect(ox + rx, oy + 19, 3, 4, PALETTE.INK);
      s.fillRect(ox + rx + 1, oy + 19, 1, 2, cfg.pants);
      s.fillRect(ox + rx + 1, oy + 21, 1, 1, cfg.shoe);
    }
  }

  // --- 2. Torso & Character-Specific Outfit ---
  s.fillRect(ox + 3, oy + bodyY, 10, 6, PALETTE.INK);
  s.fillRect(ox + 4, oy + bodyY + 1, 8, 4, cfg.shirt);
  s.fillRect(ox + 10, oy + bodyY + 1, 2, 4, cfg.shirtShade);

  // Arms / Hands on sides for down/up, swinging arm on left/right
  if (dir === 'down' || dir === 'up') {
    s.fillRect(ox + 2, oy + bodyY + 2, 2, 3, PALETTE.INK);
    s.set(ox + 3, oy + bodyY + 3, cfg.hand);
    s.fillRect(ox + 12, oy + bodyY + 2, 2, 3, PALETTE.INK);
    s.set(ox + 12, oy + bodyY + 3, cfg.hand);
  } else {
    const armShift = legPose === 'stepA' ? 1 : legPose === 'stepB' ? -1 : 0;
    s.fillRect(ox + 7 + armShift, oy + bodyY + 2, 2, 3, PALETTE.INK);
    s.set(ox + 7 + armShift, oy + bodyY + 3, cfg.hand);
  }

  // Outfit details per character
  if (charId === 'sunhat') {
    // White flared sundress hem + lavender pleated trim
    s.fillRect(ox + 3, oy + bodyY + 4, 10, 2, PALETTE.INK);
    s.fillRect(ox + 4, oy + bodyY + 4, 8, 1, PALETTE.WHITE);
    s.fillRect(ox + 4, oy + bodyY + 1, 8, 1, PALETTE.LAVENDER);
    if (dir === 'down') {
      // Cute ribbon / pouch accent
      s.fillRect(ox + 9, oy + bodyY + 2, 2, 2, PALETTE.HAIR_RED);
    }
  } else if (charId === 'beanie') {
    // Diagonal dark bag strap across cream shirt + mint shorts waist
    s.set(ox + 5, oy + bodyY + 1, PALETTE.DEEP_TIMBER);
    s.set(ox + 6, oy + bodyY + 2, PALETTE.DEEP_TIMBER);
    s.set(ox + 7, oy + bodyY + 3, PALETTE.DEEP_TIMBER);
    s.set(ox + 8, oy + bodyY + 4, PALETTE.DEEP_TIMBER);
    s.fillRect(ox + 4, oy + bodyY + 4, 8, 1, PALETTE.MINT);
  } else if (charId === 'cap') {
    // Blue & white horizontal sailor stripes + red pocket/trim on pants
    s.fillRect(ox + 4, oy + bodyY + 1, 8, 1, PALETTE.POND_WATER);
    s.fillRect(ox + 4, oy + bodyY + 3, 8, 1, PALETTE.POND_WATER);
    s.set(ox + 5, oy + bodyY + 4, PALETTE.HAIR_RED);
    s.set(ox + 10, oy + bodyY + 4, PALETTE.HAIR_RED);
  } else if (charId === 'lab') {
    // Open white lab coat showing tan chest + mint belt
    if (dir === 'down') {
      s.fillRect(ox + 7, oy + bodyY + 1, 2, 3, cfg.skin);
      s.fillRect(ox + 6, oy + bodyY + 4, 4, 1, PALETTE.MINT);
    } else if (dir === 'up') {
      s.fillRect(ox + 4, oy + bodyY + 1, 8, 4, PALETTE.LIGHT_STONE);
      s.fillRect(ox + 5, oy + bodyY + 1, 6, 3, PALETTE.WHITE);
    }
  } else if (charId === 'spiky') {
    // Bright coral shoulder straps & coral shorts
    s.fillRect(ox + 4, oy + bodyY + 1, 2, 1, PALETTE.CORAL);
    s.fillRect(ox + 10, oy + bodyY + 1, 2, 1, PALETTE.CORAL);
    s.fillRect(ox + 4, oy + bodyY + 4, 8, 1, PALETTE.CORAL);
  } else if (charId === 'blonde') {
    // Dark jacket with crimson diagonal slash
    s.fillRect(ox + 4, oy + bodyY + 1, 8, 4, PALETTE.INK);
    s.set(ox + 5, oy + bodyY + 2, PALETTE.DARK_STONE);
    s.set(ox + 6, oy + bodyY + 1, PALETTE.DARK_STONE);
    if (dir === 'down') {
      s.fillRect(ox + 6, oy + bodyY + 3, 4, 1, PALETTE.HAIR_RED);
      s.fillRect(ox + 8, oy + bodyY + 4, 3, 1, PALETTE.CORAL);
    }
  }

  // --- 3. Head Base (rounded 10x9 chibi head) ---
  s.fillRect(ox + 4, oy + headY, 8, 1, PALETTE.INK);
  s.fillRect(ox + 3, oy + headY + 1, 10, 7, PALETTE.INK);
  s.fillRect(ox + 4, oy + headY + 8, 8, 1, PALETTE.INK);

  s.fillRect(ox + 4, oy + headY + 1, 8, 7, cfg.skin);
  s.fillRect(ox + 4, oy + headY + 7, 8, 1, cfg.skinShade);

  // --- 4. Eyes (front & sides) ---
  if (dir === 'down') {
    s.fillRect(ox + 5, oy + headY + 4, 2, 2, cfg.eye);
    s.fillRect(ox + 9, oy + headY + 4, 2, 2, cfg.eye);
    // Tiny specular highlight on eyes for lively look
    s.set(ox + 5, oy + headY + 4, PALETTE.WHITE);
    s.set(ox + 9, oy + headY + 4, PALETTE.WHITE);
  } else if (dir === 'left') {
    s.fillRect(ox + 4, oy + headY + 4, 2, 2, cfg.eye);
    s.set(ox + 4, oy + headY + 4, PALETTE.WHITE);
  } else if (dir === 'right') {
    s.fillRect(ox + 10, oy + headY + 4, 2, 2, cfg.eye);
    s.set(ox + 11, oy + headY + 4, PALETTE.WHITE);
  }

  // --- 5. Character-Specific Hair & Hats (all 4 directions!) ---
  const hy = headY;
  if (charId === 'sunhat') {
    // Blonde wavy side curls framing face/back
    s.fillRect(ox + 2, oy + hy + 4, 2, 5, PALETTE.INK);
    s.fillRect(ox + 3, oy + hy + 4, 1, 4, PALETTE.SAND);
    s.fillRect(ox + 12, oy + hy + 4, 2, 5, PALETTE.INK);
    s.fillRect(ox + 12, oy + hy + 4, 1, 4, PALETTE.SAND);
    if (dir === 'up') {
      s.fillRect(ox + 4, oy + hy + 4, 8, 5, PALETTE.WARM_CREAM);
      s.fillRect(ox + 4, oy + hy + 7, 8, 2, PALETTE.SAND);
    }
    // Wide-brim white sunhat
    s.fillRect(ox + 4, oy + hy - 3, 8, 4, PALETTE.INK);
    s.fillRect(ox + 5, oy + hy - 2, 6, 3, PALETTE.WHITE);
    s.fillRect(ox + 1, oy + hy + 1, 14, 3, PALETTE.INK);
    s.fillRect(ox + 2, oy + hy + 1, 12, 2, PALETTE.WHITE);
    s.fillRect(ox + 2, oy + hy + 2, 12, 1, PALETTE.LAVENDER);
    s.fillRect(ox + 4, oy + hy, 8, 1, PALETTE.LAVENDER);
  } else if (charId === 'beanie') {
    // Messy dark hair bangs / back
    s.fillRect(ox + 2, oy + hy + 2, 12, 3, PALETTE.INK);
    if (dir === 'down') {
      s.fillRect(ox + 4, oy + hy + 3, 8, 1, PALETTE.INK);
      s.set(ox + 3, oy + hy + 5, PALETTE.INK);
      s.set(ox + 12, oy + hy + 5, PALETTE.INK);
    } else if (dir === 'up') {
      s.fillRect(ox + 3, oy + hy + 2, 10, 7, PALETTE.INK);
      s.fillRect(ox + 5, oy + hy + 4, 6, 3, PALETTE.DARK_STONE);
    } else if (dir === 'left') {
      s.fillRect(ox + 7, oy + hy + 2, 6, 6, PALETTE.INK);
    } else {
      s.fillRect(ox + 3, oy + hy + 2, 6, 6, PALETTE.INK);
    }
    // Tall red pom-pom beanie with white patch
    s.fillRect(ox + 6, oy + hy - 5, 4, 2, PALETTE.INK);
    s.fillRect(ox + 7, oy + hy - 4, 2, 1, PALETTE.CORAL);
    s.fillRect(ox + 3, oy + hy - 3, 10, 6, PALETTE.INK);
    s.fillRect(ox + 4, oy + hy - 2, 8, 4, PALETTE.HAIR_RED);
    s.fillRect(ox + 4, oy + hy - 2, 6, 1, PALETTE.CORAL);
    s.fillRect(ox + 4, oy + hy + 1, 8, 1, PALETTE.HAIR_RED_DARK);
    if (dir === 'down') {
      s.fillRect(ox + 7, oy + hy, 2, 2, PALETTE.WHITE);
    }
  } else if (charId === 'cap') {
    // Dark curly hair under cap
    if (dir === 'up') {
      s.fillRect(ox + 3, oy + hy + 2, 10, 7, PALETTE.INK);
      s.fillRect(ox + 4, oy + hy + 4, 8, 3, PALETTE.DARK_STONE);
    } else if (dir === 'down') {
      s.fillRect(ox + 3, oy + hy + 3, 2, 4, PALETTE.INK);
      s.fillRect(ox + 11, oy + hy + 3, 2, 4, PALETTE.INK);
    } else if (dir === 'left') {
      s.fillRect(ox + 8, oy + hy + 3, 5, 5, PALETTE.INK);
    } else {
      s.fillRect(ox + 3, oy + hy + 3, 5, 5, PALETTE.INK);
    }
    // Dark charcoal cap + pond-shimmer blue visor + white crest
    s.fillRect(ox + 3, oy + hy - 2, 10, 5, PALETTE.INK);
    s.fillRect(ox + 4, oy + hy - 1, 8, 3, PALETTE.DARK_STONE);
    if (dir === 'down') {
      s.fillRect(ox + 7, oy + hy - 1, 2, 1, PALETTE.WHITE);
      s.fillRect(ox + 3, oy + hy + 2, 10, 2, PALETTE.INK);
      s.fillRect(ox + 4, oy + hy + 2, 8, 1, PALETTE.POND_SHIMMER);
    } else if (dir === 'left') {
      s.fillRect(ox + 2, oy + hy + 2, 6, 2, PALETTE.INK);
      s.fillRect(ox + 2, oy + hy + 2, 5, 1, PALETTE.POND_SHIMMER);
    } else if (dir === 'right') {
      s.fillRect(ox + 8, oy + hy + 2, 6, 2, PALETTE.INK);
      s.fillRect(ox + 9, oy + hy + 2, 5, 1, PALETTE.POND_SHIMMER);
    }
  } else if (charId === 'lab') {
    // Teal side hair tufts + white baseball cap with rainbow crest
    if (dir === 'up') {
      s.fillRect(ox + 3, oy + hy + 3, 10, 5, PALETTE.DEEP_SAGE);
      s.fillRect(ox + 4, oy + hy + 6, 8, 2, PALETTE.PINE_SHADOW);
    } else if (dir === 'down') {
      s.set(ox + 3, oy + hy + 3, PALETTE.MINT_SHADOW);
      s.set(ox + 12, oy + hy + 3, PALETTE.MINT_SHADOW);
    }
    s.fillRect(ox + 3, oy + hy - 2, 10, 5, PALETTE.INK);
    s.fillRect(ox + 4, oy + hy - 1, 8, 3, PALETTE.WHITE);
    s.fillRect(ox + 4, oy + hy + 1, 8, 1, PALETTE.LAVENDER);
    if (dir === 'down') {
      s.set(ox + 6, oy + hy, PALETTE.CORAL);
      s.set(ox + 7, oy + hy, PALETTE.HAIR_YELLOW);
      s.set(ox + 8, oy + hy, PALETTE.MINT);
      s.set(ox + 9, oy + hy, PALETTE.POND_SHIMMER);
    } else if (dir === 'left') {
      s.fillRect(ox + 2, oy + hy + 1, 4, 2, PALETTE.INK);
      s.fillRect(ox + 2, oy + hy + 1, 3, 1, PALETTE.WHITE);
    } else if (dir === 'right') {
      s.fillRect(ox + 10, oy + hy + 1, 4, 2, PALETTE.INK);
      s.fillRect(ox + 11, oy + hy + 1, 3, 1, PALETTE.WHITE);
    }
  } else if (charId === 'spiky') {
    // Tall dark pine-green spiky topknot hair
    s.fillRect(ox + 5, oy + hy - 4, 6, 3, PALETTE.INK);
    s.set(ox + 6, oy + hy - 3, PALETTE.DEEP_SAGE);
    s.set(ox + 8, oy + hy - 4, PALETTE.DEEP_SAGE);
    s.set(ox + 9, oy + hy - 3, PALETTE.LUSH_GREEN);
    s.fillRect(ox + 3, oy + hy - 1, 10, 4, PALETTE.INK);
    s.fillRect(ox + 4, oy + hy, 8, 2, PALETTE.PINE_SHADOW);
    s.fillRect(ox + 5, oy + hy, 5, 1, PALETTE.DEEP_SAGE);
    if (dir === 'up') {
      s.fillRect(ox + 3, oy + hy + 1, 10, 7, PALETTE.PINE_SHADOW);
      s.fillRect(ox + 4, oy + hy + 2, 8, 4, PALETTE.DEEP_SAGE);
    } else if (dir === 'down') {
      s.fillRect(ox + 3, oy + hy + 2, 1, 4, PALETTE.PINE_SHADOW);
      s.fillRect(ox + 12, oy + hy + 2, 1, 4, PALETTE.PINE_SHADOW);
    } else if (dir === 'left') {
      s.fillRect(ox + 8, oy + hy + 2, 5, 5, PALETTE.PINE_SHADOW);
    } else {
      s.fillRect(ox + 3, oy + hy + 2, 5, 5, PALETTE.PINE_SHADOW);
    }
  } else if (charId === 'blonde') {
    // Dramatic spiky asymmetrical blonde hair sweeping over left eye
    s.fillRect(ox + 2, oy + hy - 3, 11, 5, PALETTE.INK);
    s.fillRect(ox + 3, oy + hy - 2, 9, 4, PALETTE.WARM_CREAM);
    s.fillRect(ox + 5, oy + hy - 4, 4, 2, PALETTE.INK);
    s.fillRect(ox + 6, oy + hy - 3, 2, 1, PALETTE.WARM_CREAM);
    s.fillRect(ox + 8, oy + hy, 4, 2, PALETTE.SAND);
    if (dir === 'down') {
      // Swept bang covering right-viewer/left eye slightly
      s.fillRect(ox + 4, oy + hy + 2, 4, 3, PALETTE.WARM_CREAM);
      s.fillRect(ox + 4, oy + hy + 4, 3, 1, PALETTE.SAND);
    } else if (dir === 'up') {
      s.fillRect(ox + 3, oy + hy + 1, 10, 7, PALETTE.WARM_CREAM);
      s.fillRect(ox + 4, oy + hy + 5, 8, 3, PALETTE.SAND);
    } else if (dir === 'left') {
      s.fillRect(ox + 7, oy + hy + 1, 6, 6, PALETTE.WARM_CREAM);
      s.fillRect(ox + 9, oy + hy + 4, 4, 3, PALETTE.SAND);
    } else {
      s.fillRect(ox + 3, oy + hy + 1, 6, 6, PALETTE.WARM_CREAM);
      s.fillRect(ox + 3, oy + hy + 4, 4, 3, PALETTE.SAND);
    }
  }
}

function buildCharacterSheet(charId) {
  const s = new PixelSurface(96, 96);
  for (let row = 0; row < DIRECTIONS.length; row++) {
    for (let col = 0; col < 6; col++) {
      drawCharacterCell(s, col, row, DIRECTIONS[row], charId);
    }
  }
  return s;
}

function main() {
  const outputs = [
    ['player_base.png', buildPlayerBaseSheet()],
    ['player_hair_red.png', buildHairSheet('red')],
    ['player_hair_blue.png', buildHairSheet('blue')],
    ['player_hair_yellow.png', buildHairSheet('yellow')],
    ['player_hair_green.png', buildHairSheet('green')],
    ['char_sunhat.png', buildCharacterSheet('sunhat')],
    ['char_beanie.png', buildCharacterSheet('beanie')],
    ['char_cap.png', buildCharacterSheet('cap')],
    ['char_lab.png', buildCharacterSheet('lab')],
    ['char_spiky.png', buildCharacterSheet('spiky')],
    ['char_blonde.png', buildCharacterSheet('blonde')],
    ['player_fx.png', buildPlayerFxSheet()],
    ['village_tiles.png', buildVillageTilesSheet()],
    ['village_houses.png', buildVillageHousesSheet()],
    ['village_props.png', buildVillagePropsSheet()],
    ['pets.png', buildPetsSheet()],
    ['mounts.png', buildMountsSheet()],
    ['companions_fx.png', buildCompanionsFxSheet()],
    ['interior_tiles.png', buildInteriorTilesSheet()],
    ['interior_props.png', buildInteriorPropsSheet()],
    ['ui_icons.png', buildUiIconsSheet()],
    ['ambient_creatures.png', buildAmbientCreaturesSheet()],
  ];

  for (const [name, surface] of outputs) {
    const outPath = writePng(name, surface);
    console.log(`Generated ${path.relative(process.cwd(), outPath)} (${surface.width}x${surface.height})`);
  }
}

main();
