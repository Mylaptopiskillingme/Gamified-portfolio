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
const houseGreetingsBlock = extractBlock(source, 'houseGreetings: {', '{', '}');

if (!contactBlock) {
  console.error('SHIP GATE FAILED: Missing `about.contact` block in src/content.ts');
  process.exit(1);
}

if (!houseGreetingsBlock) {
  console.error('SHIP GATE FAILED: Missing `houseGreetings` block in src/content.ts');
  process.exit(1);
}

function extractStringLiterals(text) {
  const literals = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    // Skip line comments
    if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    // Skip block comments
    if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      let val = '';
      while (i < text.length && text[i] !== quote) {
        if (text[i] === '\\' && i + 1 < text.length) {
          val += text[i + 1];
          i += 2;
          continue;
        }
        val += text[i];
        i++;
      }
      i++;
      literals.push(val);
      continue;
    }
    i++;
  }
  return literals;
}

const blocks = [
  { name: 'about.contact', text: contactBlock },
  ...(contactLinksBlock ? [{ name: 'about.contactLinks', text: contactLinksBlock }] : []),
  { name: 'houseGreetings', text: houseGreetingsBlock },
];

const violations = [];
for (const block of blocks) {
  const lines = block.text.split(/\r?\n/);
  for (const line of lines) {
    // Ignore pure single-line comments, check actual values
    const trimmed = line.trim();
    if (trimmed.startsWith('//')) continue;
    if (/\bTODO\b/i.test(line)) {
      violations.push(`  [${block.name}] TODO placeholder: ${trimmed}`);
    }
  }
}

// Strict houseGreetings checks: no empty `lines: []` and no empty/TODO strings
if (/lines\s*:\s*\[\s*\]/.test(houseGreetingsBlock)) {
  violations.push('  [houseGreetings] Found empty `lines: []` array');
}
const greetingStrings = extractStringLiterals(houseGreetingsBlock);
if (greetingStrings.length === 0) {
  violations.push('  [houseGreetings] Contains no greeting strings');
}
for (const str of greetingStrings) {
  if (str.trim().length === 0) {
    violations.push('  [houseGreetings] Found empty string literal ""');
  } else if (/\bTODO\b/i.test(str)) {
    violations.push(`  [houseGreetings] String contains "TODO": "${str}"`);
  }
}

if (violations.length > 0) {
  console.error('SHIP GATE FAILED: Content validation errors in src/content.ts:');
  for (const v of violations) {
    console.error(v);
  }
  process.exit(1);
}

console.log('Ship gate passed: contact data and houseGreetings in src/content.ts have no empty or TODO strings.');
