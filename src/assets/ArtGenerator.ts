import Phaser from 'phaser';

const INK = '#2b1e14';
const DPR = 2;

function createHiDpiTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, width * DPR, height * DPR);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.save();
  ctx.scale(DPR, DPR);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx, width, height);
  ctx.restore();
  tex.refresh();
}

function drawRock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  baseColor = '#938e80',
  highlightColor = '#b7b1a1',
  moss = false
): void {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(30, 24, 16, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + ry * 0.65, rx * 1.05, ry * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Organic boulder shape
  ctx.beginPath();
  ctx.moveTo(x - rx, y + ry * 0.2);
  ctx.bezierCurveTo(x - rx * 1.05, y - ry * 0.65, x - rx * 0.35, y - ry * 1.05, x + rx * 0.15, y - ry * 0.95);
  ctx.bezierCurveTo(x + rx * 0.85, y - ry * 0.85, x + rx * 1.08, y - ry * 0.2, x + rx * 0.95, y + ry * 0.4);
  ctx.bezierCurveTo(x + rx * 0.65, y + ry * 0.88, x - rx * 0.68, y + ry * 0.85, x - rx, y + ry * 0.2);
  ctx.closePath();

  const grad = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  grad.addColorStop(0, highlightColor);
  grad.addColorStop(0.55, baseColor);
  grad.addColorStop(1, '#686256');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Facet line
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.55, y - ry * 0.2);
  ctx.quadraticCurveTo(x, y - ry * 0.45, x + rx * 0.45, y - ry * 0.05);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(43, 30, 20, 0.35)';
  ctx.stroke();

  if (moss) {
    ctx.fillStyle = '#6f9638';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.22, y - ry * 0.55, rx * 0.42, ry * 0.24, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTreeCanopy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1,
  withTrunk = true
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (withTrunk) {
    // Trunk ground shadow
    ctx.fillStyle = 'rgba(26, 20, 12, 0.26)';
    ctx.beginPath();
    ctx.ellipse(6, 72, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.beginPath();
    ctx.moveTo(-13, 12);
    ctx.quadraticCurveTo(-11, 48, -24, 72);
    ctx.quadraticCurveTo(-4, 67, 4, 75);
    ctx.quadraticCurveTo(10, 66, 22, 70);
    ctx.quadraticCurveTo(10, 44, 12, 12);
    ctx.closePath();
    const trunkGrad = ctx.createLinearGradient(-18, 20, 18, 60);
    trunkGrad.addColorStop(0, '#855834');
    trunkGrad.addColorStop(0.6, '#694225');
    trunkGrad.addColorStop(1, '#4c2e19');
    ctx.fillStyle = trunkGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Vine wrapped on trunk
    ctx.beginPath();
    ctx.moveTo(-10, 34);
    ctx.quadraticCurveTo(4, 42, 12, 36);
    ctx.moveTo(-12, 46);
    ctx.quadraticCurveTo(2, 54, 14, 48);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#57822e';
    ctx.stroke();
  }

  // Deep shadow leaf clusters
  const shadowPuffs = [
    [-32, 6, 26],
    [32, 4, 27],
    [0, 14, 30],
    [-22, -16, 27],
    [24, -18, 26],
    [0, -28, 28],
  ];
  ctx.fillStyle = '#3b5c22';
  for (const [px, py, pr] of shadowPuffs) {
    ctx.beginPath();
    ctx.arc(px, py + 4, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mid leaf clusters
  const midPuffs = [
    [-30, 0, 24],
    [30, -2, 24],
    [0, 6, 27],
    [-20, -18, 25],
    [22, -20, 24],
    [0, -30, 26],
  ];
  for (const [px, py, pr] of midPuffs) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = '#5a8430';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Sunlit crown highlights
  const lightPuffs = [
    [-16, -24, 16],
    [14, -24, 15],
    [-2, -33, 17],
    [-24, -6, 13],
    [22, -8, 13],
    [2, -6, 15],
  ];
  for (const [px, py, pr] of lightPuffs) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = '#86b042';
    ctx.fill();
  }

  ctx.restore();
}

function drawFern(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const fronds = [-1.05, -0.55, 0, 0.55, 1.05];
  for (const angle of fronds) {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -10, 0, -22);
    ctx.quadraticCurveTo(5, -10, 0, 0);
    ctx.fillStyle = '#4e7a2b';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawGrassTuft(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#466824';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-3, -6, -6, -8);
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(0, -7, 1, -10);
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(3, -6, 6, -7);
  ctx.stroke();
  ctx.restore();
}

function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, color = '#f6d155'): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(x - 0.5, y - 0.5, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawClearingBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 1. Rich prehistoric meadow gradient
  const meadow = ctx.createLinearGradient(0, 0, 0, h);
  meadow.addColorStop(0, '#5a7e34');
  meadow.addColorStop(0.24, '#799f42');
  meadow.addColorStop(0.55, '#89ae4a');
  meadow.addColorStop(0.84, '#6e943a');
  meadow.addColorStop(1, '#4f6e29');
  ctx.fillStyle = meadow;
  ctx.fillRect(0, 0, w, h);

  // Subtle sunlit meadow patches
  const sunPatches = [
    [95, 290, 88, 56],
    [255, 340, 95, 58],
    [195, 625, 130, 72],
    [72, 575, 76, 50],
    [325, 555, 75, 48],
  ];
  for (const [px, py, rx, ry] of sunPatches) {
    const g = ctx.createRadialGradient(px, py, 4, px, py, rx);
    g.addColorStop(0, 'rgba(176, 206, 88, 0.36)');
    g.addColorStop(1, 'rgba(176, 206, 88, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Winding warm sandy-ochre dirt paths (matching ref_gameplay_wide)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer dirt blend
  ctx.strokeStyle = 'rgba(182, 154, 96, 0.55)';
  ctx.lineWidth = 48;
  ctx.beginPath();
  ctx.moveTo(45, 250);
  ctx.bezierCurveTo(130, 260, 175, 275, 248, 290);
  ctx.bezierCurveTo(318, 305, 348, 370, 332, 465);
  ctx.bezierCurveTo(318, 555, 275, 620, 195, 645);
  ctx.bezierCurveTo(120, 668, 65, 608, 68, 520);
  ctx.bezierCurveTo(72, 435, 118, 375, 175, 332);
  ctx.stroke();

  // Inner sunlit packed ochre dirt
  ctx.strokeStyle = 'rgba(213, 184, 124, 0.72)';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(60, 256);
  ctx.bezierCurveTo(138, 265, 184, 282, 248, 294);
  ctx.bezierCurveTo(310, 308, 342, 372, 326, 465);
  ctx.bezierCurveTo(314, 548, 272, 616, 198, 642);
  ctx.bezierCurveTo(126, 662, 74, 606, 74, 520);
  ctx.stroke();

  // Cave approach clearing patch
  const cavePath = ctx.createRadialGradient(236, 278, 12, 236, 278, 92);
  cavePath.addColorStop(0, 'rgba(214, 184, 126, 0.85)');
  cavePath.addColorStop(1, 'rgba(214, 184, 126, 0)');
  ctx.fillStyle = cavePath;
  ctx.beginPath();
  ctx.ellipse(236, 278, 92, 48, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Lower meadow clearing patch
  const lowPath = ctx.createRadialGradient(204, 652, 15, 204, 652, 108);
  lowPath.addColorStop(0, 'rgba(208, 178, 118, 0.72)');
  lowPath.addColorStop(1, 'rgba(208, 178, 118, 0)');
  ctx.fillStyle = lowPath;
  ctx.beginPath();
  ctx.ellipse(204, 652, 108, 54, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Distant upper-left misty forest canopy backdrop
  ctx.save();
  ctx.fillStyle = '#476832';
  ctx.beginPath();
  ctx.arc(105, 95, 68, 0, Math.PI * 2);
  ctx.arc(172, 84, 58, 0, Math.PI * 2);
  ctx.arc(38, 104, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Upper-right Dramatic Sandstone Cliff & Cave Wall Alcove
  ctx.save();
  // Outer cliff mass
  ctx.beginPath();
  ctx.moveTo(154, 215);
  ctx.lineTo(188, 134);
  ctx.lineTo(222, 110);
  ctx.lineTo(246, 36);
  ctx.lineTo(395, 18);
  ctx.lineTo(395, 294);
  ctx.lineTo(342, 276);
  ctx.lineTo(265, 244);
  ctx.lineTo(188, 232);
  ctx.closePath();
  const cliffGrad = ctx.createLinearGradient(170, 30, 385, 275);
  cliffGrad.addColorStop(0, '#b5a287');
  cliffGrad.addColorStop(0.45, '#96846c');
  cliffGrad.addColorStop(1, '#71614e');
  ctx.fillStyle = cliffGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Cliff rock facets & ledges
  ctx.beginPath();
  ctx.moveTo(232, 86);
  ctx.lineTo(298, 72);
  ctx.lineTo(358, 88);
  ctx.lineTo(392, 126);
  ctx.moveTo(186, 152);
  ctx.lineTo(228, 146);
  ctx.lineTo(244, 104);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Deep cave arch shadow
  ctx.beginPath();
  ctx.moveTo(226, 238);
  ctx.bezierCurveTo(212, 174, 232, 92, 304, 88);
  ctx.bezierCurveTo(362, 86, 384, 148, 376, 250);
  ctx.lineTo(324, 248);
  ctx.closePath();
  ctx.fillStyle = '#534436';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Smooth, warm sandstone paintable cave wall face (BLANK at start!)
  ctx.beginPath();
  ctx.moveTo(246, 234);
  ctx.bezierCurveTo(234, 174, 252, 114, 308, 112);
  ctx.bezierCurveTo(354, 112, 368, 162, 360, 238);
  ctx.quadraticCurveTo(306, 242, 246, 234);
  ctx.closePath();
  const wallGrad = ctx.createRadialGradient(304, 168, 14, 304, 176, 78);
  wallGrad.addColorStop(0, '#d8c3a0');
  wallGrad.addColorStop(0.7, '#c2aa84');
  wallGrad.addColorStop(1, '#9f8767');
  ctx.fillStyle = wallGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(43, 30, 20, 0.55)';
  ctx.stroke();

  // Subtle mineral stone texture & faint crack lines on the blank cave wall
  ctx.strokeStyle = 'rgba(72, 54, 38, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(260, 142);
  ctx.lineTo(274, 149);
  ctx.lineTo(270, 158);
  ctx.moveTo(334, 198);
  ctx.lineTo(346, 206);
  ctx.stroke();

  // Grassy shelf & mossy rock on left shoulder of cliff
  drawRock(ctx, 194, 192, 28, 22, '#a29884', '#c5baa5', true);
  drawRock(ctx, 362, 266, 26, 20, '#8d8373', '#afa593', true);
  drawRock(ctx, 320, 254, 16, 11, '#988f7e', '#b8af9e', false);

  // Overhanging cliff-top tree & lush foliage clusters (matching ref_gameplay_wide)
  drawTreeCanopy(ctx, 344, 48, 0.94, true);
  // Grassy cliff-top turf clusters
  const cliffFoliage: Array<[number, number, number, string]> = [
    [258, 46, 20, '#5a8430'],
    [282, 52, 22, '#699438'],
    [304, 62, 18, '#5a8430'],
    [266, 42, 13, '#84ae42'],
    [286, 48, 12, '#84ae42'],
  ];
  for (const [fx, fy, fr, fc] of cliffFoliage) {
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fillStyle = fc;
    ctx.fill();
    if (fc !== '#84ae42') {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }

  // Hanging cliff vines
  ctx.strokeStyle = '#4c7726';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(356, 86);
  ctx.quadraticCurveTo(364, 118, 352, 144);
  ctx.moveTo(372, 92);
  ctx.quadraticCurveTo(380, 126, 370, 158);
  ctx.stroke();
  ctx.restore();

  // 5. Upper-left Tree & Hollow Mossy Fallen Log + Stone Pile
  drawTreeCanopy(ctx, 42, 182, 0.96, true);
  drawRock(ctx, 34, 294, 24, 16, '#96938a', '#bbb8ae', true);

  // Fallen hollow mossy log (x: 58..168, y: 315..384)
  ctx.save();
  ctx.translate(112, 348);
  ctx.rotate(-0.42);
  // Shadow
  ctx.fillStyle = 'rgba(26, 20, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 16, 62, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // Broken twig branches
  ctx.strokeStyle = '#5b3b1e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(30, -14);
  ctx.lineTo(48, -28);
  ctx.moveTo(16, -15);
  ctx.lineTo(24, -30);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Main cylindrical log body
  ctx.beginPath();
  ctx.moveTo(-54, -15);
  ctx.lineTo(48, -16);
  ctx.quadraticCurveTo(60, 0, 48, 16);
  ctx.lineTo(-54, 16);
  ctx.closePath();
  const logGrad = ctx.createLinearGradient(0, -18, 0, 18);
  logGrad.addColorStop(0, '#8d6037');
  logGrad.addColorStop(0.45, '#734a27');
  logGrad.addColorStop(1, '#4c2f18');
  ctx.fillStyle = logGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bark ridge lines
  ctx.strokeStyle = 'rgba(43, 30, 20, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-34, -6);
  ctx.lineTo(36, -6);
  ctx.moveTo(-26, 4);
  ctx.lineTo(42, 4);
  ctx.stroke();

  // Moss blanket draped on top of log
  ctx.fillStyle = '#739b38';
  ctx.beginPath();
  ctx.ellipse(-2, -12, 30, 7, 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Dark hollow opening on left end
  ctx.beginPath();
  ctx.ellipse(-54, 0.5, 9, 15.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#332012';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();

  // Small stone pile beside fallen log
  const cairnStones: Array<[number, number, number, number]> = [
    [176, 344, 9, 6],
    [192, 346, 10, 6],
    [204, 340, 8, 5],
    [183, 336, 9, 6],
    [196, 335, 8, 5],
    [189, 327, 8, 5],
  ];
  for (const [sx, sy, srx, sry] of cairnStones) {
    drawRock(ctx, sx, sy, srx, sry, '#9e9b93', '#c2bfb6', false);
  }

  // 6. Central Prehistoric Pond (cx: 195, cy: 468)
  ctx.save();
  // Damp shoreline bank shadow
  ctx.beginPath();
  ctx.moveTo(74, 466);
  ctx.bezierCurveTo(68, 412, 134, 386, 202, 392);
  ctx.bezierCurveTo(282, 398, 330, 424, 324, 476);
  ctx.bezierCurveTo(318, 526, 256, 554, 186, 548);
  ctx.bezierCurveTo(110, 542, 78, 510, 74, 466);
  ctx.closePath();
  ctx.fillStyle = '#5c7c4e';
  ctx.fill();

  // Clear blue-teal water interior
  ctx.beginPath();
  ctx.moveTo(82, 466);
  ctx.bezierCurveTo(78, 418, 138, 394, 202, 400);
  ctx.bezierCurveTo(276, 406, 318, 430, 314, 476);
  ctx.bezierCurveTo(308, 520, 250, 544, 188, 538);
  ctx.bezierCurveTo(118, 534, 86, 504, 82, 466);
  ctx.closePath();
  const waterGrad = ctx.createRadialGradient(192, 456, 16, 195, 468, 132);
  waterGrad.addColorStop(0, '#96dce0');
  waterGrad.addColorStop(0.45, '#66b5c4');
  waterGrad.addColorStop(0.85, '#468da3');
  waterGrad.addColorStop(1, '#366f84');
  ctx.fillStyle = waterGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#38574b';
  ctx.stroke();

  // Soft water specular highlights
  ctx.fillStyle = 'rgba(232, 252, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(174, 444, 46, 15, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(234, 488, 32, 9, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Lily pads
  const drawLilyPad = (lx: number, ly: number, r: number, rot: number): void => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, 0.25, Math.PI * 2 - 0.25);
    ctx.closePath();
    ctx.fillStyle = '#6ea33d';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  };
  drawLilyPad(134, 436, 10, 0.6);
  drawLilyPad(152, 428, 7, 2.2);
  drawLilyPad(276, 486, 11, -0.8);
  drawLilyPad(292, 476, 8, 1.4);

  // Blooming pink lotus flower on right lily pad
  ctx.save();
  ctx.translate(284, 478);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#f7a1b5' : '#f27d9b';
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 4, Math.sin(a) * 2.5 - 1, 4.5, 2.3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(0, -1, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Shoreline boulders around pond (matching ref_gameplay_wide)
  drawRock(ctx, 134, 404, 24, 15, '#99958b', '#bcb8ae', true);
  drawRock(ctx, 106, 424, 18, 12, '#8d8980', '#b2aea4', false);
  drawRock(ctx, 294, 418, 22, 16, '#969288', '#bab6ac', true);
  drawRock(ctx, 314, 438, 18, 12, '#88847b', '#aba79d', false);

  // Shivering caveman's wet rock on lower-left pond edge
  drawRock(ctx, 134, 512, 27, 16, '#a09e97', '#c8c6be', false);
  drawRock(ctx, 156, 526, 15, 10, '#8b8880', '#b1aea5', false);
  // Wet sheen on top of rock
  ctx.fillStyle = 'rgba(174, 224, 236, 0.55)';
  ctx.beginPath();
  ctx.ellipse(134, 508, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cattails / reeds beside the pond
  const drawCattails = (cx: number, cy: number): void => {
    ctx.save();
    ctx.translate(cx, cy);
    const stalks = [
      [-8, -28],
      [-2, -34],
      [5, -26],
      [10, -20],
    ];
    for (const [sx, sy] of stalks) {
      ctx.strokeStyle = '#3f6a25';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sx * 0.4, sy * 0.5, sx, sy);
      ctx.stroke();
    }
    // Brown cattail heads
    ctx.fillStyle = '#6c3e20';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    for (const [bx, by] of [
      [-6, -24],
      [4, -22],
    ]) {
      ctx.beginPath();
      ctx.ellipse(bx, by, 2.6, 6.2, bx < 0 ? -0.15 : 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };
  drawCattails(94, 488);
  drawCattails(172, 524);

  // 7. Framing bottom-left & bottom-right trees, boulders, ferns, wildflowers
  drawRock(ctx, 344, 344, 24, 15, '#959187', '#b8b4aa', true);
  drawRock(ctx, 72, 686, 36, 22, '#918e85', '#b5b2a8', true);
  drawRock(ctx, 112, 708, 20, 13, '#848179', '#a8a59b', false);
  drawRock(ctx, 304, 696, 24, 14, '#928e85', '#b7b3a9', true);

  drawTreeCanopy(ctx, 8, 636, 0.86, true);
  drawTreeCanopy(ctx, 382, 646, 0.88, true);

  drawFern(ctx, 166, 232, 0.9);
  drawFern(ctx, 368, 308, 0.85);
  drawFern(ctx, 152, 722, 1.1);
  drawFern(ctx, 298, 720, 1.15);

  // Scattered meadow grass tufts and wildflowers
  const tufts: Array<[number, number]> = [
    [82, 236],
    [146, 244],
    [54, 364],
    [340, 392],
    [42, 472],
    [354, 524],
    [92, 616],
    [224, 594],
    [262, 698],
    [136, 668],
  ];
  for (const [tx, ty] of tufts) {
    drawGrassTuft(ctx, tx, ty, 0.95);
  }

  const flowers: Array<[number, number, string]> = [
    [62, 344, '#f8d65a'],
    [222, 356, '#fff3c4'],
    [318, 364, '#f8d65a'],
    [52, 502, '#f5946e'],
    [342, 492, '#f8d65a'],
    [118, 622, '#fff3c4'],
    [274, 654, '#f5946e'],
    [186, 694, '#f8d65a'],
  ];
  for (const [fx, fy, fc] of flowers) {
    drawFlower(ctx, fx, fy, fc);
  }
}

function drawPainterAvatar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.translate(w / 2, h / 2 + 2);

  // Shoulders / spotted leopard tunic
  ctx.beginPath();
  ctx.moveTo(-20, 26);
  ctx.quadraticCurveTo(-20, 12, -8, 10);
  ctx.lineTo(10, 10);
  ctx.quadraticCurveTo(20, 12, 20, 26);
  ctx.closePath();
  ctx.fillStyle = '#e5a349';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Tunic spots
  ctx.fillStyle = '#6c3e1e';
  ctx.beginPath();
  ctx.ellipse(-8, 18, 3, 2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(2, 21, 3.2, 2.2, -0.1, 0, Math.PI * 2);
  ctx.ellipse(9, 16, 2.5, 1.8, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Wild hair behind head
  ctx.fillStyle = '#6b4226';
  ctx.beginPath();
  ctx.arc(0, -4, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Face
  ctx.fillStyle = '#f0ba8c';
  ctx.beginPath();
  ctx.ellipse(0, -2, 13, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big friendly beard
  ctx.fillStyle = '#6b4226';
  ctx.beginPath();
  ctx.moveTo(-13, -1);
  ctx.quadraticCurveTo(-15, 14, 0, 16);
  ctx.quadraticCurveTo(15, 14, 13, -1);
  ctx.quadraticCurveTo(6, 5, 0, 5);
  ctx.quadraticCurveTo(-6, 5, -13, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Happy smile inside beard
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(0, 6.5, 4.5, 0.1, Math.PI - 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Nose & eyes
  ctx.fillStyle = '#e29f70';
  ctx.beginPath();
  ctx.ellipse(0, 1, 3.8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-4.5, -4, 3, 3.4, 0, 0, Math.PI * 2);
  ctx.ellipse(4.5, -4, 3, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-4.2, -4, 1.5, 0, Math.PI * 2);
  ctx.arc(4.8, -4, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Thick eyebrows
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#4c2c18';
  ctx.beginPath();
  ctx.moveTo(-8, -8.5);
  ctx.lineTo(-2, -7.5);
  ctx.moveTo(2, -7.5);
  ctx.lineTo(8, -8.5);
  ctx.stroke();

  // Purple Artist Beret!
  ctx.fillStyle = '#8b5ea3';
  ctx.beginPath();
  ctx.ellipse(-2, -14, 16, 8.5, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
  // Beret highlight & nub
  ctx.fillStyle = '#ab7ec2';
  ctx.beginPath();
  ctx.ellipse(-5, -16, 8, 3.5, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, -22);
  ctx.lineTo(-2, -25);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Wooden paint palette & paintbrush on right side
  ctx.save();
  ctx.translate(16, 15);
  ctx.rotate(-0.2);
  ctx.fillStyle = '#deb47b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Paint dabs on palette
  const dabs: Array<[number, number, string]> = [
    [-4, -2, '#e35344'],
    [0, -3.5, '#f4cf4a'],
    [4.5, -2, '#4b9cd3'],
    [3.5, 2.5, '#64ad49'],
  ];
  for (const [dx, dy, col] of dabs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(dx, dy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Paintbrush held upright
  ctx.save();
  ctx.translate(21, 1);
  ctx.rotate(0.24);
  ctx.fillStyle = '#8a552b';
  ctx.fillRect(-1.4, -4, 2.8, 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-1.4, -4, 2.8, 16);
  ctx.fillStyle = '#33251d';
  ctx.beginPath();
  ctx.moveTo(-2, -4);
  ctx.quadraticCurveTo(0, -11, 2, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawBadgeBg(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Drop shadow
  ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
  ctx.beginPath();
  ctx.roundRect(5, 6, w - 8, h - 8, 12);
  ctx.fill();

  // Main warm parchment card
  const grad = ctx.createLinearGradient(0, 4, 0, h - 4);
  grad.addColorStop(0, '#f4e7c9');
  grad.addColorStop(1, '#e1cea4');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 10, h - 10, 11);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Inner parchment edge highlight
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(7, 7, w - 16, h - 16, 8);
  ctx.stroke();

  // 4 sculpted gray stone corner brackets (matching ref_gameplay_wide)
  const corners: Array<[number, number, number, number]> = [
    [2, 2, 1, 1],
    [w - 4, 2, -1, 1],
    [2, h - 4, 1, -1],
    [w - 4, h - 4, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, 0);
    ctx.lineTo(14, 8);
    ctx.lineTo(8, 8);
    ctx.lineTo(8, 14);
    ctx.lineTo(0, 18);
    ctx.closePath();
    ctx.fillStyle = '#aba69a';
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSundial(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2 - 2;
  const outerR = 45;
  const innerR = 29;

  // Drop shadow
  ctx.fillStyle = 'rgba(20, 14, 10, 0.32)';
  ctx.beginPath();
  ctx.arc(cx, cy + 4, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Outer sculpted stone ring
  const stoneGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  stoneGrad.addColorStop(0, '#cfc9ba');
  stoneGrad.addColorStop(0.55, '#ada799');
  stoneGrad.addColorStop(1, '#857f73');
  ctx.fillStyle = stoneGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // 8 carved stone block divisions + runes
  ctx.strokeStyle = 'rgba(43, 30, 20, 0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
    ctx.stroke();

    // Little carved rune tick in upper/side segments
    const midA = a + Math.PI / 8;
    if (Math.sin(midA) < 0.65) {
      const rx = cx + Math.cos(midA) * ((innerR + outerR) * 0.5);
      const ry = cy + Math.sin(midA) * ((innerR + outerR) * 0.5);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(midA + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-3, -2);
      ctx.lineTo(3, 2);
      ctx.moveTo(0, -3);
      ctx.lineTo(0, 3);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(54, 42, 32, 0.65)';
      ctx.stroke();
      ctx.restore();
    }
  }

  // Golden sun medallion interior
  const goldGrad = ctx.createRadialGradient(cx, cy - 4, 4, cx, cy, innerR);
  goldGrad.addColorStop(0, '#fff0a3');
  goldGrad.addColorStop(0.65, '#f2c15a');
  goldGrad.addColorStop(1, '#c98e35');
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // 8 Triangular sun rays
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const tipR = i % 2 === 0 ? 25.5 : 22.5;
    const baseR = 14;
    const spread = 0.22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * tipR, cy + Math.sin(a) * tipR);
    ctx.lineTo(cx + Math.cos(a - spread) * baseR, cy + Math.sin(a - spread) * baseR);
    ctx.lineTo(cx + Math.cos(a + spread) * baseR, cy + Math.sin(a + spread) * baseR);
    ctx.closePath();
    ctx.fillStyle = '#f8b944';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Center bright sun disc
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bottom curved stone plaque for "10.000 BC"
  ctx.beginPath();
  ctx.roundRect(cx - 34, cy + 24, 68, 20, 9);
  ctx.fillStyle = '#c2bcb0';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function drawBottomBar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Drop shadow
  ctx.fillStyle = 'rgba(15, 10, 6, 0.42)';
  ctx.fillRect(0, 6, w, h);

  // Wooden log outer frame
  const woodGrad = ctx.createLinearGradient(0, 4, 0, h);
  woodGrad.addColorStop(0, '#a87645');
  woodGrad.addColorStop(0.5, '#865830');
  woodGrad.addColorStop(1, '#5e3b1e');
  ctx.fillStyle = woodGrad;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 6, 10);
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Warm parchment panel inside wooden frame
  const parchGrad = ctx.createLinearGradient(0, 14, 0, h - 8);
  parchGrad.addColorStop(0, '#f5e8cb');
  parchGrad.addColorStop(1, '#e4d0a6');
  ctx.fillStyle = parchGrad;
  ctx.beginPath();
  ctx.roundRect(14, 15, w - 28, h - 22, 6);
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Corner metal studs
  for (const [rx, ry] of [
    [22, 23],
    [w - 22, 23],
  ]) {
    ctx.fillStyle = '#756a5d';
    ctx.beginPath();
    ctx.arc(rx, ry, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function drawOctagonToken(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  topCol: string,
  bottomCol: string,
  glow: boolean,
  drawIcon: (c: CanvasRenderingContext2D) => void
): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = 30;

  if (glow) {
    const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 36);
    g.addColorStop(0, 'rgba(255, 212, 92, 0.72)');
    g.addColorStop(1, 'rgba(255, 212, 92, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft shadow
  ctx.fillStyle = 'rgba(26, 18, 12, 0.28)';
  ctx.beginPath();
  ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
  ctx.fill();

  const buildOctagon = (radius: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  buildOctagon(r);
  const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, topCol);
  grad.addColorStop(1, bottomCol);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Inner beveled face
  buildOctagon(r - 5);
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  drawIcon(ctx);
  ctx.restore();
}

export function generateAllPhase1Textures(scene: Phaser.Scene): void {
  createHiDpiTexture(scene, 'bg_ep01_clearing', 390, 844, drawClearingBackground);
  createHiDpiTexture(scene, 'hud_painter_avatar', 58, 58, drawPainterAvatar);
  createHiDpiTexture(scene, 'hud_badge_bg', 148, 84, drawBadgeBg);
  createHiDpiTexture(scene, 'hud_sundial', 104, 108, drawSundial);
  createHiDpiTexture(scene, 'hud_bottom_bar', 384, 108, drawBottomBar);

  // Gear icon helper
  const drawGear = (ctx: CanvasRenderingContext2D): void => {
    ctx.fillStyle = '#ddd7c9';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i += 1) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? 15.5 : 11.5;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#979184';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };

  createHiDpiTexture(scene, 'btn_settings', 74, 74, (ctx, w, h) => {
    drawOctagonToken(ctx, w, h, '#c9c4b8', '#969084', false, drawGear);
  });

  createHiDpiTexture(scene, 'btn_settings_active', 74, 74, (ctx, w, h) => {
    drawOctagonToken(ctx, w, h, '#f5d27b', '#c9943c', true, drawGear);
  });

  createHiDpiTexture(scene, 'btn_restart', 74, 74, (ctx, w, h) => {
    drawOctagonToken(ctx, w, h, '#cac5b9', '#979185', false, (c) => {
      c.strokeStyle = INK;
      c.lineWidth = 3.2;
      c.beginPath();
      c.arc(0, 0, 12.5, -Math.PI * 0.65, Math.PI * 0.92);
      c.stroke();

      // Arrowhead
      c.fillStyle = INK;
      c.beginPath();
      c.moveTo(-4, -17);
      c.lineTo(5, -12);
      c.lineTo(-4, -7);
      c.closePath();
      c.fill();
    });
  });

  createHiDpiTexture(scene, 'btn_hint', 74, 74, (ctx, w, h) => {
    drawOctagonToken(ctx, w, h, '#f5d78c', '#c89545', false, (c) => {
      // Soft bulb glow
      const glow = c.createRadialGradient(0, -3, 2, 0, -3, 16);
      glow.addColorStop(0, 'rgba(255, 245, 160, 0.95)');
      glow.addColorStop(1, 'rgba(255, 230, 110, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, -3, 16, 0, Math.PI * 2);
      c.fill();

      // Bulb glass
      c.fillStyle = '#ffef99';
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(0, -4, 9.5, Math.PI * 0.78, Math.PI * 0.22, false);
      c.lineTo(4.5, 9);
      c.lineTo(-4.5, 9);
      c.closePath();
      c.fill();
      c.stroke();

      // Filament
      c.strokeStyle = '#9a6520';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-3, 5);
      c.lineTo(-2, -3);
      c.quadraticCurveTo(0, -6, 2, -3);
      c.lineTo(3, 5);
      c.stroke();

      // Socket base
      c.fillStyle = '#9a8e7c';
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath();
      c.roundRect(-4.5, 9, 9, 5.5, 2);
      c.fill();
      c.stroke();

      // Tiny rays
      c.strokeStyle = '#785016';
      c.lineWidth = 1.4;
      for (const a of [-2.4, -1.57, -0.74, -0.1, 3.24]) {
        c.beginPath();
        c.moveTo(Math.cos(a) * 13, -4 + Math.sin(a) * 13);
        c.lineTo(Math.cos(a) * 16.5, -4 + Math.sin(a) * 16.5);
        c.stroke();
      }
    });
  });

  createHiDpiTexture(scene, 'btn_gallery', 74, 74, (ctx, w, h) => {
    drawOctagonToken(ctx, w, h, '#c99f6e', '#946b42', false, (c) => {
      // Picture frame
      c.fillStyle = '#f3e5c6';
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-14, -11, 28, 22, 3);
      c.fill();
      c.stroke();

      // Mountain silhouette
      c.fillStyle = '#a07d52';
      c.beginPath();
      c.moveTo(-11, 8);
      c.lineTo(-4, -3);
      c.lineTo(2, 4);
      c.lineTo(7, -1);
      c.lineTo(11, 8);
      c.closePath();
      c.fill();
      c.lineWidth = 1.4;
      c.stroke();

      // Little sun dot
      c.fillStyle = '#e5a43b';
      c.beginPath();
      c.arc(6.5, -5.5, 2.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    });
  });

  // Cartoon pond fish sprite
  createHiDpiTexture(scene, 'pond_fish', 28, 16, (ctx) => {
    ctx.save();
    ctx.translate(14, 8);
    ctx.fillStyle = '#6da6b8';
    ctx.strokeStyle = '#244755';
    ctx.lineWidth = 1.4;
    // Tail
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-13, -5);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Body
    ctx.beginPath();
    ctx.ellipse(1, 0, 8.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye
    ctx.fillStyle = '#1b2f38';
    ctx.beginPath();
    ctx.arc(5.5, -1, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}
