import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import init, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import sharp from 'sharp';

const cache = '.astro/note-images';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Only change image formats when every channel premultiplies to an exact
// integer. This also rejects hidden RGB that some WebP encoders discard.
function exactAlpha(pixels) {
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 255) continue;
    for (let c = i; c < i + 3; c++) {
      if (alpha === 0 ? pixels[c] !== 0 : (pixels[c] * alpha) % 255 !== 0) return false;
    }
  }
  return true;
}

// Even cache hits must match every decoded RGBA sample and the GIF timeline.
async function equivalent(pixels, before, encoded, format) {
  const candidate = sharp(encoded, { animated: true });
  const after = await candidate.metadata();
  if (after.format !== format) return false;
  for (const key of ['width', 'height', 'pages', 'pageHeight', 'loop', 'delay']) {
    if (!isDeepStrictEqual(before[key], after[key])) return false;
  }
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
    const pixels = await source.clone().ensureAlpha().raw().toBuffer();
    const webp = !meta.hasAlpha || exactAlpha(pixels);
    const png = meta.format === 'png' && meta.hasAlpha;
    const key = join(cache, digest(input) + '-v2');
    let best = input, hit = true;

    // Evaluate both encoders against the best valid candidate so far.
    // Store a verified PNG fallback at its original URL, including for zoom.
    for (const format of ['png', 'webp']) {
      if (format === 'png' ? !png : !webp) continue;
      const cached = key + '.' + format;
      const savedFile = await readFile(cached).catch(() => null);
      const previous = best;
      if (savedFile && await equivalent(pixels, meta, savedFile, format)) {
        if (savedFile.length < best.length) best = savedFile;
      } else {
        hit = false;
        for (const effort of format === 'png' ? [2, 4] : [4, 6]) {
          const encoded = format === 'png'
            ? Buffer.from(optimise(input, effort, false, false))
            : await source.clone().webp({ lossless: true, effort }).toBuffer();
          if (encoded.length < best.length && await equivalent(pixels, meta, encoded, format)) best = encoded;
        }
        if (previous !== best) await writeFile(cached, best);
      }
      if (previous === best) continue;
      if (format === 'png') {
        await writeFile(file, best);
      } else {
        const url = '/_astro/figure-' + digest(best).slice(0, 20) + '.webp';
        await writeFile(join(output, url), best);
        variants.set(path, url);
        files.add(url);
      }
    }
    if (best === input) continue;
    if (hit) reused++;
    saved += input.length - best.length;
    optimized++;
  }
  console.log(`Verified ${optimized}/${images.length} lossless note images (${reused} cached), saving ${saved} bytes.`);
  return variants;
}
