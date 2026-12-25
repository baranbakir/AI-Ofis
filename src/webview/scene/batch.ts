import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Renkli ilkel şekilleri malzeme başına tek geometride toplar.
 * Yüzlerce mobilya parçası böylece birkaç çizim çağrısına iner.
 */
export class Batch<K extends string = string> {
  private parts = new Map<K, THREE.BufferGeometry[]>();
  private matrix = new THREE.Matrix4();

  /** `fn` içindeki parçaları (x, y, z) konumuna ve Y ekseni dönüşüne göre yerleştirir. */
  at(x: number, y: number, z: number, rotY: number, fn: () => void): void {
    const saved = this.matrix.clone();
    this.matrix.multiply(new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z));
    fn();
    this.matrix = saved;
  }

  /** Tabanı y'de olan kutu; `r` köşe yuvarlaklığı. */
  box(mat: K, color: number, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02, tilt = 0): void {
    const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    // İnce parçalarda yuvarlak köşe görünmez, yalnızca üçgen harcar.
    const g = radius > 0.004 && Math.min(w, h, d) > 0.035 ? new RoundedBoxGeometry(w, h, d, radius > 0.06 ? 3 : 1, radius) : new THREE.BoxGeometry(w, h, d);
    if (tilt) g.rotateX(tilt);
    this.add(mat, color, g, x, y + h / 2, z);
  }

  /** Tabanı y'de olan silindir ya da koni. */
  cyl(mat: K, color: number, top: number, bottom: number, h: number, x: number, y: number, z: number, segments = 16): void {
    this.add(mat, color, new THREE.CylinderGeometry(top, bottom, h, segments), x, y + h / 2, z);
  }

  ball(mat: K, color: number, r: number, x: number, y: number, z: number, detail = 1, sy = 1): void {
    this.add(mat, color, new THREE.IcosahedronGeometry(r, detail).scale(1, sy, 1), x, y, z);
  }

  add(mat: K, color: number, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.translate(x, y, z).applyMatrix4(this.matrix);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const list = this.parts.get(mat);
    if (list) list.push(g);
    else this.parts.set(mat, [g]);
  }

  geometry(mat: K): THREE.BufferGeometry | null {
    const list = this.parts.get(mat);
    return list ? mergeGeometries(list) : null;
  }

  build(materials: Record<K, THREE.Material>, shadows: (mat: K) => boolean = () => true): THREE.Group {
    const group = new THREE.Group();
    for (const mat of this.parts.keys()) {
      const mesh = new THREE.Mesh(this.geometry(mat)!, materials[mat]);
      mesh.castShadow = mesh.receiveShadow = shadows(mat);
      group.add(mesh);
    }
    return group;
  }
}
