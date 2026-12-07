/**
 * Build-time Ship Gate for Contact Data.
 *
 * Fails `npm run build` if any contact field in `src/content.ts` (`contact` or
 * `contactLinks`) contains "TODO" so placeholder links can never ship.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentPath = path.resolve(__dirname, '../src/content.ts');
const source = fs.readFileSync(contentPath, 'utf8');

function extractBlock(text, startToken, openChar, closeChar) {
  const startIdx = text.indexOf(startToken);
  if (startIdx === -1) return null;
  const openIdx = text.indexOf(openChar, startIdx);
  if (openIdx === -1) return null;

  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (!inDouble && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;

    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return text.slice(openIdx, i + 1);
      }
    }
  }
  return null;
}

const contactBlock = extractBlock(source, 'contact: {', '{', '}');
const contactLinksBlock = extractBlock(source, 'contactLinks: [', '[', ']');

if (!contactBlock) {
  console.error('SHIP GATE FAILED: Missing `about.contact` block in src/content.ts');
  process.exit(1);
}

const blocks = [
  { name: 'about.contact', text: contactBlock },
  ...(contactLinksBlock ? [{ name: 'about.contactLinks', text: contactLinksBlock }] : []),
];

const violations = [];
for (const block of blocks) {
  const lines = block.text.split(/\r?\n/);
  for (const line of lines) {
    // Ignore pure single-line comments, check actual values
    const trimmed = line.trim();
    if (trimmed.startsWith('//')) continue;
    if (/\bTODO\b/i.test(line)) {
      violations.push(`  [${block.name}] ${trimmed}`);
    }
  }
}

if (violations.length > 0) {
  console.error('SHIP GATE FAILED: Contact data in src/content.ts contains "TODO" placeholders:');
  for (const v of violations) {
    console.error(v);
  }
  process.exit(1);
}

console.log('Ship gate passed: contact data in src/content.ts has no TODO placeholders.');
