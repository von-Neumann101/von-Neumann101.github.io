import type { APIRoute } from 'astro';
import sharp from 'sharp';

// Extract the two possible starting frames from the existing 5 × 2 sheet.
// No resizing, requantization or change of color profile.
export function getStaticPaths() {
  return ['input', 'output'].map(pose => ({ params: { pose } }));
}

export const GET: APIRoute = async ({ params }) => {
  const sheet = sharp('public/manifold-stages.webp');
  const { width, height } = await sheet.metadata();
  const side = width / 5;
  if (side * 2 !== height) throw new Error('Unexpected manifold sheet dimensions');
  const poster = await sheet
    .extract({ left: params.pose === 'input' ? 0 : 4 * side, top: 0, width: side, height: side })
    .keepIccProfile()
    .webp({ lossless: true, effort: 5 })
    .toBuffer();
  return new Response(new Uint8Array(poster), { headers: { 'Content-Type': 'image/webp' } });
};
