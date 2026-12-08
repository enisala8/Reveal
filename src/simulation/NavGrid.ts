/**
 * Grid-based Navigation Mesh (NavGrid) + 8-directional A* Pathfinding
 * with strict obstacle blocking (pond water, shoreline boulders, cave cliff,
 * fallen log, stone pile, and tree trunks) + 6-Zone Homogeneous Distribution.
 */
export interface GridPoint {
  x: number;
  y: number;
}

export type MapZoneId =
  | 'upper_left_log'
  | 'upper_right_cave'
  | 'center_pond'
  | 'lower_left_trees'
  | 'lower_right_meadow'
  | 'bottom_path';

export interface ZoneDef {
  id: MapZoneId;
  label: string;
  normalCapacity: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

/**
 * 6 Balanced Walkable Zones (GDD v2.0 Section 3):
 * Prevents NPC clumping by enforcing soft capacity caps per zone
 * (Center Pond strictly capped at max 2 NPCs in normal state).
 */
export const MAP_ZONES: Record<MapZoneId, ZoneDef> = {
  upper_left_log: {
    id: 'upper_left_log',
    label: 'Upper-Left Log',
    normalCapacity: 2,
    bounds: { x0: 44, y0: 252, x1: 185, y1: 344 },
  },
  upper_right_cave: {
    id: 'upper_right_cave',
    label: 'Upper-Right Cave Front',
    normalCapacity: 2,
    bounds: { x0: 192, y0: 282, x1: 342, y1: 365 },
  },
  center_pond: {
    id: 'center_pond',
    label: 'Center Pond',
    normalCapacity: 2,
    bounds: { x0: 56, y0: 392, x1: 344, y1: 548 },
  },
  lower_left_trees: {
    id: 'lower_left_trees',
    label: 'Lower-Left Fruit Trees',
    normalCapacity: 2,
    bounds: { x0: 36, y0: 546, x1: 158, y1: 668 },
  },
  lower_right_meadow: {
    id: 'lower_right_meadow',
    label: 'Lower-Right Meadow',
    normalCapacity: 2,
    bounds: { x0: 236, y0: 546, x1: 356, y1: 668 },
  },
  bottom_path: {
    id: 'bottom_path',
    label: 'Bottom Path',
    normalCapacity: 2,
    bounds: { x0: 138, y0: 586, x1: 256, y1: 726 },
  },
};

const CELL = 10;
const WORLD_W = 390;
const WORLD_H = 844;
const COLS = Math.ceil(WORLD_W / CELL); // 39
const ROWS = Math.ceil(WORLD_H / CELL); // 85

// 6 off-screen forest path portals (left, right, bottom) for smooth walking entry & exit
export const EDGE_PORTALS: Array<{ offscreen: GridPoint; entry: GridPoint }> = [
  { offscreen: { x: -26, y: 296 }, entry: { x: 34, y: 296 } },
  { offscreen: { x: -26, y: 452 }, entry: { x: 34, y: 452 } },
  { offscreen: { x: -26, y: 568 }, entry: { x: 34, y: 568 } },
  { offscreen: { x: 416, y: 418 }, entry: { x: 356, y: 418 } },
  { offscreen: { x: 416, y: 556 }, entry: { x: 356, y: 556 } },
  { offscreen: { x: 196, y: 774 }, entry: { x: 196, y: 716 } },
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
    // 1. Top forest canopy/sky boundary & bottom HUD margin
    this.markRect(0, 0, WORLD_W, 244);
    this.markRect(0, 744, WORLD_W, WORLD_H);

    // 2. Upper-right sandstone cave cliff & flanking cliff boulders
    this.markRect(212, 196, WORLD_W, 286);
    this.markCircle(198, 256, 30);
    this.markCircle(358, 294, 32);

    // 3. Upper-left tree trunk & roadside boulder
    this.markCircle(36, 256, 30);
    this.markCircle(24, 328, 28);

    // 4. Hollow fallen log (angled) & stone pile beside it (strictly unwalkable)
    this.markCircle(78, 384, 26);
    this.markCircle(104, 372, 26);
    this.markCircle(128, 360, 26);
    this.markCircle(152, 352, 22);
    this.markCircle(188, 366, 26);

    // 5. Central pond water basin + shoreline boulders (strictly unwalkable!)
    this.markEllipse(195, 468, 122, 72);
    this.markCircle(126, 418, 30);
    this.markCircle(96, 438, 24);
    this.markCircle(304, 434, 34);
    this.markCircle(324, 466, 26);
    this.markCircle(128, 514, 32);
    this.markCircle(156, 528, 22);

    // 6. Right-side boulder & bottom corner tree trunks / rocks
    this.markCircle(364, 376, 30);
    this.markCircle(24, 624, 36);
    this.markCircle(366, 622, 38);
    this.markCircle(66, 704, 42);
    this.markCircle(114, 720, 26);
    this.markCircle(318, 722, 40);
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
    for (let rad = 1; rad <= 16; rad += 1) {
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

  getRandomWalkablePointInZone(zoneId: MapZoneId): GridPoint {
    const { x0, y0, x1, y1 } = MAP_ZONES[zoneId].bounds;
    for (let i = 0; i < 40; i += 1) {
      const wx = x0 + Math.random() * (x1 - x0);
      const wy = y0 + Math.random() * (y1 - y0);
      if (this.isWalkableWorld(wx, wy)) {
        return { x: wx, y: wy };
      }
    }
    return this.findNearestWalkable((x0 + x1) * 0.5, (y0 + y1) * 0.5);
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
