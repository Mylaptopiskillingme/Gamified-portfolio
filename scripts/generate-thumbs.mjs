#!/usr/bin/env node
/**
 * Exhibit Thumbnail Sync (`npm run thumbs`)
 *
 * Reads every project's `id` and optional `keyImage` from `src/content.ts`
 * and copies the original, full-resolution image untouched to
 * `src/assets/works/<id>-thumb.png` so My Work exhibits display crisp,
 * unpixelated artwork.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CONTENT_PATH = path.join(ROOT, 'src', 'content.ts');
const OUT_DIR = path.join(ROOT, 'src', 'assets', 'works');

function loadProjectsFromContent() {
  const src = fs.readFileSync(CONTENT_PATH, 'utf8');
  const startIdx = src.indexOf('projects: [');
  if (startIdx === -1) return [];

  let depth = 0;
  let endIdx = -1;
  for (let i = src.indexOf('[', startIdx); i < src.length; i++) {
    if (src[i] === '[') depth++;
    else if (src[i] === ']') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) return [];

  const block = src.slice(startIdx, endIdx + 1);
  const projects = [];
  let braceDepth = 0;
  let objStart = -1;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (ch === '{') {
      if (braceDepth === 0) objStart = i;
      braceDepth++;
    } else if (ch === '}') {
      braceDepth--;
      if (braceDepth === 0 && objStart !== -1) {
        const objStr = block.slice(objStart, i + 1);
        const idMatch = objStr.match(/\bid\s*:\s*['"]([^'"]+)['"]/);
        const keyImgMatch = objStr.match(/\bkeyImage\s*:\s*['"]([^'"]+)['"]/);
        if (idMatch) {
          projects.push({
            id: idMatch[1],
            keyImage: keyImgMatch ? keyImgMatch[1] : null,
          });
        }
        objStart = -1;
      }
    }
  }
  return projects;
}

function main() {
  const projects = loadProjectsFromContent();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let copied = 0;
  for (const project of projects) {
    if (!project.keyImage) {
      console.log(`[thumbs] Skipping "${project.id}" (no keyImage set; fallback art will be used).`);
      continue;
    }
    const srcPath = path.resolve(ROOT, project.keyImage);
    if (!fs.existsSync(srcPath)) {
      console.warn(`[thumbs] Warning: keyImage not found for "${project.id}" at ${project.keyImage}; skipping.`);
      continue;
    }
    const outPath = path.join(OUT_DIR, `${project.id}-thumb.png`);
    fs.copyFileSync(srcPath, outPath);
    copied++;
    console.log(`[thumbs] Copied full-resolution ${path.relative(ROOT, outPath)}`);
  }

  console.log(`[thumbs] Done: ${copied}/${projects.length} exhibit thumbnail(s) synced.`);
}

main();
