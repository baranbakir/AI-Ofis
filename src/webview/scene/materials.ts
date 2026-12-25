import * as THREE from 'three';
import type { Department } from '../../shared/events.ts';
import { DEPARTMENTS, ZONES, type ZoneId } from './layout.ts';
import { glassStreaks, radialGlow, screenContent } from './textures.ts';
import { mix, type Theme } from './theme.ts';

export type StaticMat = 'matte' | 'metal' | 'gloss' | 'glass' | 'warm' | 'edge' | `led-${ZoneId}`;

/** Sahnede paylaşılan malzemeler. Gece/gündüz değişimi buradan yönetilir. */
export class Materials {
  readonly matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  readonly metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.7 });
  readonly gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.1 });
  readonly glass = new THREE.MeshStandardMaterial({
    color: 0xcfe6ea, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.34, alphaMap: glassStreaks(),
    depthWrite: false, side: THREE.DoubleSide,
  });
  /** Gece yanan abajur ve lambalar. */
  readonly warm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffa64d });
  /** Cam üst rayındaki ince LED. */
  readonly edge = new THREE.MeshBasicMaterial();
  readonly led: Record<ZoneId, THREE.MeshBasicMaterial>;
  readonly screenOff = new THREE.MeshStandardMaterial({ color: 0x1c232b, roughness: 0.22, metalness: 0.2 });
  readonly screenOn: Record<Department, THREE.MeshBasicMaterial>;
  readonly glow = radialGlow();
  /** Bölge LED parlaklığı: 0 sakin, 1 aktif. */
  readonly level: Record<ZoneId, number>;
  private night = 0;

  constructor(theme: Theme) {
    const zones = Object.keys(ZONES) as ZoneId[];
    this.led = Object.fromEntries(zones.map((z) => [z, new THREE.MeshBasicMaterial()])) as Record<ZoneId, THREE.MeshBasicMaterial>;
    this.level = Object.fromEntries(zones.map((z) => [z, 0])) as Record<ZoneId, number>;
    this.screenOn = Object.fromEntries(DEPARTMENTS.map((d) => [d, new THREE.MeshBasicMaterial({ map: screenContent(d) })])) as Record<Department, THREE.MeshBasicMaterial>;
    theme.onChange((t) => {
      this.night = t;
      this.warm.emissiveIntensity = mix(0.05, 2.4, t);
      this.edge.color.setRGB(mix(0.72, 0.5, t), mix(0.78, 1.15, t), mix(0.8, 1.5, t));
      this.glass.opacity = mix(0.36, 0.3, t);
      this.glass.color.set(0xcfe6ea).lerp(new THREE.Color(0x7fa6d8), t);
      for (const m of Object.values(this.screenOn)) m.color.setScalar(mix(1, 1.25, t));
    });
  }

  get static(): Record<StaticMat, THREE.Material> {
    const out = { matte: this.matte, metal: this.metal, gloss: this.gloss, glass: this.glass, warm: this.warm, edge: this.edge } as Record<string, THREE.Material>;
    for (const [zone, m] of Object.entries(this.led)) out[`led-${zone}`] = m;
    return out as Record<StaticMat, THREE.Material>;
  }

  update(dt: number, active: (zone: ZoneId) => number): void {
    const k = 1 - Math.exp(-dt * 3);
    const base = new THREE.Color(), on = new THREE.Color();
    for (const zone of Object.keys(this.led) as ZoneId[]) {
      this.level[zone] += (active(zone) - this.level[zone]) * k;
      const v = this.level[zone];
      base.set(0x9aa4ab).multiplyScalar(mix(1, 0.22, this.night));
      on.set(ZONES[zone].color).multiplyScalar(mix(1.1, 2.6, this.night));
      this.led[zone].color.copy(base).lerp(on, v);
    }
    for (const m of Object.values(this.screenOn)) m.map!.offset.y -= dt * 0.045;
    this.screenOn.design.map!.offset.y += dt * 0.03;
  }
}
