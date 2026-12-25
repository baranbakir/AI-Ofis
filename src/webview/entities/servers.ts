import * as THREE from 'three';
import { Batch } from '../scene/batch.ts';
import { FURNITURE, SERVER_RACKS, SLOTS_PER_RACK } from '../scene/layout.ts';
import type { ServerPool, ServerUnit } from '../simulation/serverPool.ts';

const LEDS = 7;
const GAUGE = 10;
const SLOT_BASE = 0.165, SLOT_STEP = 0.385;

interface UnitView { root: THREE.Group; slot: number; born: number; leaving: number | null; unit: ServerUnit }

const ease = (t: number) => 1 - (1 - t) ** 3;

/** Raflardaki sunucu ünitelerini, durum LED'lerini ve ısı göstergesini çizer. */
export class ServerRacks {
  readonly group = new THREE.Group();
  private units = new Map<string, UnitView>();
  private departing: UnitView[] = [];
  private leds: THREE.InstancedMesh;
  private gauge: THREE.InstancedMesh;
  private body: THREE.BufferGeometry;
  private material: THREE.Material;
  private racks = FURNITURE.filter((f) => f.kind === 'rack');
  private time = 0;
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();

  constructor(material: THREE.Material) {
    this.material = material;
    const b = new Batch<'metal'>();
    b.box('metal', 0x8d99a5, 0.98, 0.28, 0.76, 0, 0, 0, 0.012);
    b.box('metal', 0x2d3640, 0.94, 0.24, 0.02, 0, 0.02, 0.38, 0.006);
    for (let i = 0; i < 4; i++) {
      b.box('metal', 0x59656f, 0.105, 0.17, 0.014, -0.38 + i * 0.125, 0.055, 0.392, 0.004);
      b.box('metal', 0xaab4bd, 0.05, 0.012, 0.012, -0.38 + i * 0.125, 0.19, 0.4, 0);
    }
    for (const s of [-1, 1]) b.box('metal', 0xc3ccd3, 0.02, 0.14, 0.04, s * 0.465, 0.07, 0.41, 0.006);
    this.body = b.geometry('metal')!;

    const led = new THREE.MeshBasicMaterial();
    this.leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 0.036, 0.012), led, SERVER_RACKS * SLOTS_PER_RACK * LEDS * 2);
    this.gauge = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.15, 0.02), led, SERVER_RACKS * GAUGE);
    this.leds.frustumCulled = this.gauge.frustumCulled = false;
    this.leds.count = 0;
    this.racks.forEach((r, i) => {
      for (let g = 0; g < GAUGE; g++) {
        this.matrix.makeTranslation(r.x + r.w / 2 - 0.035, 0.2 + g * 0.185, r.z + r.d / 2 + 0.005);
        this.gauge.setMatrixAt(i * GAUGE + g, this.matrix);
        this.gauge.setColorAt(i * GAUGE + g, this.color.set(0x000000));
      }
    });
    this.group.add(this.leds, this.gauge);
  }

  update(dt: number, pool: ServerPool, night: number, picks: Set<THREE.Object3D>): void {
    this.time += dt;
    for (const unit of pool.units.values()) {
      if (unit.slot === null) continue;
      const view = this.units.get(unit.id);
      if (!view) this.mount(unit, unit.slot, picks);
      else view.unit = unit;
    }
    for (const [id, view] of this.units) {
      if (pool.units.get(id) && pool.units.get(id)!.slot === view.slot) continue;
      this.units.delete(id);
      view.leaving = 0;
      view.root.children.forEach((c) => picks.delete(c));
      this.departing.push(view);
    }

    let n = 0;
    const boost = 1 + night * 1.6;
    for (const view of this.units.values()) {
      view.born += dt;
      const slide = ease(Math.min(1, view.born / 1.1));
      this.place(view, 1 - slide);
      if (slide > 0.98) n = this.lights(view, n, boost, pool.heat);
    }
    this.departing = this.departing.filter((view) => {
      view.leaving! += dt / 0.9;
      if (view.leaving! >= 1) { view.root.removeFromParent(); return false; }
      this.place(view, view.leaving! ** 2);
      return true;
    });
    this.leds.count = n;
    this.leds.instanceMatrix.needsUpdate = true;
    if (this.leds.instanceColor) this.leds.instanceColor.needsUpdate = true;

    const level = pool.heat * GAUGE;
    for (let i = 0; i < SERVER_RACKS * GAUGE; i++) {
      const g = i % GAUGE;
      const on = THREE.MathUtils.clamp(level - g, 0, 1);
      // Camgöbeğinden kehribara, oradan kırmızıya.
      this.color.setHSL(0.52 - Math.min(1, g / (GAUGE - 1)) * 0.5, 0.85, 0.5).multiplyScalar(on * boost);
      this.color.r += 0.03; this.color.g += 0.045; this.color.b += 0.06;
      this.gauge.setColorAt(i, this.color);
    }
    this.gauge.instanceColor!.needsUpdate = true;
  }

  /** Bir sunucunun dünya konumu; raf dışındaysa null. */
  locate(id: string): THREE.Vector3 | null {
    const v = this.units.get(id);
    return v ? v.root.position.clone().add(new THREE.Vector3(0, 0.15, 0.4)) : null;
  }

  private mount(unit: ServerUnit, slot: number, picks: Set<THREE.Object3D>): void {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(this.body, this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.pick = { type: 'server', id: unit.id };
    root.add(mesh);
    picks.add(mesh);
    this.group.add(root);
    const view: UnitView = { root, slot, born: 0, leaving: null, unit };
    this.units.set(unit.id, view);
    this.place(view, 1);
  }

  /** `out` 1 iken ünite rafın önünde ve havada, 0 iken yuvasında. */
  private place(view: UnitView, out: number): void {
    const rack = this.racks[Math.floor(view.slot / SLOTS_PER_RACK)];
    const y = SLOT_BASE + (view.slot % SLOTS_PER_RACK) * SLOT_STEP;
    const drop = Math.max(0, out - 0.4) / 0.6, push = Math.min(1, out / 0.4);
    view.root.position.set(rack.x, y + drop * 1.6, rack.z + 0.03 + push * 0.95);
    view.root.scale.setScalar(1 - drop * 0.6);
  }

  private lights(view: UnitView, n: number, boost: number, heat: number): number {
    const { x, y, z } = view.root.position;
    const busy = view.unit.activity;
    const seed = view.slot * 7.31;
    for (let i = 0; i < LEDS * 2; i++) {
      const col = i % LEDS, row = Math.floor(i / LEDS);
      this.matrix.makeTranslation(x + 0.12 + col * 0.05, y + 0.09 + row * 0.09, z + 0.396);
      this.leds.setMatrixAt(n, this.matrix);
      const rate = 1.3 + ((i * 2.7 + seed) % 2.1) + busy * 5 + heat * 2;
      const blink = Math.sin(this.time * rate + i * 1.9 + seed) > (busy > 0.05 ? -0.2 : 0.15) ? 1 : 0.16;
      if (col === 0) this.color.setRGB(0.16, 0.95, 0.45); // güç ışığı sabit
      else if (busy > 0.05) this.color.setRGB(1, 0.72, 0.2).multiplyScalar(blink);
      else if (heat > 0.6 && col > 4) this.color.setRGB(1, 0.32, 0.18).multiplyScalar(blink);
      else this.color.setRGB(0.2, 0.75, 1).multiplyScalar(blink);
      this.leds.setColorAt(n, this.color.multiplyScalar(boost));
      n++;
    }
    return n;
  }
}
