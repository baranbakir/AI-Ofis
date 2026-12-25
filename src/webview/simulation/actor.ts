import type { Department } from '../../shared/events.ts';
import { getSpot, type Point, type Spot } from '../scene/layout.ts';
import type { NavGrid } from './nav.ts';

export type ActorState =
  | 'SPAWNING' | 'WALKING_TO_DESK' | 'WORKING' | 'THINKING'
  | 'WALKING_TO_QA' | 'QA_REVIEW'
  | 'WALKING_TO_COFFEE' | 'COFFEE_BREAK'
  | 'WALKING_TO_LIBRARY' | 'ARCHIVING'
  | 'WALKING' | 'IDLE' | 'DESPAWNING';

export type ActorKind = 'manager' | 'subagent' | 'technician' | 'analyst' | 'archivist';

export type Pose =
  | 'stand' | 'walk' | 'type' | 'think' | 'sitIdle' | 'sitSip' | 'standSip' | 'brew'
  | 'shelve' | 'read' | 'install' | 'review' | 'present' | 'direct' | 'alert';

export type Carry = 'none' | 'mug' | 'book';

/** Bir durağa yürü, orada bir pozla kal. `duration` yoksa yeni plan gelene dek sürer. */
export interface Step {
  spot: string;
  walkState: ActorState;
  state: ActorState;
  pose: Pose;
  walkCarry?: Carry;
  carry?: Carry;
  duration?: number;
  onArrive?: () => void;
}

const WALK_SPEED = 2.3;
const SPAWN_TIME = 0.6;

export interface ActorInfo { id: string; kind: ActorKind; name: string; role: string; dept: Department | null }

/** Bir karakterin çizimden bağımsız durumu ve hareketi. */
export class Actor implements Point {
  readonly id: string;
  readonly kind: ActorKind;
  name: string;
  role: string;
  dept: Department | null;
  /** Aktif görev ya da son etiket. */
  task = '';
  lastEvent = '';
  /** Kendisine ayrılmış masa durağı. */
  desk: string | null = null;

  x: number;
  z: number;
  heading: number;
  /** Oturma yüksekliği; ayakta 0. */
  seat = 0;
  /** 0 görünmez, 1 tam boy. */
  presence = 0;
  /** Yürünen toplam mesafe; adım animasyonunu sürer. */
  gait = 0;
  pose: Pose = 'stand';
  carry: Carry = 'none';
  thinking = false;
  gone = false;

  private nav: NavGrid;
  private base: ActorState = 'SPAWNING';
  private plan: Step[] = [];
  private path: Point[] = [];
  /** Yolun son noktası, engel sayılan oturma konumu olabilir. */
  private docking = false;
  private spot: Spot | null;
  private arrived = false;
  private timer = 0;
  private onDone: (() => void) | null = null;

  constructor(info: ActorInfo, start: string, nav: NavGrid) {
    this.id = info.id;
    this.kind = info.kind;
    this.name = info.name;
    this.role = info.role;
    this.dept = info.dept;
    this.nav = nav;
    const s = getSpot(start);
    this.spot = s;
    this.x = s.x;
    this.z = s.z;
    this.heading = s.facing;
  }

  get state(): ActorState {
    return this.base === 'WORKING' && this.thinking ? 'THINKING' : this.base;
  }

  get visiblePose(): Pose {
    return this.pose === 'type' && this.thinking ? 'think' : this.pose;
  }

  get walking(): boolean { return this.path.length > 0; }

  /** Bulunduğu ya da gideceği durakları tutar; iki karakter aynı yere oturmasın. */
  claims(spotId: string): boolean {
    return this.desk === spotId || this.spot?.id === spotId || this.plan.some((s) => s.spot === spotId);
  }

  run(plan: Step[], onDone: (() => void) | null = null): void {
    this.plan = [...plan];
    this.onDone = onDone;
    this.begin();
  }

  /** Yürüyüşü atlayıp planın ilk adımına yerleşir (özet oynatılırken). */
  settle(): void {
    this.presence = 1;
    const step = this.plan[0];
    if (!step) return;
    const s = getSpot(step.spot);
    this.x = s.x;
    this.z = s.z;
    this.heading = s.facing;
    this.path = [];
    this.arrive(step, s);
  }

