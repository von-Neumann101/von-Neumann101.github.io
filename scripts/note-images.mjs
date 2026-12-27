import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import init, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import sharp from 'sharp';

const cache = '.astro/note-images';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Validate even cached candidates. A different GIF timeline or a single
// changed RGBA sample disqualifies an encoding, regardless of its size.
async function equivalent(source, before, encoded, format) {
  const candidate = sharp(encoded, { animated: true });
  const after = await candidate.metadata();
  if (after.format !== format) return false;
  for (const key of ['width', 'height', 'pages', 'pageHeight', 'loop', 'delay']) {
    if (!isDeepStrictEqual(before[key], after[key])) return false;
  }
  const pixels = await source.ensureAlpha().raw().toBuffer();
  return pixels.equals(await candidate.ensureAlpha().raw().toBuffer());
}

export async function noteImages(output, files) {
  const variants = new Map();
  const images = [...files].filter(path => /^\/notes\/.*\.(png|gif)$/i.test(path));
  if (!images.length) return variants;
  const wasm = import.meta.resolve('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm');
  await init(await WebAssembly.compile(await readFile(new URL(wasm))));
  await mkdir(cache, { recursive: true });
  await mkdir(join(output, '_astro'), { recursive: true });
  let saved = 0, optimized = 0, reused = 0;

  // Process sequentially to bound decoded memory for multi-frame images.
  for (const path of images) {
    const file = join(output, path);
    const input = await readFile(file);
    const source = sharp(input, { animated: true });
    const meta = await source.metadata();
    if (meta.depth !== 'uchar' || meta.hasProfile || meta.orientation > 1) continue;
    if (meta.format === 'png' && meta.pages > 1) continue;
    // Browser decoders can round partial alpha differently across formats.
    // Preserve PNG for transparent artwork and use lossless WebP for opaque
    // diagrams and the verified GIF timeline.
    const png = meta.format === 'png' && meta.hasAlpha;
    const format = png ? 'png' : 'webp';
    const cached = join(cache, digest(input) + '.' + format);
    const hit = await readFile(cached).catch(() => null);
    let encoded = hit;
    if (hit) reused++;
    else if (png) {
      // Disable interlacing and alpha simplification, including transparent RGB.
      encoded = Buffer.from(optimise(input, 2, false, false));
    } else {
      encoded = await source.clone().webp({ lossless: true, effort: 4 }).toBuffer();
    }
    if (encoded.length >= input.length || !(await equivalent(source, meta, encoded, format))) continue;
    if (png) {
      // Only the published copy is compressed. Zoom and inline views share it.
      await writeFile(file, encoded);
    } else {
      const url = '/_astro/figure-' + digest(encoded).slice(0, 20) + '.webp';
      await writeFile(join(output, url), encoded);
      variants.set(path, url);
    }
    if (!hit) await writeFile(cached, encoded);
    saved += input.length - encoded.length;
    optimized++;
  }
  console.log(`Verified ${optimized}/${images.length} lossless note images (${reused} cached), saving ${saved} bytes.`);
  return variants;
}
