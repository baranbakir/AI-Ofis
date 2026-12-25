import * as THREE from 'three';
import type { Department } from '../../shared/events.ts';
import type { Director } from '../simulation/director.ts';
import { Batch } from './batch.ts';
import { DESK_TOP, FURNITURE_BUILDERS } from './furniture.ts';
import {
  BOUNDS, FURNITURE, GLASS_WALLS, WALL_HEIGHT, ZONES, footprint, wallSegments, type Rect, type ZoneId,
} from './layout.ts';
import type { Materials, StaticMat } from './materials.ts';
import {
  AnalysisBoard, StatusScreen, TerminalScreen, floorText, planks, techFloor, terrazzo, tiles,
} from './textures.ts';
import { mix, type Theme } from './theme.ts';
import { t } from '../../shared/i18n.ts';

export type Pick =
  | { type: 'actor'; id: string }
  | { type: 'desk'; id: string }
  | { type: 'server'; id: string };

interface DeskView {
  dept: Department;
  screen: THREE.Mesh;
  bulb: THREE.Mesh;
  pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

const MANAGER_LOOK = {
  idle: { text: 'BOŞTA', color: 0x7f93a6 },
  planning: { text: 'PLANLIYOR', color: 0x4aa3ff },
  delegating: { text: 'GÖREV DAĞITIYOR', color: 0x3ecf8e },
  waiting_decision: { text: 'KARAR BEKLİYOR', color: 0xff9a2e },
} as const;

/** Maket ofisin sabit mimarisi ve canlı yüzeyleri (ekranlar, lambalar, LED'ler). */
export class Office {
  readonly group = new THREE.Group();
  readonly picks: THREE.Object3D[] = [];
  /** Yalnızca gece yanan nokta ışıklar. */
  private lights: { light: THREE.PointLight; night: number; zone: ZoneId }[] = [];
  private desks = new Map<string, DeskView>();
  private terminals = new Map<string, TerminalScreen>();
  private board = new AnalysisBoard();
  private boardMaterial = new THREE.MeshBasicMaterial({ map: this.board.texture });
  private status = new StatusScreen();
  private lamp: THREE.MeshStandardMaterial;
  private halo: THREE.Sprite;
  private alertRing: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private alertLight: THREE.PointLight;
  private bulbOn = new THREE.MeshBasicMaterial();
  private bulbOff = new THREE.MeshStandardMaterial({ color: 0x4b555f, roughness: 0.5 });
  private rugs: { mat: THREE.MeshStandardMaterial; zone: ZoneId }[] = [];
  private labels: { mat: THREE.MeshBasicMaterial; zone: ZoneId }[] = [];
  private mats: Materials;
  private theme: Theme;
  private time = 0;

