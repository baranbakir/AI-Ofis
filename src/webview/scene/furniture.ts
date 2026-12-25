import type { Batch } from './batch.ts';
import type { Furniture, FurnitureKind } from './layout.ts';
import { ZONES } from './layout.ts';
import type { StaticMat } from './materials.ts';
import { random } from './textures.ts';

type B = Batch<StaticMat>;
type Builder = (b: B, f: Furniture) => void;

const OAK = 0xc89b66, WALNUT = 0x7a5237, DARK_WOOD = 0x5c3d29, ALU = 0xb9c0c6, STEEL = 0x59636d;
const CHARCOAL = 0x343b44, WHITE = 0xf1eee7, CREAM = 0xe9dfcd, LEAF = 0x4f8a57, LEAF_DARK = 0x3a6f49;
export const DESK_TOP = 0.68;

function legs(b: B, w: number, d: number, h: number, color = STEEL): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('metal', color, 0.05, h, 0.05, x * (w / 2 - 0.07), 0, z * (d / 2 - 0.07), 0);
}

function monitor(b: B, w: number, h: number, x: number, y: number, z: number, rot = 0): void {
  b.at(x, y, z, rot, () => {
    b.box('matte', 0x8d969e, 0.24, 0.015, 0.16, 0, 0, -0.02, 0);
    b.box('metal', ALU, 0.04, 0.16, 0.03, 0, 0, -0.05, 0);
    b.box('gloss', 0x20262d, w + 0.04, h + 0.04, 0.035, 0, 0.1, 0, 0.012);
  });
}

function keyboard(b: B, x: number, z: number, y = DESK_TOP): void {
  b.box('matte', 0xdfe3e6, 0.36, 0.02, 0.13, x, y, z, 0.008);
  b.box('matte', 0x444c55, 0.32, 0.012, 0.095, x, y + 0.015, z, 0);
  b.box('matte', 0xdfe3e6, 0.06, 0.025, 0.09, x + 0.27, y, z, 0.012);
}

function mug(b: B, color: number, x: number, y: number, z: number): void {
  b.cyl('gloss', color, 0.036, 0.032, 0.085, x, y, z, 10);
  b.cyl('matte', 0x3f2416, 0.03, 0.03, 0.004, x, y + 0.083, z, 10);
}

function foliage(b: B, seed: number, y: number, spread: number, count: number, size: number): void {
  const rnd = random(seed * 31 + 5);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd();
    const r = spread * (0.35 + rnd() * 0.65);
    b.ball('matte', rnd() < 0.5 ? LEAF : LEAF_DARK, size * (0.7 + rnd() * 0.5), Math.cos(a) * r, y + rnd() * spread * 1.5, Math.sin(a) * r, 0, 1.15);
  }
}

function books(b: B, seed: number, width: number, y: number, z: number, height: number): void {
  const rnd = random(seed);
  const colors = [0xa8483b, 0x3f6e8c, 0xd2a13f, 0x4c7a55, 0x7c5a86, 0xe3d6bd, 0x2f4858, 0xb9693f];
  let x = -width / 2 + 0.03;
  while (x < width / 2 - 0.06) {
    const w = 0.045 + rnd() * 0.045;
    if (rnd() < 0.86) b.box('matte', colors[Math.floor(rnd() * colors.length)], w - 0.006, height * (0.68 + rnd() * 0.28), 0.22 + rnd() * 0.06, x + w / 2, y, z, 0);
    x += w;
  }
}

function seatShell(b: B, color: number, w: number, d: number, h: number, back: number): void {
  // Koltuk ailesi: yerel +z ön taraf.
  b.box('matte', color, w, h, d, 0, 0.08, 0, 0.07);
  b.box('matte', color, w, back, 0.24, 0, 0.12, -d / 2 + 0.12, 0.09);
  for (const s of [-1, 1]) b.box('matte', color, 0.18, h + 0.18, d, s * (w / 2 - 0.09), 0.08, 0, 0.07);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('matte', DARK_WOOD, 0.06, 0.1, 0.06, x * (w / 2 - 0.12), 0, z * (d / 2 - 0.12), 0);
}

