import * as THREE from 'three';
import type { Point } from '../scene/layout.ts';
import type { Actor } from '../simulation/actor.ts';

const TRAIL = 22;
const STEAM = 14;

interface Packet { mesh: THREE.InstancedMesh; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; curve: THREE.QuadraticBezierCurve3; t: number; duration: number; size: number }
interface Orb { root: THREE.Group; dots: THREE.Group; core: THREE.Mesh; halo: THREE.Sprite; level: number }

/** Kısa ömürlü ve havada duran efektler: veri paketi, düşünce küresi, buhar, halkalar. */
export class Effects {
  readonly group = new THREE.Group();
  private packets: Packet[] = [];
  private rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; size: number }[] = [];
  private orbs = new Map<string, Orb>();
  private steam: { sprite: THREE.Sprite; age: number; x: number }[] = [];
  private glow: THREE.Texture;
  private time = 0;
  private dot = new THREE.IcosahedronGeometry(1, 2);
  private ringGeometry = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
  private coreMaterial = new THREE.MeshBasicMaterial({ color: 0xc9b6ff, transparent: true, opacity: 0.92 });
  private dotMaterial = new THREE.MeshBasicMaterial({ color: 0x8f6bff });
  private matrix = new THREE.Matrix4();
  private night = 0;

  constructor(glow: THREE.Texture, steamAt: THREE.Vector3) {
    this.glow = glow;
    for (let i = 0; i < STEAM; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, depthWrite: false }));
      sprite.position.copy(steamAt);
      sprite.renderOrder = 6;
      this.group.add(sprite);
      this.steam.push({ sprite, age: i / STEAM, x: i });
    }
    this.steamAt = steamAt;
  }
  private steamAt: THREE.Vector3;

  setNight(t: number): void {
    this.night = t;
    this.coreMaterial.color.set(0xa98bff).multiplyScalar(1 + t * 0.9);
    this.dotMaterial.color.set(0x7a55f0).multiplyScalar(1 + t * 1.6);
  }

  /** Görev paketi (kalın, camgöbeği) ya da onay sinyali (ince, yeşil). */
  packet(kind: 'task' | 'confirm', from: Point, to: Point): void {
    const task = kind === 'task';
    const a = new THREE.Vector3(from.x, 1.15, from.z), c = new THREE.Vector3(to.x, 0.95, to.z);
    const span = a.distanceTo(c);
    const mid = a.clone().lerp(c, 0.5);
    mid.y += (task ? 2.6 : 1.7) + span * 0.16;
    const color = new THREE.Color(task ? 0x0fa8e0 : 0x1fb866).multiplyScalar(1 + this.night * 1.8);
    const mesh = new THREE.InstancedMesh(this.dot, new THREE.MeshBasicMaterial({ color }), TRAIL);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    const ring = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    ring.position.set(to.x, 0.04, to.z);
    ring.visible = false;
    this.group.add(mesh, ring);
    this.packets.push({ mesh, ring, curve: new THREE.QuadraticBezierCurve3(a, mid, c), t: 0, duration: 0.9 + span * 0.045, size: task ? 0.13 : 0.06 });
  }

  pulse(at: THREE.Vector3, color: number, size = 1): void {
    const mesh = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    mesh.position.set(at.x, 0.05, at.z + 0.5);
    this.group.add(mesh);
    this.rings.push({ mesh, t: 0, size });
  }

  update(dt: number, actors: Iterable<Actor>, camera: THREE.Camera): void {
    this.time += dt;
    this.updatePackets(dt);
    this.rings = this.rings.filter((r) => {
      r.t += dt / 0.9;
      r.mesh.scale.setScalar(0.2 + r.t * r.size);
      r.mesh.material.opacity = Math.max(0, 1 - r.t) * 0.8;
      if (r.t < 1) return true;
      r.mesh.removeFromParent();
      r.mesh.material.dispose();
      return false;
    });
    this.updateOrbs(dt, actors, camera);
    for (const s of this.steam) {
      s.age = (s.age + dt / 2.6) % 1;
      const side = s.x % 2 ? 1 : -1;
      s.sprite.position.set(
        this.steamAt.x + Math.sin(this.time * 1.2 + s.x) * 0.06 * s.age,
        this.steamAt.y + s.age * 0.85,
        this.steamAt.z + side * 0.18 + Math.cos(this.time + s.x * 2) * 0.07 * s.age,
      );
      s.sprite.scale.setScalar(0.16 + s.age * 0.36);
      s.sprite.material.opacity = Math.sin(s.age * Math.PI) * (0.5 - this.night * 0.22);
    }
  }

  clear(): void {
    for (const p of this.packets) this.drop(p);
    this.packets = [];
  }

  private updatePackets(dt: number): void {
    const p = new THREE.Vector3();
    this.packets = this.packets.filter((k) => {
      k.t += dt / k.duration;
      for (let i = 0; i < TRAIL; i++) {
        const u = k.t - i * 0.012;
        const alive = u > 0 && u < 1;
        if (alive) k.curve.getPoint(u, p);
        const s = alive ? k.size * (i === 0 ? 1 : 0.75 * (1 - i / TRAIL)) : 0;
        this.matrix.makeScale(s, s, s).setPosition(p);
        k.mesh.setMatrixAt(i, this.matrix);
      }
      k.mesh.instanceMatrix.needsUpdate = true;
      if (k.t >= 1) {
        const r = (k.t - 1) * k.duration / 0.7;
        k.ring.visible = true;
        k.ring.scale.setScalar(0.2 + r * (k.size * 9));
        k.ring.material.opacity = Math.max(0, 1 - r);
        if (r >= 1) { this.drop(k); return false; }
      }
      return true;
    });
  }

  private drop(k: Packet): void {
    k.mesh.removeFromParent();
    k.ring.removeFromParent();
    (k.mesh.material as THREE.Material).dispose();
    k.ring.material.dispose();
    k.mesh.dispose();
  }

  private updateOrbs(dt: number, actors: Iterable<Actor>, camera: THREE.Camera): void {
    const live = new Set<string>();
    for (const a of actors) {
      live.add(a.id);
      let orb = this.orbs.get(a.id);
      const on = a.thinking && a.presence >= 1;
      if (!orb) {
        if (!on) continue;
        orb = this.makeOrb();
        this.orbs.set(a.id, orb);
      }
      orb.level += ((on ? 1 : 0) - orb.level) * (1 - Math.exp(-dt * 6));
      orb.root.visible = orb.level > 0.02;
      if (!orb.root.visible) continue;
      const height = (a.seat > 0 ? a.seat + 0.08 : 0.44) + 1.18 + (a.kind === 'manager' ? 0.1 : 0);
      orb.root.position.set(a.x, height + Math.sin(this.time * 2) * 0.03, a.z);
      orb.root.quaternion.copy(camera.quaternion);
      orb.root.scale.setScalar(orb.level);
      const beat = 0.5 + 0.5 * Math.sin(this.time * 2.6);
      orb.core.scale.setScalar(0.1 + beat * 0.018);
      orb.halo.scale.setScalar(0.72 + beat * 0.14);
      (orb.halo.material as THREE.SpriteMaterial).opacity = 0.5 + beat * 0.25;
      orb.dots.children.forEach((d, i) => {
        const w = this.time * 2.1 + (i / 6) * Math.PI * 2;
        d.position.set(Math.cos(w) * 0.24, Math.sin(w) * 0.24, 0);
        d.scale.setScalar(0.022 + 0.018 * (0.5 + 0.5 * Math.sin(w * 1 + this.time)));
      });
    }
    for (const [id, orb] of this.orbs) if (!live.has(id)) { orb.root.removeFromParent(); this.orbs.delete(id); }
  }

  private makeOrb(): Orb {
    const root = new THREE.Group(), dots = new THREE.Group();
    const core = new THREE.Mesh(this.dot, this.coreMaterial);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0x9f7dff, transparent: true, depthWrite: false }));
    for (let i = 0; i < 6; i++) dots.add(new THREE.Mesh(this.dot, this.dotMaterial));
    root.add(halo, core, dots);
    root.traverse((o) => { o.renderOrder = 9; });
    this.group.add(root);
    return { root, dots, core, halo, level: 0 };
  }
}
