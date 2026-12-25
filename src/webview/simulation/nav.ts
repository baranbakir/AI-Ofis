import { BOUNDS, FURNITURE, GLASS_WALLS, footprint, wallSegments, type Point, type Rect } from '../scene/layout.ts';

const CELL = 0.2;
const RADIUS = 0.2;
const WALL_HALF = 0.06;
const SQRT2 = Math.SQRT2;

/** Yerleşimden üretilen ızgara üzerinde A*. Köşe kesmez; sonucu görüş hattıyla sadeleştirir. */
export class NavGrid {
  readonly cols = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL);
  readonly rows = Math.round((BOUNDS.z1 - BOUNDS.z0) / CELL);
  private blocked = new Uint8Array(this.cols * this.rows);
  private g = new Float32Array(this.cols * this.rows);
  private parent = new Int32Array(this.cols * this.rows);
  private closed = new Uint8Array(this.cols * this.rows);

  constructor() {
    for (const f of FURNITURE) this.block(footprint(f));
    for (const wall of GLASS_WALLS) {
      for (const [a, b] of wallSegments(wall)) {
        this.block(wall.axis === 'x'
          ? { x0: a, x1: b, z0: wall.at - WALL_HALF, z1: wall.at + WALL_HALF }
          : { z0: a, z1: b, x0: wall.at - WALL_HALF, x1: wall.at + WALL_HALF });
      }
    }
    const e = BOUNDS;
    this.block({ x0: e.x0, x1: e.x1, z0: e.z0, z1: e.z0 + 0.1 });
    this.block({ x0: e.x0, x1: e.x1, z0: e.z1 - 0.1, z1: e.z1 });
    this.block({ x0: e.x0, x1: e.x0 + 0.1, z0: e.z0, z1: e.z1 });
    this.block({ x0: e.x1 - 0.1, x1: e.x1, z0: e.z0, z1: e.z1 });
  }

  isFree(x: number, z: number): boolean {
    const c = Math.floor((x - BOUNDS.x0) / CELL), r = Math.floor((z - BOUNDS.z0) / CELL);
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && !this.blocked[r * this.cols + c];
  }

  /** `from` ile `to` arasındaki yürünebilir noktalar (`from` hariç). Yol yoksa null. */
  findPath(from: Point, to: Point): Point[] | null {
    const start = this.nearestFree(from), goal = this.nearestFree(to);
    if (start < 0 || goal < 0) return null;
    const cells = this.search(start, goal);
    if (!cells) return null;

    const points = cells.map((i) => this.center(i));
    if (this.isFree(from.x, from.z)) points[0] = { x: from.x, z: from.z };
    if (this.isFree(to.x, to.z)) points[points.length - 1] = { x: to.x, z: to.z };
    return this.simplify(points);
  }

  private block(r: Rect): void {
    const inside = (v: number, a: number, b: number) => v > a - RADIUS && v < b + RADIUS;
    for (let row = 0; row < this.rows; row++) {
      const z = BOUNDS.z0 + (row + 0.5) * CELL;
      if (!inside(z, r.z0, r.z1)) continue;
      for (let col = 0; col < this.cols; col++) {
        if (inside(BOUNDS.x0 + (col + 0.5) * CELL, r.x0, r.x1)) this.blocked[row * this.cols + col] = 1;
      }
    }
  }

  private center(i: number): Point {
    return { x: BOUNDS.x0 + ((i % this.cols) + 0.5) * CELL, z: BOUNDS.z0 + (Math.floor(i / this.cols) + 0.5) * CELL };
  }

  private nearestFree(p: Point): number {
    const c0 = Math.min(this.cols - 1, Math.max(0, Math.floor((p.x - BOUNDS.x0) / CELL)));
    const r0 = Math.min(this.rows - 1, Math.max(0, Math.floor((p.z - BOUNDS.z0) / CELL)));
    let best = -1, bestDistance = Infinity;
    for (let ring = 0; ring <= 8; ring++) {
      for (let r = r0 - ring; r <= r0 + ring; r++) {
        for (let c = c0 - ring; c <= c0 + ring; c++) {
          if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== ring) continue;
          if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) continue;
          const i = r * this.cols + c;
          if (this.blocked[i]) continue;
          const q = this.center(i);
          const d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bestDistance) { bestDistance = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  private search(start: number, goal: number): number[] | null {
    const { cols, rows, blocked, g, parent, closed } = this;
    g.fill(Infinity);
    closed.fill(0);
    const gc = goal % cols, gr = Math.floor(goal / cols);
    const h = (i: number) => {
      const dc = Math.abs((i % cols) - gc), dr = Math.abs(Math.floor(i / cols) - gr);
      return Math.max(dc, dr) + (SQRT2 - 1) * Math.min(dc, dr);
    };
    const open = new MinHeap();
    g[start] = 0;
    parent[start] = -1;
    open.push(start, h(start));

    while (open.size) {
      const i = open.pop();
      if (closed[i]) continue;
      if (i === goal) {
        const out: number[] = [];
        for (let n = goal; n !== -1; n = parent[n]) out.push(n);
        return out.reverse();
      }
      closed[i] = 1;
      const c = i % cols, r = Math.floor(i / cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const n = nr * cols + nc;
          if (blocked[n] || closed[n]) continue;
          if (dr && dc && (blocked[r * cols + nc] || blocked[nr * cols + c])) continue;
          const cost = g[i] + (dr && dc ? SQRT2 : 1);
          if (cost < g[n]) {
            g[n] = cost;
            parent[n] = i;
            open.push(n, cost + h(n));
          }
        }
      }
    }
    return null;
  }

  private simplify(points: Point[]): Point[] {
    const out: Point[] = [];
    let anchor = 0;
    while (anchor < points.length - 1) {
      let next = points.length - 1;
      while (next > anchor + 1 && !this.clear(points[anchor], points[next])) next--;
      out.push(points[next]);
      anchor = next;
    }
    return out;
  }

  /** İki nokta arasındaki düz çizgi engelsiz mi? */
  clear(a: Point, b: Point): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.isFree(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }
}

class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size(): number { return this.items.length; }

  push(item: number, key: number): void {
    const { items, keys } = this;
    let i = items.length;
    items.push(item);
    keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      items[i] = items[p]; keys[i] = keys[p];
      i = p;
    }
    items[i] = item; keys[i] = key;
  }

  pop(): number {
    const { items, keys } = this;
    const top = items[0];
    const item = items.pop()!, key = keys.pop()!;
    const n = items.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        items[i] = items[c]; keys[i] = keys[c];
        i = c;
      }
      items[i] = item; keys[i] = key;
    }
    return top;
  }
}
