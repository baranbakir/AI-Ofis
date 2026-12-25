import * as THREE from 'three';
import { ZONES } from '../scene/layout.ts';
import { Batch } from '../scene/batch.ts';
import type { Actor, Pose } from '../simulation/actor.ts';
import { clipboard, closedBook, mugProp, openBook } from './props.ts';

const HIP = 0.44, SHOULDER = 0.36, UPPER_LEG = 0.21, UPPER_ARM = 0.18;

/** Eklem hedefleri. Negatif x dönüşü uzvu öne kaldırır. */
interface Joints {
  lift: number; lean: number; headX: number; headY: number;
  armLX: number; armLZ: number; elbowL: number;
  armRX: number; armRZ: number; elbowR: number;
  hipL: number; kneeL: number; hipR: number; kneeR: number;
}

const REST: Joints = {
  lift: 0, lean: 0, headX: 0, headY: 0,
  armLX: 0, armLZ: 0.12, elbowL: -0.15, armRX: 0, armRZ: 0.12, elbowR: -0.15,
  hipL: 0, kneeL: 0, hipR: 0, kneeR: 0,
};

interface Look {
  skin: number; hair: number; top: number; bottom: number; shoes: number;
  style: number;
}

const SKINS = [0xf3cfae, 0xe2ad83, 0xc68a5f, 0x9c6642, 0x74472d, 0xf0c39c];
const HAIRS = [0x2b2019, 0x54341f, 0x8a5a2c, 0xc99a4b, 0x3a3f4a, 0xa4482e];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function lookOf(a: Actor): Look {
  const h = hash(a.id + a.name);
  const base = { skin: SKINS[h % SKINS.length], hair: HAIRS[(h >>> 5) % HAIRS.length], style: (h >>> 9) % 3, shoes: 0x2b2f36 };
  switch (a.kind) {
    case 'manager': return { ...base, skin: 0xe2ad83, hair: 0x3b3b42, style: 0, top: 0x24344f, bottom: 0x1d2a40 };
    case 'technician': return { ...base, top: 0x2f5f9e, bottom: 0x33404d, shoes: 0x5d4326 };
    case 'analyst': return { ...base, top: 0xf2f4f4, bottom: 0x3f4d5a, style: 1 };
    case 'archivist': return { ...base, top: 0x8a5a3a, bottom: 0x4c4338, style: 1 };
    case 'subagent': return { ...base, top: ZONES[a.dept ?? 'dev'].color, bottom: [0x3d4757, 0x5a4a3e, 0x2f3a46][(h >>> 12) % 3] };
  }
}

type Part = (fill: (b: Batch<'matte'>) => void) => THREE.Mesh;

/** Bir Actor'ün low-poly bedeni. Hareket ve durum Actor'den okunur. */
export class CharacterView {
  readonly root = new THREE.Group();
  readonly pick: THREE.Mesh;
  private body = new THREE.Group();
  private head = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private foreL = new THREE.Group();
  private foreR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private shinL = new THREE.Group();
  private shinR = new THREE.Group();
  private mug: THREE.Mesh;
  private book: THREE.Mesh;
  private page: THREE.Mesh;
  private clip: THREE.Mesh;
  private owned: THREE.BufferGeometry[] = [];
  private now: Joints = { ...REST };
  private seat = 0;
  private phase: number;

