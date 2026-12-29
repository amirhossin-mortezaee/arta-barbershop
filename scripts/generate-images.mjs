/**
 * Generates the barbershop's photo set (public/images/*.jpg) with the free
 * Pollinations "sana" text-to-image model, trims the small watermark strip at
 * the bottom, resizes to the exact dimensions the UI expects, and composes the
 * 1200x630 social preview (og.jpg) used by Open Graph / Telegram / Bale.
 *
 * Usage:
 *   npm run images                 # generate everything that is missing
 *   npm run images -- --force      # re-download all raw images and rebuild
 *   npm run images -- --only=hero,gallery-2
 *   npm run images -- --og-only    # only rebuild og.jpg from hero.jpg
 *
 * Raw downloads are cached in tmp/images-raw/ (gitignored) so a re-run only
 * re-processes instead of asking the model again. Replace the files in
 * public/images/ with real photos of the shop whenever available — keep the
 * same file names.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(ROOT, 'tmp', 'images-raw');
const OUT_DIR = path.join(ROOT, 'public', 'images');
const MODEL = 'sana';
const TRIM_BOTTOM = 0.07; // removes the pollinations.ai watermark strip
// The free tier allows roughly one image per 45 seconds per IP, so requests are
// sent one at a time with a safe gap. Raise concurrency only with a registered token.
const CONCURRENCY = 1;
const MIN_GAP_MS = 50_000;
const RATE_LIMIT_WAIT_MS = 50_000;

/** @type {{ name: string, width: number, height: number, seed: number, prompt: string }[]} */
const JOBS = [
  {
    name: 'hero',
    width: 900,
    height: 1120,
    seed: 101,
    prompt:
      'Cinematic portrait of a handsome young middle-eastern man with a fresh skin fade and textured crop haircut, neatly trimmed beard, wearing a dark barber cape, sitting in a barber chair in a dark moody barbershop, warm golden rim light, bokeh bulbs, editorial photography, 85mm lens, shallow depth of field, high detail',
  },
  {
    name: 'shop',
    width: 880,
    height: 1040,
    seed: 202,
    prompt:
      'Interior of a premium modern barbershop, vintage leather barber chairs, large mirrors with warm Edison bulbs, dark wood and brass details, marble counter with grooming tools, empty shop, moody warm lighting, photorealistic interior photography, wide angle',
  },
  {
    name: 'gallery-1',
    width: 1000,
    height: 1300,
    seed: 303,
    prompt:
      'Close-up back and side view of a young man with a sharp skin fade haircut and textured crop on top, barbershop setting, warm moody lighting, professional hair salon photography, high detail',
  },
  {
    name: 'gallery-2',
    width: 1000,
    height: 1300,
    seed: 404,
    prompt:
      'Portrait of a stylish man with a classic side part haircut, glossy neatly combed hair, light stubble, dark barbershop background, warm cinematic lighting, editorial photography, high detail',
  },
  {
    name: 'gallery-3',
    width: 1000,
    height: 1300,
    seed: 505,
    prompt:
      'Close-up of a bearded man receiving a precise beard line-up and trim from a barber with a straight razor, sharp cheek line, dark barbershop, warm dramatic lighting, photorealistic, high detail',
  },
  {
    name: 'gallery-4',
    width: 1000,
    height: 1300,
    seed: 606,
    prompt:
      'Traditional hot towel shave, barber wrapping a steaming white towel around the face of a relaxed man in a leather barber chair, straight razor on the counter, dark moody barbershop, warm light, photorealistic',
  },
  {
    name: 'gallery-5',
    width: 1000,
    height: 1300,
    seed: 707,
    prompt:
      'Side profile of a young man with smoky ash grey hair color and subtle highlights, modern textured haircut, dark background, moody studio lighting, salon photography, high detail',
  },
  {
    name: 'gallery-6',
    width: 1000,
    height: 700,
    seed: 808,
    prompt:
      'Handsome groom in an elegant dark suit getting a final grooming touch-up in a luxury barbershop before his wedding, relaxed confident smile, warm golden lighting, cinematic photography',
  },
  {
    name: 'barber-1',
    width: 600,
    height: 750,
    seed: 909,
    prompt:
      'Portrait of a confident male barber in his early thirties with short dark hair and a well-groomed beard, wearing a black apron over a white shirt, holding scissors, standing in a dark stylish barbershop, warm golden lighting, photorealistic',
  },
  {
    name: 'barber-2',
    width: 600,
    height: 750,
    seed: 1010,
    prompt:
      'Portrait of a friendly young male barber with styled hair and light beard, wearing a black barber apron, standing in a stylish dark barbershop with warm lighting, photorealistic',
  },
  {
    name: 'barber-3',
    width: 600,
    height: 750,
    seed: 1111,
    prompt:
      'Portrait of a mature male barber in his forties with grey-streaked hair and a neat moustache, wearing a burgundy apron, arms crossed, standing in a vintage dark barbershop with warm lighting, photorealistic',
  },
];

