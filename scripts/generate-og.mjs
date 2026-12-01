/**
 * Deterministic 1200x630 Pixel-Art Social Share Image Generator (`public/og-image.png`).
 *
 * Uses the exact 32-colour Art Bible palette and blits the real chibi character
 * from `src/assets/sprites/player_base.png` at crisp integer pixel scale (5x).
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const LOGICAL_W = 240;
const LOGICAL_H = 126;
const SCALE = 5; // 240*5 = 1200, 126*5 = 630

const PAL = {
  INK: '#14121F',
  WHITE: '#FFFFFF',
  LAVENDER: '#B8B5E6',
  DEEP_LAVENDER: '#8C88C8',
  SAGE: '#8FBF8A',
  LUSH_GREEN: '#6FA876',
  PINE_SHADOW: '#2E5E4E',
  SAND: '#E8D8B0',
  WARM_CREAM: '#F5ECD6',
  CORAL: '#E8735A',
  INDIGO: '#5B5BD6',
  INDIGO_LIGHT: '#8888EE',
  MINT: '#3FC1A5',
  HAIR_YELLOW: '#F2C94C',
  DARK_STONE: '#717087',
};

const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function hexRgba(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
    255,
  ];
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  let off = 8, w = 0, h = 0;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idats.push(data);
    }
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = w * 4;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const rs = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? px[y * stride + x - 4] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? px[(y - 1) * stride + x - 4] : 0;
      const val = raw[rs + x];
      let out = val;
      if (f === 1) out = (val + a) & 255;
      else if (f === 2) out = (val + b) & 255;
      else if (f === 3) out = (val + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        out = (val + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      px[y * stride + x] = out;
    }
  }
  return { w, h, px };
}

function encodePng(w, h, px) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const buf = Buffer.alloc(LOGICAL_W * LOGICAL_H * 4);
const setPx = (x, y, hex) => {
  if (x < 0 || y < 0 || x >= LOGICAL_W || y >= LOGICAL_H) return;
  const [r, g, b, a] = hexRgba(hex);
  const i = (y * LOGICAL_W + x) * 4;
  buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
};
const fillRect = (x, y, w, h, hex) => {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) setPx(x + dx, y + dy, hex);
};

function drawTextCentered(text, cx, y, scale, color, shadowColor) {
  const chars = text.toUpperCase().split('');
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    const g = GLYPHS[chars[i]] ?? GLYPHS[' '];
    totalW += g[0].length * scale + (i < chars.length - 1 ? scale : 0);
  }
  let curX = Math.round(cx - totalW / 2);
  for (const ch of chars) {
    const g = GLYPHS[ch] ?? GLYPHS[' '];
    for (let gy = 0; gy < g.length; gy++) {
      for (let gx = 0; gx < g[gy].length; gx++) {
        if (g[gy][gx] !== '1') continue;
        if (shadowColor) fillRect(curX + gx * scale + 1, y + gy * scale + 1, scale, scale, shadowColor);
        fillRect(curX + gx * scale, y + gy * scale, scale, scale, color);
      }
    }
    curX += (g[0].length + 1) * scale;
  }
}

// 1. Backdrop & double pixel frame
fillRect(0, 0, LOGICAL_W, LOGICAL_H, PAL.INK);
const fx = 10, fy = 10, fw = LOGICAL_W - 20, fh = LOGICAL_H - 20;
fillRect(fx - 2, fy - 2, fw + 4, fh + 4, PAL.LAVENDER);
fillRect(fx - 2, fy - 2, fw + 3, 1, PAL.WHITE);
fillRect(fx - 2, fy - 2, 1, fh + 3, PAL.WHITE);
fillRect(fx - 1, fy - 1, fw + 2, fh + 2, PAL.DEEP_LAVENDER);
fillRect(fx, fy, fw, fh, PAL.INK);

// Gold corner rivets
fillRect(fx + 3, fy + 3, 2, 2, PAL.HAIR_YELLOW);
fillRect(fx + fw - 5, fy + 3, 2, 2, PAL.HAIR_YELLOW);
fillRect(fx + 3, fy + fh - 5, 2, 2, PAL.HAIR_YELLOW);
fillRect(fx + fw - 5, fy + fh - 5, 2, 2, PAL.HAIR_YELLOW);

// 2. Sage & sand stage + real chibi sprite scaled 2x
const stageW = 74, stageX = Math.round((LOGICAL_W - stageW) / 2), stageY = 50;
fillRect(stageX, stageY + 6, stageW, 2, PAL.PINE_SHADOW);
fillRect(stageX, stageY, stageW, 6, PAL.SAGE);
fillRect(stageX + 8, stageY + 2, stageW - 16, 2, PAL.SAND);

const playerPng = decodePng(path.resolve('src/assets/sprites/player_base.png'));
const chibiScale = 2;
const chibiX = Math.round(LOGICAL_W / 2 - (16 * chibiScale) / 2);
const chibiY = stageY - 19 * chibiScale;
for (let y = 0; y < 24; y++) {
  for (let x = 0; x < 16; x++) {
    const si = (y * playerPng.w + x) * 4;
    if (playerPng.px[si + 3] === 0) continue;
    const hex = '#' + [playerPng.px[si], playerPng.px[si + 1], playerPng.px[si + 2]]
      .map((v) => v.toString(16).padStart(2, '0')).join('');
    fillRect(chibiX + x * chibiScale, chibiY + y * chibiScale, chibiScale, chibiScale, hex);
  }
}

// 3. Title "SKANDHA" + "UI/UX DESIGNER" + accent gems
drawTextCentered('SKANDHA', LOGICAL_W / 2 + 1, 67, 2, PAL.INDIGO);
drawTextCentered('SKANDHA', LOGICAL_W / 2, 66, 2, PAL.WHITE, PAL.DEEP_LAVENDER);
drawTextCentered('UI/UX DESIGNER', LOGICAL_W / 2, 87, 1, PAL.LAVENDER);

// House accent gems flanking subtitle
const gemY = 89;
fillRect(58, gemY, 3, 3, PAL.CORAL);
fillRect(63, gemY, 3, 3, PAL.INDIGO_LIGHT);
fillRect(68, gemY, 3, 3, PAL.MINT);
fillRect(LOGICAL_W - 71, gemY, 3, 3, PAL.MINT);
fillRect(LOGICAL_W - 66, gemY, 3, 3, PAL.INDIGO_LIGHT);
fillRect(LOGICAL_W - 61, gemY, 3, 3, PAL.CORAL);

// Divider & tagline
fillRect(42, 99, LOGICAL_W - 84, 1, PAL.DARK_STONE);
fillRect(LOGICAL_W / 2 - 3, 99, 6, 1, PAL.HAIR_YELLOW);
drawTextCentered('INTERACTIVE PIXEL PORTFOLIO', LOGICAL_W / 2, 105, 1, PAL.SAND);

// 4. Upscale 5x nearest-neighbor -> 1200x630
const outW = LOGICAL_W * SCALE;
const outH = LOGICAL_H * SCALE;
const out = Buffer.alloc(outW * outH * 4);
for (let y = 0; y < outH; y++) {
  const sy = Math.floor(y / SCALE);
  for (let x = 0; x < outW; x++) {
    const sx = Math.floor(x / SCALE);
    const si = (sy * LOGICAL_W + sx) * 4;
    const di = (y * outW + x) * 4;
    out[di] = buf[si];
    out[di + 1] = buf[si + 1];
    out[di + 2] = buf[si + 2];
    out[di + 3] = buf[si + 3];
  }
}

const outPath = path.resolve('public', 'og-image.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, encodePng(outW, outH, out));
console.log(`Generated ${path.relative(process.cwd(), outPath)} (${outW}x${outH})`);