  constructor(actor: Actor, material: THREE.Material) {
    this.phase = (hash(actor.id) % 100) / 10;
    const look = lookOf(actor);
    const part: Part = (fill) => {
      const b = new Batch<'matte'>();
      fill(b);
      const g = b.geometry('matte')!;
      this.owned.push(g);
      const m = new THREE.Mesh(g, material);
      m.castShadow = m.receiveShadow = true;
      return m;
    };

    this.root.add(this.body);
    this.body.position.y = HIP;
    this.body.add(part((b) => this.torso(b, actor, look)), this.head);
    this.head.position.y = 0.42;
    this.head.add(part((b) => this.face(b, actor, look)));

    const rolled = actor.kind === 'subagent' && look.style === 2;
    for (const [side, arm, fore] of [[1, this.armL, this.foreL], [-1, this.armR, this.foreR]] as const) {
      arm.position.set(side * 0.215, SHOULDER, 0);
      arm.add(part((b) => b.box('matte', look.top, 0.115, UPPER_ARM + 0.06, 0.125, 0, -UPPER_ARM - 0.02, 0, 0.05)), fore);
      fore.position.y = -UPPER_ARM;
      fore.add(part((b) => {
        b.box('matte', rolled ? look.skin : look.top, 0.1, 0.17, 0.11, 0, -0.15, 0, 0.045);
        b.ball('matte', look.skin, 0.058, 0, -0.185, 0, 1);
      }));
      this.body.add(arm);
    }
    for (const [side, leg, shin] of [[1, this.legL, this.shinL], [-1, this.legR, this.shinR]] as const) {
      leg.position.set(side * 0.09, 0.02, 0);
      leg.add(part((b) => b.box('matte', look.bottom, 0.15, UPPER_LEG + 0.07, 0.16, 0, -UPPER_LEG - 0.03, 0, 0.055)), shin);
      shin.position.y = -UPPER_LEG;
      shin.add(part((b) => {
        b.box('matte', look.bottom, 0.13, 0.2, 0.14, 0, -0.19, 0, 0.045);
        b.box('matte', look.shoes, 0.145, 0.09, 0.23, 0, -0.25, 0.035, 0.035);
      }));
      this.body.add(leg);
    }

    this.mug = mugProp(material);
    this.mug.position.set(0.0, -0.2, 0.07);
    this.mug.rotation.x = 1.45;
    this.book = closedBook(material);
    this.book.position.set(0, -0.2, 0.05);
    this.page = openBook(material);
    this.page.position.set(0, 0.29, 0.36);
    this.page.rotation.x = 0.35;
    this.clip = clipboard(material);
    this.clip.position.set(0.05, -0.2, 0.09);
    this.clip.rotation.set(1.1, Math.PI, 0);
    this.foreR.add(this.mug, this.book);
    this.foreL.add(this.clip);
    this.body.add(this.page);

    this.pick = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.75));
    this.owned.push(this.pick.geometry);
    this.pick.position.y = 0.75;
    this.pick.visible = false;
    this.pick.userData.pick = { type: 'actor', id: actor.id };
    this.root.add(this.pick);
  }

  update(a: Actor, dt: number, time: number): void {
    const ease = a.presence * a.presence * (3 - 2 * a.presence);
    const scale = (a.kind === 'manager' ? 1.1 : 1) * Math.max(0.001, ease);
    this.root.position.set(a.x, 0, a.z);
    this.root.rotation.y = a.heading;
    this.root.scale.setScalar(scale);

    const t = time + this.phase;
    const pose = a.visiblePose;
    const goal = this.target(pose, t, a);
    const k = 1 - Math.exp(-dt * (pose === 'walk' ? 18 : 10));
    for (const key of Object.keys(goal) as (keyof Joints)[]) this.now[key] += (goal[key] - this.now[key]) * k;
    this.seat += ((a.seat > 0 ? a.seat - HIP + 0.08 : 0) - this.seat) * k;

    const j = this.now;
    this.body.position.y = HIP + this.seat + j.lift;
    this.body.rotation.x = j.lean;
    this.head.rotation.set(j.headX - j.lean * 0.5, j.headY, 0);
    this.armL.rotation.set(j.armLX, 0, j.armLZ);
    this.armR.rotation.set(j.armRX, 0, -j.armRZ);
    this.foreL.rotation.x = j.elbowL;
    this.foreR.rotation.x = j.elbowR;
    this.legL.rotation.x = j.hipL - j.lean;
    this.legR.rotation.x = j.hipR - j.lean;
    this.shinL.rotation.x = j.kneeL;
    this.shinR.rotation.x = j.kneeR;

    this.mug.visible = a.carry === 'mug';
    this.page.visible = pose === 'read';
    // Rafa yerleştirirken kitap elden çıkar, sonra yenisi alınır.
    this.book.visible = a.carry === 'book' && pose !== 'read' && !(pose === 'shelve' && (t * 0.5) % 1 > 0.55);
    this.clip.visible = pose === 'review';
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.owned) g.dispose();
  }

  private target(pose: Pose, t: number, a: Actor): Joints {
    const breathe = Math.sin(t * 1.9) * 0.006;
    const j: Joints = { ...REST, lift: breathe };
    const s = Math.sin;
    if (a.seat > 0) {
      const high = a.seat > 0.5;
      j.hipL = j.hipR = -1.5;
      j.kneeL = high ? 1.15 : 1.4;
      j.kneeR = high ? 1.3 : 1.4;
    }
    /** Yudum: çoğu zaman göğüs hizasında, ara sıra ağıza. */
    const sip = Math.max(0, s(t * 0.9)) ** 6;
    switch (pose) {
      case 'walk': {
        const w = a.gait * 6.6;
        const swing = s(w);
        j.lift = Math.abs(Math.cos(w)) * 0.035;
        j.lean = 0.06;
        j.hipL = swing * 0.62; j.hipR = -swing * 0.62;
        j.kneeL = Math.max(0, s(w + 1.4)) * 0.85; j.kneeR = Math.max(0, -s(w + 1.4)) * 0.85;
        j.armLX = -swing * 0.55;
        j.elbowL = -0.4;
        if (a.carry === 'none') { j.armRX = swing * 0.55; j.elbowR = -0.4; } else { j.armRX = -0.35; j.elbowR = -1.25; }
        break;
      }
      case 'type':
        j.lean = 0.08;
        j.headX = 0.1; j.headY = s(t * 0.6) * 0.1;
        j.armLX = -0.75 + s(t * 11) * 0.05; j.armRX = -0.75 + s(t * 13 + 2) * 0.05;
        j.elbowL = -0.75 + s(t * 12 + 1) * 0.08; j.elbowR = -0.75 + s(t * 10) * 0.08;
        j.armLZ = j.armRZ = -0.06;
        break;
      case 'think':
        j.lean = -0.04;
        j.headX = -0.18; j.headY = 0.25 + s(t * 0.7) * 0.18;
        j.armRX = -0.75; j.elbowR = -2.05; j.armRZ = -0.25;
        j.armLX = -0.55; j.elbowL = -1.1; j.armLZ = -0.15;
        break;
      case 'sitIdle':
        j.lean = -0.08; j.headY = s(t * 0.4) * 0.4;
        j.armLX = j.armRX = -0.45; j.elbowL = j.elbowR = -0.6;
        break;
      case 'sitSip': case 'standSip':
        j.headY = s(t * 0.43) * 0.35 * (1 - sip); j.headX = -sip * 0.18;
        j.armRX = -0.5 - sip * 0.75; j.elbowR = -1.05 - sip * 0.95; j.armRZ = -0.05 - sip * 0.2;
        if (a.seat > 0) { j.armLX = -0.4; j.elbowL = -0.6; }
        break;
      case 'brew':
        j.armRX = -1.25 + s(t * 3) * 0.08; j.elbowR = -0.35; j.headX = 0.15;
        j.armLX = -0.9; j.elbowL = -0.5;
        break;
      case 'shelve': {
        const reach = 0.5 + 0.5 * s(t * Math.PI);
        j.armRX = -1.1 - reach * 1.35; j.elbowR = -0.45 + reach * 0.3;
        j.headX = -0.12 - reach * 0.25; j.lift = reach * 0.03;
        break;
      }
      case 'read':
        j.headX = 0.32; j.lean = 0.05; j.headY = s(t * 0.8) * 0.12;
        j.armLX = j.armRX = -0.85; j.elbowL = j.elbowR = -0.6; j.armLZ = j.armRZ = -0.02;
        break;
      case 'install':
        j.lean = 0.1; j.headX = s(t * 1.3) * 0.15;
        j.armLX = -1.35 + s(t * 4) * 0.15; j.armRX = -1.35 - s(t * 4) * 0.15; j.elbowL = j.elbowR = -0.3;
        break;
      case 'review':
        j.headX = 0.22 + s(t * 0.9) * 0.2; j.headY = s(t * 0.5) * 0.15;
        j.armLX = -0.6; j.elbowL = -1.1;
        j.armRX = -0.7 + s(t * 5) * 0.06; j.elbowR = -1.25; j.armRZ = -0.25;
        break;
      case 'present':
        j.headY = 0.5 * s(t * 0.7);
        j.armLX = -1.35 + s(t * 1.7) * 0.25; j.elbowL = -0.2; j.armLZ = 0.35;
        j.armRX = -0.4; j.elbowR = -1.2;
        break;
      case 'direct':
        j.lean = 0.05; j.headY = s(t * 1.1) * 0.45;
        j.armRX = -1.3 + s(t * 2.2) * 0.22; j.elbowR = -0.15; j.armRZ = 0.2 + s(t * 1.1) * 0.25;
        j.armLX = -0.7; j.elbowL = -0.8;
        break;
      case 'alert':
        j.headY = s(t * 0.9) * 0.25;
        j.armRX = -2.55 + s(t * 3.4) * 0.12; j.armRZ = 0.25 + s(t * 3.4) * 0.18; j.elbowR = -0.2;
        j.armLX = -0.2; j.elbowL = -0.5;
        break;
      case 'stand':
        j.headY = s(t * 0.5) * 0.3;
        break;
    }
    return j;
  }

  // --- Bedenin parçaları -----------------------------------------------------

  private torso(b: Batch<'matte'>, a: Actor, l: Look): void {
    const m = 'matte';
    b.box(m, l.bottom, 0.32, 0.13, 0.2, 0, -0.05, 0, 0.05);
    b.box(m, l.top, 0.36, 0.38, 0.23, 0, 0.03, 0, 0.08);
    b.cyl(m, l.skin, 0.06, 0.065, 0.08, 0, 0.38, 0, 10);
    switch (a.kind) {
      case 'manager':
        b.box(m, 0xf6f3ec, 0.13, 0.3, 0.02, 0, 0.1, 0.108, 0.005);
        b.box(m, 0xd9a441, 0.045, 0.25, 0.02, 0, 0.11, 0.12, 0.005);
        for (const s of [-1, 1]) b.box(m, 0x1a2740, 0.05, 0.24, 0.02, s * 0.085, 0.15, 0.115, 0.005);
        b.box(m, 0xf6f3ec, 0.17, 0.05, 0.17, 0, 0.385, 0, 0.02);
        b.box(m, 0xd9a441, 0.05, 0.025, 0.012, 0.13, 0.27, 0.115, 0);
        break;
      case 'technician': {
        b.box(m, 0xf0802a, 0.385, 0.34, 0.255, 0, 0.055, 0, 0.07);
        b.box(m, 0xf4f0c8, 0.392, 0.035, 0.262, 0, 0.13, 0, 0.012);
        for (const s of [-1, 1]) b.box(m, 0xf4f0c8, 0.04, 0.3, 0.262, s * 0.11, 0.08, 0, 0.01);
        b.box(m, 0x5d4326, 0.35, 0.05, 0.225, 0, 0, 0, 0.015);
        b.box(m, 0x8d969e, 0.05, 0.1, 0.05, -0.18, -0.06, 0.05, 0.01);
        break;
      }
      case 'analyst':
        b.box(m, 0x3aa9c4, 0.1, 0.3, 0.02, 0, 0.1, 0.108, 0.005);
        b.box(m, l.top, 0.35, 0.16, 0.22, 0, -0.12, 0, 0.04);
        break;
      case 'archivist':
        b.box(m, 0xf0e2c4, 0.12, 0.3, 0.02, 0, 0.1, 0.108, 0.005);
        break;
      case 'subagent':
        b.box(m, l.top, 0.25, 0.09, 0.2, 0, 0.36, -0.03, 0.04); // kapüşon
        b.box(m, 0xffffff, 0.07, 0.09, 0.012, 0.08, 0.2, 0.115, 0.004); // yaka kartı
        for (const s of [-1, 1]) b.box(m, 0xf4f1ea, 0.012, 0.1, 0.012, s * 0.045, 0.27, 0.115, 0);
        break;
    }
  }

  private face(b: Batch<'matte'>, a: Actor, l: Look): void {
    const m = 'matte';
    b.box(m, l.skin, 0.35, 0.33, 0.32, 0, 0, 0, 0.12);
    for (const s of [-1, 1]) {
      b.ball(m, 0x23262b, 0.024, s * 0.075, 0.165, 0.153, 1, 1.3);
      b.ball(m, l.skin, 0.04, s * 0.178, 0.155, 0, 1);
    }
    b.box(m, 0xb9604e, 0.06, 0.012, 0.01, 0, 0.088, 0.157, 0);

    const helmet = a.kind === 'technician';
    if (!helmet) {
      b.box(m, l.hair, 0.37, 0.13, 0.34, 0, 0.225, -0.012, 0.06);
      b.box(m, l.hair, 0.37, 0.24, 0.12, 0, 0.1, -0.12, 0.05);
      if (l.style === 1) b.ball(m, l.hair, 0.085, 0, 0.38, -0.09, 1);
      if (l.style === 2) b.box(m, l.hair, 0.3, 0.2, 0.09, 0, -0.03, -0.15, 0.04);
      b.box(m, l.hair, 0.2, 0.06, 0.06, l.style === 0 ? 0.06 : -0.05, 0.255, 0.145, 0.025);
    }
    const glasses = (color: number) => {
      for (const s of [-1, 1]) {
        b.add(m, color, new THREE.TorusGeometry(0.046, 0.009, 6, 14), s * 0.078, 0.165, 0.172);
        b.box(m, color, 0.01, 0.012, 0.16, s * 0.168, 0.16, 0.09, 0);
      }
      b.box(m, color, 0.05, 0.01, 0.01, 0, 0.165, 0.172, 0);
    };
    if (helmet) {
      const shell = new THREE.SphereGeometry(0.215, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 1);
      b.add(m, 0xf6c22d, shell, 0, 0.215, -0.005);
      b.cyl(m, 0xf6c22d, 0.235, 0.24, 0.022, 0, 0.205, 0.012, 20);
      b.box(m, 0xe0aa18, 0.05, 0.04, 0.3, 0, 0.395, -0.005, 0.015);
      b.box(m, l.hair, 0.34, 0.12, 0.08, 0, 0.09, -0.135, 0.03);
    } else if (a.kind === 'manager') glasses(0x2b2f36);
    else if (a.kind === 'archivist') glasses(0xb0853a);
    else if (a.kind === 'analyst') b.box(m, 0x2fc4de, 0.3, 0.07, 0.03, 0, 0.13, 0.16, 0.015);
    else if (a.dept === 'research') glasses(0x2f5f9e);
    else if (a.dept === 'dev') {
      b.add(m, 0x2b2f36, new THREE.TorusGeometry(0.2, 0.018, 6, 20, Math.PI), 0, 0.19, 0);
      for (const s of [-1, 1]) b.box(m, 0x2b2f36, 0.05, 0.12, 0.11, s * 0.19, 0.1, 0, 0.022);
    } else if (a.dept === 'design') {
      const beret = new THREE.SphereGeometry(0.2, 16, 8).scale(1.08, 0.36, 1.02);
      b.add(m, 0x8e2f4c, beret, 0.035, 0.36, -0.02);
      b.ball(m, 0x8e2f4c, 0.022, 0.035, 0.44, -0.02, 0);
    } else if (a.dept === 'qa') {
      b.box(m, 0x5f45a8, 0.38, 0.09, 0.35, 0, 0.295, -0.01, 0.04);
      b.box(m, 0x5f45a8, 0.28, 0.022, 0.15, 0, 0.295, 0.2, 0.01);
    }
  }
}