  constructor(mats: Materials, theme: Theme) {
    this.mats = mats;
    this.theme = theme;
    this.buildFloors();
    const b = new Batch<StaticMat>();
    this.buildShell(b);
    this.buildGlass(b);
    for (const f of FURNITURE) b.at(f.x, 0, f.z, f.rot, () => FURNITURE_BUILDERS[f.kind](b, f));
    const built = b.build(mats.static, (m) => m === 'matte' || m === 'metal' || m === 'gloss');
    built.children.forEach((m) => { if ((m as THREE.Mesh).material === mats.glass) m.renderOrder = 5; });
    this.group.add(built);

    this.buildDesks();
    this.buildTech();

    this.lamp = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.3 });
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mats.glow, transparent: true, depthWrite: false }));
    this.alertRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, depthWrite: false }),
    );
    this.alertLight = new THREE.PointLight(0xff9a2e, 0, 7, 1.6);
    this.buildManager();
    this.buildLights();
    theme.onChange((t) => {
      this.bulbOn.color.setRGB(mix(1, 2.2, t), mix(0.86, 1.5, t), mix(0.6, 0.75, t));
    });
  }

  update(dt: number, d: Director): void {
    this.time += dt;
    const night = this.theme.t;
    const active = d.activeDepartments();
    const thinking = d.thinkingActive;

    this.mats.update(dt, (zone) => {
      switch (zone) {
        case 'manager': return d.managerState === 'idle' ? 0.25 : 1;
        case 'tech': return thinking || [...this.terminals.keys()].some((id) => d.terminalBusy(id)) ? 1 : 0.5;
        case 'coffee': case 'library': return 0.35 + 0.35 * night;
        case 'lobby': return 0.4;
        default: return active.has(zone) ? 1 : 0.06;
      }
    });
    for (const r of this.rugs) {
      const v = this.mats.level[r.zone];
      r.mat.color.set(0xb7b3ab).lerp(new THREE.Color(ZONES[r.zone].color), 0.22 + v * 0.55);
      r.mat.emissive.set(ZONES[r.zone].color);
      r.mat.emissiveIntensity = v * mix(0.05, 0.12, night);
    }
    for (const l of this.labels) {
      const lit = l.zone === 'tech' ? 0.8 : 0.42 + this.mats.level[l.zone] * 0.4;
      l.mat.opacity = mix(lit, lit * 0.85, night);
    }

    const occupied = new Set<string>();
    for (const a of d.actors.values()) if (a.desk && (a.state === 'WORKING' || a.state === 'THINKING')) occupied.add(a.desk);
    for (const [id, desk] of this.desks) {
      const on = occupied.has(id);
      desk.screen.material = on ? this.mats.screenOn[desk.dept] : this.mats.screenOff;
      desk.bulb.material = on ? this.bulbOn : this.bulbOff;
      const pool = desk.pool.material;
      pool.opacity += ((on ? 0.5 * night : 0) - pool.opacity) * Math.min(1, dt * 5);
      desk.pool.visible = pool.opacity > 0.01;
    }
    for (const [id, t] of this.terminals) t.update(dt, d.terminals.get(id) ?? [], d.terminalBusy(id));
    const board = this.board.update(dt, thinking);
    this.boardMaterial.color.setScalar(mix(0.85, 1.1, night) * (0.8 + board * 0.45));

    this.updateManager(dt, d);
    for (const l of this.lights) {
      const zone = this.mats.level[l.zone];
      const dept = l.zone === 'research' || l.zone === 'dev' || l.zone === 'design' || l.zone === 'qa';
      l.light.visible = night > 0;
      l.light.intensity = l.night * night * (dept ? 0.25 + zone * 0.75 : 1);
    }
  }

  private updateManager(dt: number, d: Director): void {
    const look = MANAGER_LOOK[d.managerState];
    const color = new THREE.Color(look.color);
    const waiting = d.managerState === 'waiting_decision';
    // Sakin bir nabız: saniyede yaklaşık bir, sert yanıp sönme yok.
    const beat = waiting ? 0.5 + 0.5 * Math.sin(this.time * 5.2) : 1;
    const strength = d.managerState === 'idle' ? 0.35 : waiting ? 0.7 + beat * 1.5 : 1.1;
    this.lamp.emissive.lerp(color, Math.min(1, dt * 8));
    this.lamp.emissiveIntensity = strength * mix(1, 1.6, this.theme.t);
    this.halo.material.color.copy(color);
    this.halo.material.opacity = d.managerState === 'idle' ? 0 : waiting ? 0.35 + beat * 0.55 : 0.35;
    this.halo.scale.setScalar(waiting ? 1.1 + beat * 0.6 : 0.8);
    this.alertRing.visible = waiting;
    if (waiting) {
      const p = (this.time * 0.6) % 1;
      this.alertRing.scale.setScalar(0.6 + p * 2.4);
      this.alertRing.material.opacity = (1 - p) * 0.75;
    }
    this.alertLight.intensity = waiting ? mix(3, 14, this.theme.t) * (0.4 + beat * 0.6) : 0;
    this.status.update(
      d.session.active ? d.session.title : t('Açık oturum yok'), t(look.text),
      d.decision?.title ?? d.managerLabel, `#${color.getHexString()}`,
    );
  }

  // --- Mimari --------------------------------------------------------------

  private plane(rect: Rect, y: number, material: THREE.Material, tile = 0): THREE.Mesh {
    const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    if (tile) {
      const uv = g.attributes.uv, pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + (rect.x0 + rect.x1) / 2) / tile, -(pos.getZ(i) + (rect.z0 + rect.z1) / 2) / tile);
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set((rect.x0 + rect.x1) / 2, y, (rect.z0 + rect.z1) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private buildFloors(): void {
    const floor = (map: THREE.Texture, roughness = 0.7) => new THREE.MeshStandardMaterial({ map, roughness });
    const oak = floor(planks([214, 178, 134], 5));
    const walnut = floor(planks([142, 98, 66], 9, 0.18), 0.55);
    this.plane(BOUNDS, 0.002, floor(terrazzo(), 0.5), 3);
    this.plane(ZONES.manager.rect, 0.006, walnut, 3);
    for (const z of ['research', 'dev', 'design', 'qa'] as const) {
      this.plane(ZONES[z].rect, 0.006, oak, 3.4);
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
      const r = ZONES[z].rect;
      this.plane({ x0: r.x0 + 0.6, x1: r.x1 - 0.6, z0: r.z0 + 0.75, z1: r.z1 - 1.25 }, 0.012, mat);
      this.rugs.push({ mat, zone: z });
    }
    this.plane(ZONES.coffee.rect, 0.006, floor(tiles('#d9b79a', '#eee2d0', '#c9b39c'), 0.55), 1.5);
    this.plane(ZONES.tech.rect, 0.006, floor(techFloor(), 0.45), 1.25);
    this.plane(ZONES.library.rect, 0.006, walnut, 3);

    const rug = (rect: Rect, color: number, border: number) => {
      this.plane(rect, 0.011, new THREE.MeshStandardMaterial({ color: border, roughness: 1 }));
      this.plane({ x0: rect.x0 + 0.14, z0: rect.z0 + 0.14, x1: rect.x1 - 0.14, z1: rect.z1 - 0.14 }, 0.015, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    };
    rug({ x0: -14.5, z0: -9.2, x1: -10.4, z1: -5 }, 0x2f4a63, 0xd3b06a);
    rug({ x0: -14.7, z0: 5.9, x1: -10.8, z1: 9.4 }, 0xdca257, 0xf0e3c9);
    rug({ x0: 10.6, z0: 4.4, x1: 15.6, z1: 10.2 }, 0x7d3f35, 0xd6b06c);

    // Bölge adları zemine yazılı.
    const place: Record<ZoneId, [number, number, number]> = {
      manager: [-14, -4.55, 3], research: [-2.3, -4.6, 4.4], dev: [6, -4.6, 3.4], design: [-6.4, 4.9, 3.7],
      qa: [6, 4.9, 3.6], tech: [10.75, -1.15, 3.6], coffee: [-12.3, 10.3, 4.2], library: [12.4, 10.55, 5.2], lobby: [0, 8.1, 5.6],
    };
    for (const zone of Object.keys(place) as ZoneId[]) {
      const [x, z, w] = place[zone];
      const dark = zone === 'tech' || zone === 'manager' || zone === 'library';
      const mat = new THREE.MeshBasicMaterial({
        map: floorText(t(ZONES[zone].title), zone === 'lobby'), color: dark ? 0xf3ead9 : 0x4a4640, transparent: true, depthWrite: false,
      });
      const h = w / 8;
      const mesh = this.plane({ x0: x - w / 2, x1: x + w / 2, z0: z - h / 2, z1: z + h / 2 }, 0.02, mat);
      mesh.receiveShadow = false;
      this.labels.push({ mat, zone });
      const day = mat.color.clone(), night = new THREE.Color(dark ? 0xf3ead9 : 0xb9c4d6);
      this.theme.onChange((t) => mat.color.copy(day).lerp(night, t));
    }
  }

  private buildShell(b: Batch<StaticMat>): void {
    const e = BOUNDS;
    // Maket tabanı: taş plaka, ahşap kuşak, koyu ayak.
    b.box('matte', 0xe4ded2, 33.4, 0.34, 23.4, 0, -0.342, 0, 0.1);
    b.box('matte', 0xa9794c, 33.1, 0.26, 23.1, 0, -0.6, 0, 0.05);
    b.box('matte', 0x3c4147, 32.4, 0.3, 22.4, 0, -0.9, 0, 0.05);

    // Arka cepheler: alçak duvar + pencere.
    const facade = (axis: 'x' | 'z', at: number, from: number, to: number) => {
      const len = to - from, mid = (from + to) / 2;
      b.at(axis === 'x' ? mid : at, 0, axis === 'x' ? at : mid, axis === 'x' ? 0 : Math.PI / 2, () => {
        b.box('matte', 0xf0ebe1, len + 0.16, 0.5, 0.16, 0, 0, 0, 0.02);
        b.box('metal', 0xaab2b8, len + 0.16, 0.08, 0.16, 0, WALL_HEIGHT + 0.1, 0, 0.01);
        const n = Math.round(len / 2.15);
        for (let i = 0; i <= n; i++) b.box('metal', 0xaab2b8, 0.07, WALL_HEIGHT - 0.35, 0.1, -len / 2 + (i * len) / n, 0.47, 0, 0);
        this.pane(b, len, WALL_HEIGHT - 0.4, 0, 0.5, 0);
      });
    };
    facade('x', e.z0 - 0.09, e.x0, e.x1);
    facade('z', e.x0 - 0.09, e.z0, e.z1);

    // Ön kenarlar: görüşü kapatmayan alçak cam korkuluk; girişte açıklık.
    const rail = (axis: 'x' | 'z', at: number, from: number, to: number) => {
      const len = to - from, mid = (from + to) / 2;
      b.at(axis === 'x' ? mid : at, 0, axis === 'x' ? at : mid, axis === 'x' ? 0 : Math.PI / 2, () => {
        this.pane(b, len, 0.6, 0, 0.06, 0);
        b.box('metal', 0xaab2b8, len, 0.04, 0.06, 0, 0.66, 0, 0.01);
        b.box('metal', 0xaab2b8, len, 0.06, 0.08, 0, 0, 0, 0);
      });
    };
    rail('x', e.z1 + 0.08, e.x0, -1.4);
    rail('x', e.z1 + 0.08, 1.4, e.x1);
    rail('z', e.x1 + 0.08, e.z0, e.z1);
    for (const s of [-1, 1]) {
      b.box('metal', 0x6d7780, 0.12, 1.1, 0.12, s * 1.4, 0, e.z1 + 0.08, 0.02);
      b.box('led-lobby', 0xffffff, 0.13, 0.05, 0.13, s * 1.4, 1.1, e.z1 + 0.08, 0);
    }
    b.box('matte', 0x59636d, 2.2, 0.025, 1.1, 0, 0, 10.4, 0.01);

    // Teknik kanadın zemin şeritleri.
    for (const z of [-8.35, -2.05]) {
      b.box('led-tech', 0xffffff, 6.9, 0.012, 0.05, 12.25, 0.008, z, 0);
      b.box('matte', 0x20272f, 6.9, 0.008, 0.28, 12.25, 0.008, z, 0);
    }
  }

  private pane(b: Batch<StaticMat>, w: number, h: number, x: number, y: number, z: number): void {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 4.6, (uv.getY(i) * h) / 4.6);
    b.add('glass', 0xffffff, g, x, y + h / 2, z);
  }

  private buildGlass(b: Batch<StaticMat>): void {
    const H = WALL_HEIGHT;
    for (const wall of GLASS_WALLS) {
      // Yerel eksen: duvar boyunca +x.
      const place = (along: number, fn: () => void) =>
        (wall.axis === 'x' ? b.at(along, 0, wall.at, 0, fn) : b.at(wall.at, 0, along, -Math.PI / 2, fn));
      for (const [from, to] of wallSegments(wall)) {
        const len = to - from;
        if (len < 0.05) continue;
        place((from + to) / 2, () => {
          this.pane(b, len, H - 0.1, 0, 0.06, 0);
          b.box('metal', ALU, len, 0.07, 0.09, 0, 0, 0, 0);
          b.box('metal', ALU, len, 0.05, 0.08, 0, H - 0.05, 0, 0);
          b.box('edge', 0xffffff, len, 0.014, 0.03, 0, H, 0, 0);
          const n = Math.max(1, Math.round(len / 1.9));
          for (let i = 0; i <= n; i++) b.box('metal', ALU, 0.05, H, 0.07, -len / 2 + (i * len) / n, 0, 0, 0);
        });
      }
      for (const door of wall.doors) place(door.at, () => {
        for (const s of [-1, 1]) b.box('metal', 0x6d7780, 0.08, H, 0.12, (s * door.width) / 2, 0, 0, 0.01);
        b.box('metal', 0x6d7780, door.width, 0.1, 0.12, 0, H - 0.1, 0, 0.01);
        // Kenara kaymış kapı kanadı.
        b.at(door.width * 0.82, 0, 0.09, 0, () => {
          this.pane(b, door.width * 0.6, H - 0.25, 0, 0.05, 0);
          b.box('metal', 0x6d7780, 0.03, 0.5, 0.05, -door.width * 0.26, 0.85, 0, 0);
        });
      });
    }
    // Oda içi zemin LED'leri, kapılarda kesilir.
    for (const zone of Object.values(ZONES)) {
      if (zone.id === 'lobby') continue;
      const { x0, x1, z0, z1 } = zone.rect;
      const mat = `led-${zone.id}` as const;
      const strip = (axis: 'x' | 'z', at: number, from: number, to: number, inset: number) => {
        const doors = GLASS_WALLS.filter((w) => w.axis === axis && w.at === at).flatMap((w) => w.doors)
          .filter((d) => d.at > from && d.at < to);
        for (const [a, c] of wallSegments({ axis, at, from: from + 0.12, to: to - 0.12, doors })) {
          const mid = (a + c) / 2, len = c - a;
          if (axis === 'x') b.box(mat, 0xffffff, len, 0.02, 0.045, mid, 0.006, at + inset, 0);
          else b.box(mat, 0xffffff, 0.045, 0.02, len, at + inset, 0.006, mid, 0);
        }
      };
      strip('x', z0, x0, x1, 0.12);
      strip('x', z1, x0, x1, -0.12);
      strip('z', x0, z0, z1, 0.12);
      strip('z', x1, z0, z1, -0.12);
    }
  }

  // --- Canlı yüzeyler --------------------------------------------------------

  /** Tıklama için görünmez kutu. */
  private pickBox(pick: Pick, w: number, h: number, d: number, x: number, y: number, z: number): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    mesh.position.set(x, y + h / 2, z);
    mesh.visible = false;
    mesh.userData.pick = pick;
    this.group.add(mesh);
    this.picks.push(mesh);
  }

  private buildDesks(): void {
    const screen = new THREE.PlaneGeometry(0.62, 0.38);
    const bulb = new THREE.SphereGeometry(0.06, 12, 8);
    const pool = new THREE.PlaneGeometry(2.6, 2.2).rotateX(-Math.PI / 2);
    for (const f of FURNITURE) {
      if (f.kind !== 'desk' || !f.ref) continue;
      const s = new THREE.Mesh(screen, this.mats.screenOff);
      s.position.set(f.x, DESK_TOP + 0.31, f.z - 0.14 + 0.02);
      const l = new THREE.Mesh(bulb, this.bulbOff);
      l.position.set(f.x - 0.55, DESK_TOP + 0.33, f.z - 0.2);
      l.castShadow = true;
      const p = new THREE.Mesh(pool, new THREE.MeshBasicMaterial({
        map: this.mats.glow, color: 0xffb765, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      p.position.set(f.x - 0.3, DESK_TOP + 0.004, f.z);
      p.scale.set(0.55, 1, 0.33);
      p.renderOrder = 2;
      this.group.add(s, l, p);
      this.desks.set(f.ref, { dept: f.zone as Department, screen: s, bulb: l, pool: p });
      const r = footprint(f);
      this.pickBox({ type: 'desk', id: f.ref }, r.x1 - r.x0, 1.15, r.z1 - r.z0, f.x, 0, f.z);
    }
  }

  private buildTech(): void {
    for (const f of FURNITURE) {
      if (f.kind === 'bashDesk' && f.ref) {
        const t = new TerminalScreen();
        const mat = new THREE.MeshBasicMaterial({ map: t.texture });
        this.theme.onChange((n) => mat.color.setScalar(mix(1.05, 1.3, n)));
        const s = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.58), mat);
        s.position.set(f.x, DESK_TOP + 0.41, f.z - 0.16);
        this.group.add(s);
        this.terminals.set(f.ref, t);
        this.pickBox({ type: 'desk', id: f.ref }, f.w, 1.4, f.d, f.x, 0, f.z);
      }
      if (f.kind === 'analysisDesk') {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.18), this.boardMaterial);
        s.position.set(f.x - 0.62 + 0.03, 1.56, f.z);
        s.rotation.y = f.rot;
        this.group.add(s);
        this.pickBox({ type: 'desk', id: 'analysis' }, 0.9, 2.2, 2.4, f.x - 0.25, 0, f.z);
      }
    }
  }

  private buildManager(): void {
    const f = FURNITURE.find((x) => x.kind === 'execDesk')!;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), this.lamp);
    lamp.position.set(f.x + 1.05, 0.98, f.z + 0.25);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0xd9b25c, metalness: 0.7, roughness: 0.35 }));
    pole.position.set(lamp.position.x, 0.82, lamp.position.z);
    this.halo.position.copy(lamp.position);
    this.halo.renderOrder = 8;
    this.alertRing.position.set(-10.3, 0.03, -5.9);
    this.alertLight.position.set(f.x + 1, 1.7, f.z + 0.8);

    const screens = new THREE.MeshBasicMaterial({ map: this.mats.screenOn.research.map, color: 0xffffff });
    for (const [dx, rot] of [[0.4, Math.PI + 0.16], [-0.34, Math.PI - 0.16]]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.4), screens);
      s.position.set(f.x + dx, 1.06, f.z + 0.16);
      s.rotation.y = rot;
      s.translateZ(0.021);
      this.group.add(s);
    }

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.55), new THREE.MeshBasicMaterial({ map: this.status.texture }));
    wall.position.set(-12, 1.42, -10.86);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.65, 0.05), new THREE.MeshStandardMaterial({ color: 0x20262d, roughness: 0.4 }));
    frame.position.set(-12, 1.42, -10.89);
    this.group.add(lamp, pole, this.halo, this.alertRing, this.alertLight, wall, frame);
    this.pickBox({ type: 'desk', id: 'mgr-desk' }, f.w, 1.2, f.d, f.x, 0, f.z);
  }

  private buildLights(): void {
    const add = (zone: ZoneId, color: number, night: number, x: number, y: number, z: number, distance = 9) => {
      const light = new THREE.PointLight(color, 0, distance, 1.7);
      light.position.set(x, y, z);
      this.group.add(light);
      this.lights.push({ light, night, zone });
    };
    add('manager', 0xffc078, 13, -12.5, 2.4, -7.4);
    add('research', 0xffcf9a, 13, -4.25, 2.6, -7.6);
    add('dev', 0xffcf9a, 13, 4.25, 2.6, -7.6);
    add('design', 0xffcf9a, 12, -4.75, 2.6, 1.6);
    add('qa', 0xffcf9a, 12, 5, 2.6, 1.6);
    add('tech', 0x58c8ff, 18, 12.4, 2.8, -6.2, 11);
    add('coffee', 0xffa75c, 17, -12.6, 2.6, 3.8, 11);
    add('library', 0xffb468, 18, 12.8, 2.4, 6.6, 10);
  }
}

const ALU = 0xb9c0c6;
