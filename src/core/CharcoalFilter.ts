/**
 * Converts a captured scene snapshot into:
 * 1. A monochrome charcoal-on-cream-paper sketch card (ref_snapshot_popup.jpg)
 * 2. A HIGH-CONTRAST dark charcoal + red-ochre cave wall etching backed by a
 *    soft light-sandstone contrast halo so rock drawings are crisp and unmistakable!
 */
export interface CharcoalResult {
  cardDataUrl: string;
  wallDataUrl: string;
}

export function applyCharcoalSketchFilter(
  source: HTMLImageElement | HTMLCanvasElement,
  size = 240
): CharcoalResult {
  const work = document.createElement('canvas');
  work.width = size;
  work.height = size;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { cardDataUrl: '', wallDataUrl: '' };
  }

  ctx.drawImage(source, 0, 0, size, size);
  const srcImg = ctx.getImageData(0, 0, size, size);
  const src = srcImg.data;

  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i += 1) {
    const idx = i * 4;
    lum[i] = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
  }

  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = size;
  cardCanvas.height = size;
  const cardCtx = cardCanvas.getContext('2d')!;
  const cardImg = cardCtx.createImageData(size, size);
  const cardData = cardImg.data;

  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = size;
  wallCanvas.height = size;
  const wallCtx = wallCanvas.getContext('2d')!;
  const wallImg = wallCtx.createImageData(size, size);
  const wallData = wallImg.data;

  const paperR = 244;
  const paperG = 236;
  const paperB = 216;
  const inkR = 30;
  const inkG = 23;
  const inkB = 18;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const idx = i * 4;

      let gx = 0;
      let gy = 0;
      if (x > 0 && x < size - 1 && y > 0 && y < size - 1) {
        const tl = lum[(y - 1) * size + (x - 1)];
        const tc = lum[(y - 1) * size + x];
        const tr = lum[(y - 1) * size + (x + 1)];
        const ml = lum[y * size + (x - 1)];
        const mr = lum[y * size + (x + 1)];
        const bl = lum[(y + 1) * size + (x - 1)];
        const bc = lum[(y + 1) * size + x];
        const br = lum[(y + 1) * size + (x + 1)];

        gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      }

      const edgeMag = Math.min(255, Math.hypot(gx, gy) * 0.85);
      const edgeStrength = Math.min(1, Math.max(0, (edgeMag - 28) / 110));

      const darkness = 1 - lum[i] / 255;
      const shadeStrength = Math.max(0, (darkness - 0.34) * 0.88);

      const grainHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = (grainHash - Math.floor(grainHash) - 0.5) * 11;

      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const radial = Math.min(1, Math.hypot(nx, ny));
      const vignette = Math.max(0, (radial - 0.68) * 0.3);

      const charcoal = Math.min(1, edgeStrength * 0.84 + shadeStrength * 0.7 + vignette * 0.25);

      cardData[idx] = Math.max(0, Math.min(255, paperR * (1 - charcoal) + inkR * charcoal + grain));
      cardData[idx + 1] = Math.max(0, Math.min(255, paperG * (1 - charcoal) + inkG * charcoal + grain));
      cardData[idx + 2] = Math.max(0, Math.min(255, paperB * (1 - charcoal) + inkB * charcoal + grain));
      cardData[idx + 3] = 255;

      // High-contrast cave wall etching:
      // Soft light-sandstone contrast backing + bold dark charcoal & red-ochre ink strokes
      const wallMask = Math.max(0, Math.min(1, (0.94 - radial) * 3.4));
      const boldStroke = Math.min(1, edgeStrength * 1.65 + shadeStrength * 0.72);

      if (boldStroke > 0.14) {
        // Bold dark charcoal + warm red-ochre pigment
        const mix = Math.min(1, (boldStroke - 0.14) * 1.45);
        wallData[idx] = Math.round(92 * (1 - mix) + 26 * mix); // deep charcoal / ochre
        wallData[idx + 1] = Math.round(44 * (1 - mix) + 19 * mix);
        wallData[idx + 2] = Math.round(24 * (1 - mix) + 14 * mix);
        wallData[idx + 3] = Math.round(Math.min(1, 0.45 + mix * 0.55) * wallMask * 248);
      } else {
        // Subtle light-stone contrast wash behind the drawing so lines pop on ochre cave wall
        wallData[idx] = 242;
        wallData[idx + 1] = 226;
        wallData[idx + 2] = 194;
        wallData[idx + 3] = Math.round(0.46 * wallMask * 255);
      }
    }
  }

  cardCtx.putImageData(cardImg, 0, 0);
  wallCtx.putImageData(wallImg, 0, 0);

  return {
    cardDataUrl: cardCanvas.toDataURL('image/png'),
    wallDataUrl: wallCanvas.toDataURL('image/png'),
  };
}
