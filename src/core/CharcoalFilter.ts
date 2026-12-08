/**
 * Converts a captured scene snapshot into a monochrome charcoal-on-cream-paper sketch
 * matching docs/references/ref_snapshot_popup.jpg, plus a transparent charcoal etching
 * variant for blending onto the upper-right sandstone cave wall.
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

  // Build luminance buffer
  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i += 1) {
    const idx = i * 4;
    lum[i] = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
  }

  // Output buffers: card (warm cream paper + charcoal strokes) and wall (transparent ink)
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

  // Paper & charcoal ink colors
  const paperR = 242;
  const paperG = 232;
  const paperB = 210;
  const inkR = 34;
  const inkG = 27;
  const inkB = 22;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const idx = i * 4;

      // Sobel 3x3 edge magnitude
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

      const edgeMag = Math.min(255, Math.hypot(gx, gy) * 0.72);
      // Clean hand-drawn charcoal contours + gentle graphite shading
      const edgeStrength = Math.min(1, Math.max(0, (edgeMag - 34) / 130));

      // Subtle charcoal pencil shading in darker tonal regions (hair, tunic, rock shadows)
      const darkness = 1 - lum[i] / 255;
      const shadeStrength = Math.max(0, (darkness - 0.36) * 0.85);

      // Deterministic paper tooth / cross-hatch grain
      const grainHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = (grainHash - Math.floor(grainHash) - 0.5) * 12;

      // Soft warm corner vignette
      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const radial = Math.min(1, Math.hypot(nx, ny));
      const vignette = Math.max(0, (radial - 0.68) * 0.32);

      const charcoal = Math.min(1, edgeStrength * 0.78 + shadeStrength * 0.72 + vignette * 0.28);

      cardData[idx] = Math.max(0, Math.min(255, paperR * (1 - charcoal) + inkR * charcoal + grain));
      cardData[idx + 1] = Math.max(0, Math.min(255, paperG * (1 - charcoal) + inkG * charcoal + grain));
      cardData[idx + 2] = Math.max(0, Math.min(255, paperB * (1 - charcoal) + inkB * charcoal + grain));
      cardData[idx + 3] = 255;

      // Wall etching: ochre-charcoal strokes with soft feathered circular mask
      const wallMask = Math.max(0, Math.min(1, (0.96 - radial) * 3.2));
      const strokeAlpha = Math.min(1, (edgeStrength * 1.15 + shadeStrength * 0.42)) * wallMask;
      wallData[idx] = 52;
      wallData[idx + 1] = 36;
      wallData[idx + 2] = 24;
      wallData[idx + 3] = Math.round(strokeAlpha * 215);
    }
  }

  cardCtx.putImageData(cardImg, 0, 0);
  wallCtx.putImageData(wallImg, 0, 0);

  return {
    cardDataUrl: cardCanvas.toDataURL('image/png'),
    wallDataUrl: wallCanvas.toDataURL('image/png'),
  };
}
