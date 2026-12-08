/**
 * Grid-based Navigation Mesh (NavGrid) + 8-directional A* Pathfinding
 * with obstacle blocking for pond water, shoreline boulders, cave cliff,
 * fallen log, stone pile, and trees — ensuring NPCs ONLY walk on grass & dirt paths.
 */
export interface GridPoint {
  x: number;
  y: number;
}

const CELL = 10;
const WORLD_W = 390;
const WORLD_H = 844;
const COLS = Math.ceil(WORLD_W / CELL); // 39
const ROWS = Math.ceil(WORLD_H / CELL); // 85

// 6 off-screen forest path portals (left, right, bottom) for natural entry & exit
export const EDGE_PORTALS: Array<{ offscreen: GridPoint; entry: GridPoint }> = [
  { offscreen: { x: -24, y: 296 }, entry: { x: 26, y: 296 } },
  { offscreen: { x: -24, y: 448 }, entry: { x: 26, y: 448 } },
  { offscreen: { x: -24, y: 576 }, entry: { x: 26, y: 576 } },
  { offscreen: { x: 414, y: 412 }, entry: { x: 364, y: 412 } },
  { offscreen: { x: 414, y: 554 }, entry: { x: 364, y: 554 } },
  { offscreen: { x: 196, y: 766 }, entry: { x: 196, y: 716 } },
];

export class NavGrid {
  private blocked: Uint8Array;

  constructor() {
    this.blocked = new Uint8Array(COLS * ROWS);
    this.bakeObstacles();
  }

  private idx(c: number, r: number): number {
    return r * COLS + c;
  }