const args = process.argv.slice(2);
const force = args.includes('--force');
const ogOnly = args.includes('--og-only');
const onlyArg = args.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildUrl(job) {
  const params = new URLSearchParams({
    width: String(job.width),
    height: String(job.height),
    model: MODEL,
    nologo: 'true',
    seed: String(job.seed),
  });
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(job.prompt)}?${params.toString()}`;
}

let nextRequestAt = 0;

/** Serializes request starts so we never trip the free-tier limit. */
async function waitForSlot() {
  const now = Date.now();
  const wait = Math.max(0, nextRequestAt - now);
  nextRequestAt = Math.max(now, nextRequestAt) + MIN_GAP_MS;
  if (wait > 0) await sleep(wait);
}

async function download(job, attempt = 1) {
  const rawPath = path.join(RAW_DIR, `${job.name}.jpg`);
  if (existsSync(rawPath) && !force) return rawPath;
  await waitForSlot();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(buildUrl(job), { signal: controller.signal });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.startsWith('image/')) {
      const body = await res.text().catch(() => '');
      const err = new Error(`HTTP ${res.status} ${type} ${body.slice(0, 120)}`);
      err.rateLimited = res.status === 402 || res.status === 429 || body.includes('FREE_LIMIT');
      throw err;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(buf).metadata();
    if (!meta.width || meta.width < 300) throw new Error('image too small');
    writeFileSync(rawPath, buf);
    return rawPath;
  } catch (error) {
    if (attempt >= 8) throw error;
    const wait = error.rateLimited ? RATE_LIMIT_WAIT_MS : Math.min(3000 * attempt, 15_000);
    console.warn(`  ↻ ${job.name}: ${error.message.slice(0, 90)} — retry ${attempt}/7 in ${Math.round(wait / 1000)}s`);
    await sleep(wait);
    return download(job, attempt + 1);
  } finally {
    clearTimeout(timer);
  }
}

async function processJob(job) {
  const rawPath = await download(job);
  const meta = await sharp(rawPath).metadata();
  const trim = Math.round(meta.height * TRIM_BOTTOM);
  // Trim the watermark strip, upscale small outputs a little if needed, then cover-crop to the UI dimensions.
  const pipeline = sharp(rawPath)
    .extract({ left: 0, top: 0, width: meta.width, height: meta.height - trim })
    .resize(job.width, job.height, { fit: 'cover', position: 'centre', kernel: 'lanczos3' });
  if (meta.width < job.width) pipeline.sharpen({ sigma: 0.6 });
  const outPath = path.join(OUT_DIR, `${job.name}.jpg`);
  const info = await pipeline.jpeg({ quality: 84, mozjpeg: true }).toFile(outPath);
  console.log(`✓ ${job.name}.jpg  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
}

async function buildOg() {
  const heroPath = path.join(OUT_DIR, 'hero.jpg');
  const logoPath = path.join(ROOT, 'public', 'logo-mark.svg');
  if (!existsSync(heroPath)) throw new Error('hero.jpg not found — generate images first');
  const W = 1200;
  const H = 630;
  const logoSize = 168;
  const margin = 56;
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#0d0c0a" stop-opacity="0.88"/><stop offset="0.55" stop-color="#0d0c0a" stop-opacity="0.35"/><stop offset="1" stop-color="#0d0c0a" stop-opacity="0"/></linearGradient><linearGradient id="b" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#0d0c0a" stop-opacity="0.7"/><stop offset="0.3" stop-color="#0d0c0a" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#b)"/></svg>`,
  );
  const logo = await sharp(readFileSync(logoPath), { density: 300 }).resize(logoSize, logoSize).png().toBuffer();
  const outPath = path.join(OUT_DIR, 'og.jpg');
  // Anchor to the top so the model's head/face stays inside the wide 1200x630 crop.
  const info = await sharp(heroPath)
    .resize(W, H, { fit: 'cover', position: 'north' })
    .composite([
      { input: shade, left: 0, top: 0 },
      { input: logo, left: W - logoSize - margin, top: H - logoSize - margin },
    ])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(outPath);
  console.log(`✓ og.jpg  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
}

async function main() {
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });

  if (!ogOnly) {
    const jobs = JOBS.filter((job) => !only || only.has(job.name));
    if (!jobs.length) throw new Error('No matching image names. Available: ' + JOBS.map((j) => j.name).join(', '));
    const queue = [...jobs];
    const failures = [];
    const worker = async () => {
      while (queue.length) {
        const job = queue.shift();
        try {
          await processJob(job);
        } catch (error) {
          failures.push({ name: job.name, message: error.message });
          console.error(`✗ ${job.name}: ${error.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));
    if (failures.length) {
      console.error(`${failures.length} image(s) failed. Re-run the command to retry only the missing ones.`);
      process.exitCode = 1;
    }
  }

  if (!only || only.has('og') || ogOnly) {
    const needsHero = ogOnly || only?.has('og');
    if (needsHero && !existsSync(path.join(OUT_DIR, 'hero.jpg'))) {
      console.log('hero.jpg missing — generating hero before og.jpg…');
      await processJob(JOBS[0]);
    }
    await buildOg();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
