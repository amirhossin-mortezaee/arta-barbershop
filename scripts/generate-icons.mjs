/**
 * Generates the PWA / app icons from a single inline SVG mark.
 * Run with: node scripts/generate-icons.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = path.join(root, 'public', 'icons');
await mkdir(iconsDir, { recursive: true });

const SCISSORS = `
  <circle cx="6" cy="6" r="3" />
  <path d="M8.12 8.12 12 12" />
  <path d="M20 4 8.12 15.88" />
  <circle cx="6" cy="18" r="3" />
  <path d="M14.8 14.8 20 20" />
`;

function regularSvg({ rounded = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="28%" cy="18%" r="95%">
      <stop offset="0" stop-color="#231c14"/>
      <stop offset="0.55" stop-color="#12100c"/>
      <stop offset="1" stop-color="#090806"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded ? 116 : 0}" fill="url(#bg)"/>
  <rect x="20" y="20" width="472" height="472" rx="${rounded ? 98 : 0}" fill="none" stroke="#d6a35c" stroke-width="9" opacity="${rounded ? 0.55 : 0}"/>
  <circle cx="256" cy="248" r="158" fill="none" stroke="#d6a35c" stroke-width="3" opacity="0.24"/>
  <g transform="translate(128 120) scale(10.6667)" fill="none" stroke="#d6a35c" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
    ${SCISSORS}
  </g>
  <rect x="206" y="426" width="100" height="8" rx="4" fill="#d6a35c"/>
</svg>`;
}

function maskableSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="30%" cy="22%" r="95%">
      <stop offset="0" stop-color="#241d15"/>
      <stop offset="0.6" stop-color="#12100c"/>
      <stop offset="1" stop-color="#090806"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="142" fill="none" stroke="#d6a35c" stroke-width="3" opacity="0.26"/>
  <g transform="translate(150 158) scale(8.8)" fill="none" stroke="#d6a35c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    ${SCISSORS}
  </g>
  <rect x="214" y="392" width="84" height="7" rx="3.5" fill="#d6a35c"/>
</svg>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="bg" cx="28%" cy="18%" r="95%">
      <stop offset="0" stop-color="#231c14"/>
      <stop offset="0.6" stop-color="#12100c"/>
      <stop offset="1" stop-color="#090806"/>
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#bg)"/>
  <rect x="2.2" y="2.2" width="59.6" height="59.6" rx="13" fill="none" stroke="#d6a35c" stroke-width="1.6" opacity="0.65"/>
  <g transform="translate(15.5 13.5) scale(1.38)" fill="none" stroke="#d6a35c" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    ${SCISSORS}
  </g>
</svg>`;

const regular = Buffer.from(regularSvg());
const maskable = Buffer.from(maskableSvg());

await writeFile(path.join(root, 'public', 'favicon.svg'), favicon, 'utf8');

const regular1024 = await sharp(regular, { density: 192 }).resize(1024, 1024).png().toBuffer();
const maskable1024 = await sharp(maskable, { density: 192 }).resize(1024, 1024).png().toBuffer();

await writeFile(path.join(iconsDir, 'icon-192.png'), await sharp(regular1024).resize(192, 192).png().toBuffer());
await writeFile(path.join(iconsDir, 'icon-512.png'), await sharp(regular1024).resize(512, 512).png().toBuffer());
await writeFile(path.join(iconsDir, 'maskable-512.png'), await sharp(maskable1024).resize(512, 512).png().toBuffer());
await writeFile(path.join(iconsDir, 'apple-touch-icon.png'), await sharp(regular1024).resize(180, 180).png().toBuffer());
await writeFile(path.join(root, 'public', 'logo-mark.svg'), regularSvg({ rounded: true }), 'utf8');

console.log('Generated icons in', iconsDir);