  private markCircle(cx: number, cy: number, radius: number): void {
    const r2 = radius * radius;
    const c0 = Math.max(0, Math.floor((cx - radius) / CELL));
    const c1 = Math.min(COLS - 1, Math.ceil((cx + radius) / CELL));
    const r0 = Math.max(0, Math.floor((cy - radius) / CELL));
    const r1 = Math.min(ROWS - 1, Math.ceil((cy + radius) / CELL));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const px = c * CELL + CELL * 0.5;
        const py = r * CELL + CELL * 0.5;
        if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= r2) {
          this.blocked[this.idx(c, r)] = 1;
        }
      }
    }
  }

  private markEllipse(cx: number, cy: number, rx: number, ry: number): void {
    const c0 = Math.max(0, Math.floor((cx - rx) / CELL));
    const c1 = Math.min(COLS - 1, Math.ceil((cx + rx) / CELL));
    const r0 = Math.max(0, Math.floor((cy - ry) / CELL));
    const r1 = Math.min(ROWS - 1, Math.ceil((cy + ry) / CELL));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const px = c * CELL + CELL * 0.5;
        const py = r * CELL + CELL * 0.5;
        const nx = (px - cx) / rx;
        const ny = (py - cy) / ry;
        if (nx * nx + ny * ny <= 1) {
          this.blocked[this.idx(c, r)] = 1;
        }
      }
    }
  }

  private markRect(x0: number, y0: number, x1: number, y1: number): void {
    const c0 = Math.max(0, Math.floor(x0 / CELL));
    const c1 = Math.min(COLS - 1, Math.ceil(x1 / CELL));
    const r0 = Math.max(0, Math.floor(y0 / CELL));
    const r1 = Math.min(ROWS - 1, Math.ceil(y1 / CELL));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        this.blocked[this.idx(c, r)] = 1;
      }
    }
  }

  private bakeObstacles(): void {
    // 1. Top forest/sky boundary & bottom HUD margin
    this.markRect(0, 0, WORLD_W, 242);
    this.markRect(0, 742, WORLD_W, WORLD_H);

    // 2. Upper-right sandstone cave cliff & surrounding cliff boulders
    this.markRect(216, 200, WORLD_W, 286);
    this.markCircle(198, 256, 28);
    this.markCircle(358, 294, 30);

    // 3. Upper-left tree trunk & rocks
    this.markCircle(40, 254, 28);
    this.markCircle(24, 326, 26);

    // 4. Hollow fallen log (angled) & stone pile beside it
    this.markCircle(80, 384, 24);
    this.markCircle(104, 372, 24);
    this.markCircle(128, 360, 24);
    this.markCircle(150, 352, 20);
    this.markCircle(188, 366, 24);

    // 5. Central pond water basin + shoreline boulders (strictly unwalkable!)
    this.markEllipse(195, 468, 108, 62);
    this.markCircle(126, 418, 26);
    this.markCircle(98, 438, 20);
    this.markCircle(296, 434, 28);
    this.markCircle(318, 454, 20);
    this.markCircle(128, 514, 28);
    this.markCircle(156, 528, 18);

    // 6. Right-side boulder & bottom corner trees/rocks
    this.markCircle(364, 376, 26);
    this.markCircle(20, 626, 28);
    this.markCircle(372, 632, 28);
    this.markCircle(66, 704, 38);
    this.markCircle(114, 720, 24);
    this.markCircle(318, 722, 36);
  }

  isWalkableCell(c: number, r: number): boolean {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
    return this.blocked[this.idx(c, r)] === 0;
  }

  isWalkableWorld(x: number, y: number): boolean {
    const c = Math.floor(x / CELL);
    const r = Math.floor(y / CELL);
    return this.isWalkableCell(c, r);
  }

  findNearestWalkable(x: number, y: number): GridPoint {
    const sc = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)));
    const sr = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)));
    if (this.isWalkableCell(sc, sr)) {
      return { x: sc * CELL + CELL * 0.5, y: sr * CELL + CELL * 0.5 };
    }
    for (let rad = 1; rad <= 14; rad += 1) {
      for (let dr = -rad; dr <= rad; dr += 1) {
        for (let dc = -rad; dc <= rad; dc += 1) {
          if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
          const nc = sc + dc;
          const nr = sr + dr;
          if (this.isWalkableCell(nc, nr)) {
            return { x: nc * CELL + CELL * 0.5, y: nr * CELL + CELL * 0.5 };
          }
        }
      }
    }
    return { x: 195, y: 615 };
  }

  getRandomWalkablePoint(): GridPoint {
    for (let i = 0; i < 40; i += 1) {
      const c = 2 + Math.floor(Math.random() * (COLS - 4));
      const r = 25 + Math.floor(Math.random() * 48);
      if (this.isWalkableCell(c, r)) {
        return { x: c * CELL + CELL * 0.5, y: r * CELL + CELL * 0.5 };
      }
    }
    return { x: 195, y: 615 };
  }

  /**
   * Checks unobstructed grid line-of-sight between two world points (for path smoothing).
   */
  private hasLineOfSight(a: GridPoint, b: GridPoint): boolean {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(2, Math.ceil(dist / (CELL * 0.5)));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      if (!this.isWalkableWorld(x, y)) return false;
    }
    return true;
  }

  /**
   * 8-directional A* pathfinding with corner-cutting prevention and smooth waypoint pruning.
   */
  findPath(startX: number, startY: number, goalX: number, goalY: number): GridPoint[] {
    const start = this.findNearestWalkable(startX, startY);
    const goal = this.findNearestWalkable(goalX, goalY);

    const sc = Math.floor(start.x / CELL);
    const sr = Math.floor(start.y / CELL);
    const gc = Math.floor(goal.x / CELL);
    const gr = Math.floor(goal.y / CELL);

    if (sc === gc && sr === gr) {
      return [goal];
    }

    const total = COLS * ROWS;
    const gScore = new Float32Array(total).fill(1e9);
    const fScore = new Float32Array(total).fill(1e9);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const inOpen = new Uint8Array(total);

    const startIdx = this.idx(sc, sr);
    const goalIdx = this.idx(gc, gr);

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(gc - sc, gr - sr);
    const open: number[] = [startIdx];
    inOpen[startIdx] = 1;

    const dirs: Array<[number, number, number]> = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.414],
      [1, -1, 1.414],
      [-1, 1, 1.414],
      [-1, -1, 1.414],
    ];

    let found = false;
    let iterations = 0;

    while (open.length > 0 && iterations < 1800) {
      iterations += 1;
      // Pop lowest fScore node
      let bestPos = 0;
      let bestF = fScore[open[0]];
      for (let i = 1; i < open.length; i += 1) {
        const f = fScore[open[i]];
        if (f < bestF) {
          bestF = f;
          bestPos = i;
        }
      }

      const current = open[bestPos];
      open[bestPos] = open[open.length - 1];
      open.pop();
      inOpen[current] = 0;

      if (current === goalIdx) {
        found = true;
        break;
      }

      closed[current] = 1;
      const cc = current % COLS;
      const cr = Math.floor(current / COLS);

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (!this.isWalkableCell(nc, nr)) continue;

        // Prevent diagonal corner cutting through obstacles
        if (dc !== 0 && dr !== 0) {
          if (!this.isWalkableCell(cc + dc, cr) || !this.isWalkableCell(cc, cr + dr)) {
            continue;
          }
        }

        const nIdx = this.idx(nc, nr);
        if (closed[nIdx]) continue;

        const tentativeG = gScore[current] + cost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + Math.hypot(gc - nc, gr - nr);
          if (!inOpen[nIdx]) {
            open.push(nIdx);
            inOpen[nIdx] = 1;
          }
        }
      }
    }

    if (!found) {
      return [goal];
    }

    // Reconstruct raw path
    const raw: GridPoint[] = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const c = cur % COLS;
      const r = Math.floor(cur / COLS);
      raw.push({ x: c * CELL + CELL * 0.5, y: r * CELL + CELL * 0.5 });
      cur = cameFrom[cur];
    }
    raw.reverse();

    if (raw.length <= 2) return raw;

    // Smooth path via line-of-sight string-pulling
    const smoothed: GridPoint[] = [];
    let anchor: GridPoint = start;
    let i = 0;
    while (i < raw.length) {
      let farthest = i;
      for (let j = raw.length - 1; j > i; j -= 1) {
        if (this.hasLineOfSight(anchor, raw[j])) {
          farthest = j;
          break;
        }
      }
      smoothed.push(raw[farthest]);
      anchor = raw[farthest];
      i = farthest + 1;
    }

    return smoothed;
  }
}
