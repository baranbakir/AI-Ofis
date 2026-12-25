import * as THREE from 'three';
import { Batch } from '../scene/batch.ts';

type M = 'matte';

function mesh(material: THREE.Material, fill: (b: Batch<M>) => void): THREE.Mesh {
  const b = new Batch<M>();
  fill(b);
  const m = new THREE.Mesh(b.geometry('matte')!, material);
  m.castShadow = true;
  return m;
}

const cache = new Map<string, THREE.BufferGeometry>();

/** Aynı prop tüm karakterlerde tek geometriyi paylaşır. */
function shared(key: string, material: THREE.Material, fill: (b: Batch<M>) => void): THREE.Mesh {
  const known = cache.get(key);
  if (known) {
    const m = new THREE.Mesh(known, material);
    m.castShadow = true;
    return m;
  }
  const m = mesh(material, fill);
  cache.set(key, m.geometry);
  return m;
}

export function mugProp(material: THREE.Material): THREE.Mesh {
  return shared('mug', material, (b) => {
    b.cyl('matte', 0xfff6e8, 0.05, 0.043, 0.11, 0, -0.05, 0, 12);
    b.cyl('matte', 0xd9672f, 0.0515, 0.049, 0.035, 0, -0.02, 0, 12);
    b.cyl('matte', 0x3f2416, 0.043, 0.043, 0.004, 0, 0.058, 0, 12);
    b.box('matte', 0xfff6e8, 0.02, 0.06, 0.045, 0.06, -0.03, 0, 0.008);
  });
}

export function closedBook(material: THREE.Material): THREE.Mesh {
  return shared('book', material, (b) => {
    b.box('matte', 0xa8483b, 0.055, 0.24, 0.19, 0, -0.12, 0, 0.006);
    b.box('matte', 0xf3ead6, 0.04, 0.22, 0.185, 0, -0.11, 0.008, 0);
    b.box('matte', 0xe7c15f, 0.058, 0.02, 0.192, 0, 0.05, -0.001, 0);
  });
}

export function openBook(material: THREE.Material): THREE.Mesh {
  return shared('open', material, (b) => {
    b.box('matte', 0x3f6e8c, 0.4, 0.012, 0.25, 0, -0.012, 0, 0);
    for (const s of [-1, 1]) b.at(s * 0.095, 0.008, 0, 0, () => b.box('matte', 0xfaf3e2, 0.185, 0.02, 0.23, 0, 0, 0, 0.006));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box('matte', 0xa99f8c, 0.13, 0.002, 0.012, s * 0.095, 0.029, -0.075 + i * 0.045, 0);
  });
}

export function clipboard(material: THREE.Material): THREE.Mesh {
  return shared('clip', material, (b) => {
    b.box('matte', 0x8a5a3a, 0.24, 0.31, 0.015, 0, -0.15, 0, 0.004);
    b.box('matte', 0xfaf8f2, 0.2, 0.26, 0.006, 0, -0.14, 0.01, 0);
    b.box('matte', 0x9aa4ad, 0.09, 0.03, 0.02, 0, 0.13, 0.005, 0);
    for (let i = 0; i < 4; i++) b.box('matte', i < 3 ? 0x3aa56a : 0xb9b4a8, 0.12, 0.014, 0.004, 0, -0.08 + i * 0.05, 0.014, 0);
  });
}