  leave(exit: string): void {
    this.desk = null;
    this.thinking = false;
    this.run([{ spot: exit, walkState: 'DESPAWNING', state: 'DESPAWNING', pose: 'stand' }]);
  }

  get leaving(): boolean { return this.base === 'DESPAWNING'; }

  update(dt: number, others: Iterable<Actor>): void {
    if (this.base === 'DESPAWNING' && this.arrived) {
      this.presence -= dt / SPAWN_TIME;
      if (this.presence <= 0) { this.presence = 0; this.gone = true; }
      return;
    }
    if (this.presence < 1) {
      this.presence = Math.min(1, this.presence + dt / SPAWN_TIME);
      if (this.presence < 1) return;
    }
    if (this.path.length) { this.walk(dt, others); return; }

    const step = this.plan[0];
    if (!step) return;
    if (!this.arrived) { this.depart(step); return; }
    if (this.spot) this.turn(this.spot.facing, dt);
    this.timer += dt;
    if (step.duration !== undefined && this.timer >= step.duration) {
      this.plan.shift();
      if (this.plan.length) this.begin();
      else {
        const done = this.onDone;
        this.onDone = null;
        done?.();
      }
    }
  }

  private begin(): void {
    this.arrived = false;
    this.timer = 0;
    this.path = [];
    const step = this.plan[0];
    if (step && this.presence >= 1) this.depart(step);
  }

  private depart(step: Step): void {
    const target = getSpot(step.spot);
    if (this.spot?.id === target.id && Math.hypot(this.x - target.x, this.z - target.z) < 0.02) {
      this.arrive(step, target);
      return;
    }
    // Oturuyorsa önce sandalyenin yanına çekil.
    const from = this.spot && this.seat > 0 ? this.spot.approach : this;
    const route = this.nav.findPath(from, target.approach);
    if (!route) throw new Error(`${this.id}: ${target.id} durağına yol yok.`);
    this.path = from === this ? route : [{ x: from.x, z: from.z }, ...route];
    this.docking = target.approach.x !== target.x || target.approach.z !== target.z;
    if (this.docking) this.path.push({ x: target.x, z: target.z });
    this.spot = null;
    this.seat = 0;
    this.base = step.walkState;
    this.pose = 'walk';
    this.carry = step.walkCarry ?? 'none';
  }

  private arrive(step: Step, spot: Spot): void {
    this.arrived = true;
    this.timer = 0;
    this.spot = spot;
    this.seat = spot.seat;
    this.base = step.state;
    this.pose = step.pose;
    this.carry = step.carry ?? 'none';
    step.onArrive?.();
  }

  private walk(dt: number, others: Iterable<Actor>): void {
    let budget = WALK_SPEED * dt;
    while (budget > 0 && this.path.length) {
      const next = this.path[0];
      const dx = next.x - this.x, dz = next.z - this.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.001) this.turn(Math.atan2(dx, dz), dt);
      const move = Math.min(budget, distance);
      if (distance > 0.001) {
        this.x += (dx / distance) * move;
        this.z += (dz / distance) * move;
      }
      this.gait += move;
      budget -= move;
      if (move >= distance - 1e-6) this.path.shift();
      else break;
    }
    if (this.path.length) { this.sidestep(dt, others); return; }
    const step = this.plan[0];
    if (step) this.arrive(step, getSpot(step.spot));
  }

  /** Karşıdan gelenlere sağdan yol ver; yalnızca kaydığı yerden rota hâlâ açıksa. */
  private sidestep(dt: number, others: Iterable<Actor>): void {
    if (this.docking && this.path.length < 2) return;
    const next = this.path[0];
    for (const o of others) {
      if (o === this || !o.walking) continue;
      const dx = o.x - this.x, dz = o.z - this.z;
      const d = Math.hypot(dx, dz);
      const ahead = dx * Math.sin(this.heading) + dz * Math.cos(this.heading) > 0;
      if (d > 0.75 || !ahead) continue;
      const push = (0.75 - d) * 2.2 * dt;
      const p = { x: this.x - Math.cos(this.heading) * push, z: this.z + Math.sin(this.heading) * push };
      if (this.nav.clear(p, next) && this.nav.isFree(p.x, p.z)) { this.x = p.x; this.z = p.z; }
    }
  }

  private turn(target: number, dt: number): void {
    let d = (target - this.heading) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    this.heading += d * (1 - Math.exp(-dt * 11));
  }
}