export const FURNITURE_BUILDERS: Record<FurnitureKind, Builder> = {
  desk(b, f) {
    const rnd = random(f.index * 13 + 3);
    b.box('matte', 0xd9b182, f.w, 0.05, f.d, 0, DESK_TOP - 0.05, 0, 0.018);
    legs(b, f.w, f.d, DESK_TOP - 0.05, 0x8d969e);
    b.box('matte', ZONES[f.zone].color, f.w, 0.26, 0.03, 0, DESK_TOP - 0.02, -f.d / 2 + 0.02, 0.012);
    b.box('matte', WHITE, 0.36, 0.46, 0.5, f.w / 2 - 0.26, 0.08, 0, 0.02);
    monitor(b, 0.62, 0.38, 0, DESK_TOP, -0.14);
    keyboard(b, -0.04, 0.17);
    if (rnd() < 0.6) mug(b, [0xe0617e, 0x3f86d8, 0xf1eee7, 0x2ba36f][f.index % 4], 0.5, DESK_TOP, 0.12);
    if (rnd() < 0.65) {
      b.box('matte', 0xfaf8f2, 0.2, 0.012, 0.27, -0.52, DESK_TOP, 0.12, 0);
      b.box('matte', 0xf3d37a, 0.09, 0.016, 0.09, -0.5, DESK_TOP, 0.14, 0);
    }
    // Masa lambası (ampulü masa başına ayrı mesh olarak eklenir).
    b.cyl('metal', STEEL, 0.06, 0.07, 0.02, -0.55, DESK_TOP, -0.2, 12);
    b.cyl('metal', STEEL, 0.011, 0.011, 0.3, -0.55, DESK_TOP, -0.2, 6);
  },
  chair(b, f) {
    const accent = f.zone === 'library' ? 0x8b5a3a : f.zone === 'tech' ? 0x3c4a58 : 0x4a545f;
    b.cyl('metal', STEEL, 0.03, 0.03, 0.3, 0, 0.05, 0, 8);
    b.cyl('metal', STEEL, 0.05, 0.24, 0.05, 0, 0.02, 0, 5);
    b.box('matte', accent, 0.42, 0.07, 0.4, 0, 0.34, 0, 0.03);
    b.box('matte', accent, 0.38, 0.4, 0.06, 0, 0.46, -0.2, 0.03);
  },
  execChair(b) {
    b.cyl('metal', STEEL, 0.035, 0.035, 0.3, 0, 0.05, 0, 8);
    b.cyl('metal', STEEL, 0.06, 0.28, 0.05, 0, 0.02, 0, 5);
    b.box('gloss', 0x3b2a22, 0.52, 0.09, 0.46, 0, 0.33, 0, 0.04);
    b.box('gloss', 0x3b2a22, 0.5, 0.72, 0.09, 0, 0.42, -0.25, 0.04);
    for (const s of [-1, 1]) b.box('gloss', 0x2d201a, 0.06, 0.05, 0.32, s * 0.27, 0.56, -0.02, 0.02);
  },
  guestChair(b) {
    b.box('matte', 0x55708a, 0.5, 0.1, 0.48, 0, 0.32, 0, 0.04);
    b.box('matte', 0x55708a, 0.5, 0.4, 0.08, 0, 0.4, -0.22, 0.04);
    legs(b, 0.5, 0.48, 0.33, DARK_WOOD);
  },
  stool(b) {
    b.cyl('metal', STEEL, 0.02, 0.02, 0.55, 0, 0.02, 0, 8);
    b.cyl('metal', STEEL, 0.16, 0.17, 0.02, 0, 0, 0, 16);
    b.cyl('matte', 0xb8683c, 0.17, 0.16, 0.05, 0, 0.54, 0, 16);
  },
  execDesk(b, f) {
    b.box('matte', WALNUT, f.w, 0.07, f.d, 0, 0.67, 0, 0.025);
    b.box('matte', DARK_WOOD, f.w - 0.16, 0.56, 0.06, 0, 0.1, -f.d / 2 + 0.12, 0.01);
    for (const s of [-1, 1]) b.box('matte', DARK_WOOD, 0.46, 0.67, f.d - 0.14, s * (f.w / 2 - 0.3), 0, 0, 0.02);
    b.box('metal', 0xd9b25c, f.w - 0.1, 0.02, 0.02, 0, 0.655, -f.d / 2 + 0.01, 0);
    monitor(b, 0.66, 0.4, -0.4, 0.74, -0.16, 0.16);
    monitor(b, 0.66, 0.4, 0.34, 0.74, -0.16, -0.16);
    keyboard(b, -0.05, 0.24, 0.74);
    mug(b, WHITE, 0.42, 0.74, 0.3);
    // Masa üstü isim kartı, ziyaretçiye dönük.
    b.box('metal', 0xd9b25c, 0.62, 0.13, 0.035, 0, 0.74, -f.d / 2 + 0.1, 0.01, 0.25);
    b.box('matte', 0xfaf8f2, 0.3, 0.02, 0.22, -0.95, 0.74, 0.2, 0);
  },
  bashDesk(b, f) {
    b.box('matte', 0x4a5663, f.w, 0.05, f.d, 0, DESK_TOP - 0.05, 0, 0.015);
    legs(b, f.w, f.d, DESK_TOP - 0.05, 0x2d353e);
    b.box('metal', 0xe08a2e, f.w, 0.02, 0.02, 0, DESK_TOP - 0.035, f.d / 2, 0);
    b.box('matte', CHARCOAL, 0.26, 0.48, 0.52, -f.w / 2 + 0.2, 0.03, 0, 0.02);
    monitor(b, 0.98, 0.58, 0, DESK_TOP, -0.18);
    b.box('matte', 0x20262d, 0.44, 0.025, 0.15, 0, DESK_TOP, 0.18, 0.01);
  },
  analysisDesk(b, f) {
    b.box('matte', 0x4a5663, f.w, 0.05, f.d, 0, DESK_TOP - 0.05, 0, 0.015);
    b.box('matte', CHARCOAL, f.w - 0.2, 0.6, 0.08, 0, 0.02, -0.1, 0.01);
    b.box('led-tech', 0xffffff, f.w, 0.018, 0.02, 0, DESK_TOP - 0.035, f.d / 2, 0);
    keyboard(b, 0, 0.12);
    b.box('gloss', 0x20262d, 0.3, 0.02, 0.22, -0.55, DESK_TOP, 0.08, 0.008);
    // Pano, masanın arkasındaki camın önünde.
    b.box('metal', 0x2a323b, 2.5, 1.28, 0.05, 0, 0.92, -0.62, 0.015);
    for (const s of [-1, 1]) b.box('metal', 0x2a323b, 0.05, 0.95, 0.05, s * 1.05, 0, -0.62, 0);
  },
  rack(b, f) {
    const h = 2.18;
    for (const s of [-1, 1]) b.box('metal', 0x262d36, 0.07, h, f.d, s * (f.w / 2 - 0.035), 0, 0, 0.01);
    b.box('metal', 0x262d36, f.w, 0.1, f.d, 0, 0, 0, 0.01);
    b.box('metal', 0x262d36, f.w, 0.08, f.d, 0, h - 0.08, 0, 0.01);
    b.box('matte', 0x171c22, f.w - 0.1, h - 0.1, 0.04, 0, 0.06, -f.d / 2 + 0.04, 0);
    for (let i = 0; i < 5; i++) b.box('matte', 0x39434e, f.w - 0.12, 0.012, f.d - 0.1, 0, 0.145 + i * 0.385, 0, 0);
    b.box('metal', 0x59636d, 0.2, 0.05, 0.6, 0, h, -0.1, 0); // kablo kanalı
  },
  cooling(b, f) {
    b.box('metal', 0xd5dade, f.w, 1.7, f.d, 0, 0, 0, 0.03);
    for (let i = 0; i < 7; i++) b.box('matte', 0x6d7780, f.w - 0.2, 0.04, 0.02, 0, 0.9 + i * 0.09, f.d / 2, 0);
    b.box('led-tech', 0xffffff, 0.3, 0.05, 0.02, 0, 0.7, f.d / 2, 0);
  },
  elevator(b, f) {
    b.box('metal', 0x5b6670, f.w, 2.1, f.d, 0, 0, 0, 0.03);
    b.box('gloss', 0x39434d, 0.92, 1.75, 0.03, 0, 0.04, f.d / 2, 0);
    b.box('metal', 0x8d98a2, 0.42, 1.7, 0.03, -0.22, 0.05, f.d / 2 + 0.01, 0);
    b.box('metal', 0x8d98a2, 0.42, 1.7, 0.03, 0.22, 0.05, f.d / 2 + 0.01, 0);
    b.box('led-tech', 0xffffff, 0.5, 0.05, 0.03, 0, 1.88, f.d / 2, 0);
  },
  shelf(b, f) {
    const h = 2;
    b.box('matte', DARK_WOOD, f.w, h, 0.04, 0, 0, -f.d / 2 + 0.03, 0);
    for (const s of [-1, 0, 1]) b.box('matte', WALNUT, 0.05, h, f.d, s * (f.w / 2 - 0.025), 0, 0, 0.008);
    for (let i = 0; i <= 5; i++) b.box('matte', WALNUT, f.w, 0.045, f.d, 0, i * 0.391, 0, 0.008);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      b.at(s * (f.w / 4 - 0.005), 0, 0, 0, () => books(b, f.index * 100 + i * 10 + s + 2, f.w / 2 - 0.08, i * 0.391 + 0.045, 0.02, 0.33));
    }
    b.box('warm', 0xffe2b0, f.w - 0.2, 0.025, 0.04, 0, h + 0.02, f.d / 2 - 0.05, 0);
  },
  readTable(b, f) {
    b.box('matte', WALNUT, f.w, 0.06, f.d, 0, DESK_TOP - 0.06, 0, 0.02);
    legs(b, f.w, f.d, DESK_TOP - 0.06, DARK_WOOD);
    // Bankacı lambası.
    b.cyl('metal', 0xc79a45, 0.09, 0.1, 0.025, 0, DESK_TOP, 0, 16);
    b.cyl('metal', 0xc79a45, 0.014, 0.014, 0.3, 0, DESK_TOP, 0, 8);
    b.cyl('warm', 0xf2cf8a, 0.09, 0.2, 0.13, 0, DESK_TOP + 0.27, 0, 20);
    b.box('matte', 0xa8483b, 0.24, 0.045, 0.17, -0.7, DESK_TOP, 0.05, 0.005);
    b.box('matte', 0x3f6e8c, 0.22, 0.04, 0.16, -0.69, DESK_TOP + 0.045, 0.05, 0.005);
  },
  counter(b, f) {
    b.box('matte', 0x6b4a35, f.w, 0.82, f.d - 0.1, 0, 0, -0.03, 0.015);
    b.box('gloss', CREAM, f.w + 0.06, 0.06, f.d, 0, 0.82, 0, 0.015);
    for (let i = 0; i < 5; i++) b.box('matte', 0x7d5840, f.w / 5 - 0.05, 0.68, 0.02, -f.w / 2 + (i + 0.5) * (f.w / 5), 0.08, f.d / 2 - 0.08, 0);
    // Espresso makinesi: yerel x = 0.8 (dünya z ≈ 1.5).
    b.at(0.8, 0.88, -0.05, 0, () => {
      b.box('gloss', 0xb8392f, 0.78, 0.2, 0.44, 0, 0.34, 0, 0.04);
      b.box('metal', ALU, 0.74, 0.36, 0.16, 0, 0, -0.13, 0.01);
      b.box('metal', ALU, 0.78, 0.05, 0.44, 0, 0, 0, 0.01);
      b.box('metal', 0x8d969e, 0.7, 0.03, 0.36, 0, 0.54, 0, 0.01);
      for (const x of [-0.18, 0.18]) {
        b.cyl('metal', STEEL, 0.045, 0.045, 0.08, x, 0.27, 0.08, 12);
        b.box('matte', 0x2b1c14, 0.03, 0.03, 0.18, x, 0.28, 0.2, 0.01);
        mug(b, WHITE, x, 0.05, 0.08);
      }
      for (let i = 0; i < 4; i++) mug(b, [WHITE, 0xe0a33c, 0x3f86d8, WHITE][i], -0.24 + i * 0.16, 0.57, 0);
    });
    b.cyl('gloss', 0x39434d, 0.09, 0.1, 0.3, -0.35, 0.88, -0.1, 14); // değirmen
    b.cyl('glass', 0xffffff, 0.11, 0.07, 0.18, -0.35, 1.18, -0.1, 14);
    for (let i = 0; i < 3; i++) mug(b, [0x2ba36f, WHITE, 0xe0617e][i], -0.85 - i * 0.13, 0.88, 0.1);
    b.box('matte', 0xd8b384, 0.4, 0.03, 0.26, -1.5, 0.88, 0, 0.01);
    for (let i = 0; i < 3; i++) b.ball('matte', 0xc98a45, 0.06, -1.62 + i * 0.12, 0.94, 0, 1, 0.7);
  },
  fridge(b, f) {
    b.box('gloss', 0xdfe6e4, f.w, 1.75, f.d, 0, 0, 0, 0.05);
    b.box('matte', 0x9fa9a8, f.w - 0.06, 0.012, 0.01, 0, 1.15, f.d / 2, 0);
    for (const y of [0.7, 1.25]) b.box('metal', ALU, 0.03, 0.3, 0.04, -f.w / 2 + 0.1, y, f.d / 2 + 0.02, 0.01);
  },
  bistro(b, f) {
    b.cyl('metal', STEEL, 0.03, 0.03, 0.82, 0, 0.02, 0, 8);
    b.cyl('metal', STEEL, 0.22, 0.24, 0.025, 0, 0, 0, 20);
    b.cyl('matte', OAK, 0.4, 0.4, 0.045, 0, 0.84, 0, 24);
    if (f.index % 2 === 0) mug(b, 0xe0a33c, 0.05, 0.885, 0.2);
    b.cyl('matte', WHITE, 0.04, 0.05, 0.1, 0, 0.885, 0, 10);
    b.ball('matte', LEAF, 0.07, 0, 1.02, 0, 0);
  },
  sofa(b, f) {
    seatShell(b, 0x4f7f86, f.w, f.d, 0.28, 0.66);
    for (const s of [-1, 1]) b.box('matte', 0x5c919a, f.w / 2 - 0.22, 0.12, f.d - 0.32, s * (f.w / 4 - 0.09), 0.3, 0.1, 0.05);
    b.box('matte', 0xe7b04e, 0.36, 0.34, 0.12, -f.w / 2 + 0.42, 0.42, -0.12, 0.05, -0.3);
  },
  armchair(b, f) {
    seatShell(b, 0xc9713f, f.w, f.d, 0.28, 0.6);
    b.box('matte', 0xd98452, f.w - 0.36, 0.12, f.d - 0.28, 0, 0.3, 0.1, 0.05);
  },
  coffeeTable(b, f) {
    b.box('matte', OAK, f.w, 0.05, f.d, 0, 0.32, 0, 0.02);
    legs(b, f.w, f.d, 0.32, DARK_WOOD);
    b.box('matte', 0xe0617e, 0.24, 0.02, 0.3, -0.35, 0.37, 0.05, 0);
    b.box('matte', 0xf4efe4, 0.24, 0.02, 0.3, -0.31, 0.39, 0.02, 0);
    mug(b, WHITE, 0.3, 0.37, 0.12);
  },
  plant(b, f) {
    b.cyl('matte', 0xe7e0d3, 0.17, 0.13, 0.26, 0, 0, 0, 14);
    foliage(b, f.index + 40, 0.36, 0.17, 9, 0.12);
  },
  bigPlant(b, f) {
    b.cyl('matte', f.index % 2 ? 0xc9713f : 0x4b5661, 0.27, 0.2, 0.42, 0, 0, 0, 16);
    b.cyl('matte', 0x6b4a35, 0.03, 0.045, 0.6, 0, 0.4, 0, 7);
    foliage(b, f.index + 3, 0.86, 0.36, 15, 0.2);
  },
  cabinet(b, f) {
    b.box('matte', WALNUT, f.w, 0.8, f.d, 0, 0, 0, 0.015);
    for (const s of [-1, 0, 1]) {
      b.box('matte', 0x8a6043, f.w / 3 - 0.05, 0.66, 0.02, s * (f.w / 3), 0.07, f.d / 2, 0);
      b.box('metal', 0xd9b25c, 0.12, 0.02, 0.03, s * (f.w / 3), 0.56, f.d / 2 + 0.02, 0);
    }
    b.at(-0.6, 0.8, 0, 0, () => books(b, 77, 0.7, 0, 0, 0.3));
    b.cyl('metal', 0xd9b25c, 0.05, 0.08, 0.05, 0.35, 0.8, 0, 12); // kupa ödülü
    b.cyl('metal', 0xd9b25c, 0.1, 0.03, 0.18, 0.35, 0.85, 0, 12);
    b.cyl('metal', STEEL, 0.07, 0.08, 0.02, 0.8, 0.8, 0, 12);
    b.cyl('metal', STEEL, 0.012, 0.012, 0.28, 0.8, 0.8, 0, 6);
    b.cyl('warm', 0xf2cf8a, 0.09, 0.16, 0.18, 0.8, 1.05, 0, 18);
  },
  reception(b, f) {
    b.box('matte', WHITE, f.w, 0.86, 0.3, 0, 0, f.d / 2 - 0.15, 0.03);
    b.box('matte', OAK, f.w + 0.08, 0.05, 0.4, 0, 0.86, f.d / 2 - 0.17, 0.02);
    b.box('matte', OAK, f.w, 0.05, f.d - 0.3, 0, 0.62, -0.15, 0.015);
    for (const s of [-1, 1]) b.box('matte', WHITE, 0.08, 0.62, f.d - 0.1, s * (f.w / 2 - 0.04), 0, -0.05, 0.02);
    b.box('led-lobby', 0xffffff, f.w - 0.1, 0.02, 0.02, 0, 0.1, f.d / 2 + 0.01, 0);
    monitor(b, 0.5, 0.32, -0.5, 0.67, 0, Math.PI);
    b.cyl('matte', 0xe7e0d3, 0.07, 0.06, 0.12, 0.95, 0.91, f.d / 2 - 0.17, 12);
    b.ball('matte', LEAF, 0.13, 0.95, 1.12, f.d / 2 - 0.17, 0);
  },
  bench(b, f) {
    b.box('matte', OAK, f.w, 0.08, f.d, 0, 0.34, 0, 0.03);
    b.box('matte', 0x55708a, f.w - 0.1, 0.09, f.d - 0.08, 0, 0.41, 0, 0.04);
    legs(b, f.w - 0.2, f.d, 0.34);
  },
  water(b) {
    b.box('matte', WHITE, 0.34, 0.85, 0.34, 0, 0, 0, 0.03);
    b.cyl('gloss', 0x9fd0e6, 0.13, 0.13, 0.32, 0, 0.88, 0, 16);
  },
};
