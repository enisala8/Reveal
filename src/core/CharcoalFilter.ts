/**
 * Converts a captured scene snapshot into:
 * 1. `cardDataUrl`: Crisp monochrome charcoal-on-cream-paper sketch card (ref_snapshot_popup.jpg)
 * 2. `wallDataUrl`: Clean, 100%-transparent-background dark burnt-umber & red-ochre
 *    carved rock lines (ZERO white/cream halo!) designed to blend via MULTIPLY onto
 *    the sandstone cave wall like authentic prehistoric rock art.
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

  // Compute slightly smoothed luminance to eliminate grass/pebble noise on cave wall
  const rawLum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i += 1) {
    const idx = i * 4;
    rawLum[i] = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
  }

  const lum = new Float32Array(size * size);
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      lum[y * size + x] =
        (rawLum[(y - 1) * size + x] +
          rawLum[(y + 1) * size + x] +
          rawLum[y * size + (x - 1)] +
          rawLum[y * size + (x + 1)] +
          rawLum[y * size + x] * 2) /
        6;
    }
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
      if (x > 1 && x < size - 2 && y > 1 && y < size - 2) {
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

      const edgeMag = Math.min(255, Math.hypot(gx, gy) * 0.9);
      const edgeStrength = Math.min(1, Math.max(0, (edgeMag - 32) / 105));
      const darkness = 1 - lum[i] / 255;
      const shadeStrength = Math.max(0, (darkness - 0.36) * 0.85);

      const grainHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = (grainHash - Math.floor(grainHash) - 0.5) * 10;

      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const radial = Math.min(1, Math.hypot(nx, ny));
      const vignette = Math.max(0, (radial - 0.68) * 0.28);

      const charcoal = Math.min(1, edgeStrength * 0.86 + shadeStrength * 0.68 + vignette * 0.24);

      cardData[idx] = Math.max(0, Math.min(255, paperR * (1 - charcoal) + inkR * charcoal + grain));
      cardData[idx + 1] = Math.max(0, Math.min(255, paperG * (1 - charcoal) + inkG * charcoal + grain));
      cardData[idx + 2] = Math.max(0, Math.min(255, paperB * (1 - charcoal) + inkB * charcoal + grain));
      cardData[idx + 3] = 255;

      // CAVE WALL CARVING: 100% transparent background (ZERO white/cream halo!)
      // Only bold, clean dark-charcoal & burnt-ochre silhouette/contour lines remain.
      const wallMask = Math.max(0, Math.min(1, (0.9 - radial) * 4.0));
      const cleanLine = Math.max(0, (edgeMag - 52) / 92);
      const deepSilhouette = Math.max(0, (darkness - 0.58) * 1.4);
      const pigment = Math.min(1, cleanLine * 1.35 + deepSilhouette * 0.75);

      if (pigment > 0.18 && wallMask > 0.02) {
        const strong = Math.min(1, (pigment - 0.18) * 1.5);
        // Burnt ochre -> dark charcoal carved rock strokes
        wallData[idx] = Math.round(98 * (1 - strong) + 36 * strong);
        wallData[idx + 1] = Math.round(42 * (1 - strong) + 22 * strong);
        wallData[idx + 2] = Math.round(22 * (1 - strong) + 14 * strong);
        wallData[idx + 3] = Math.round(Math.min(1, 0.35 + strong * 0.65) * wallMask * 235);
      } else {
        wallData[idx] = 0;
        wallData[idx + 1] = 0;
        wallData[idx + 2] = 0;
        wallData[idx + 3] = 0;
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
