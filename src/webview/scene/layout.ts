/**
 * Ofisin tek doğruluk kaynağı: odalar, duvarlar, kapılar, mobilya ayak izleri ve durak noktaları.
 * Hem 3D mimari hem yol bulma ızgarası buradan üretilir. Three.js'e bağımlı değildir.
 *
 * Eksenler: x sağa, z öne (izometrik kameraya) doğru. Yön açısı 0 iken +z'ye bakılır.
 */
import type { Department } from '../../shared/events.ts';
import type { Text } from '../../shared/i18n.ts';

export type ZoneId = 'manager' | Department | 'tech' | 'coffee' | 'library' | 'lobby';
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Point { x: number; z: number }

export const BOUNDS: Rect = { x0: -16, z0: -11, x1: 16, z1: 11 };
export const WALL_HEIGHT = 2.3;
export const SERVER_RACKS = 4;
export const SLOTS_PER_RACK = 5;

export interface Zone { id: ZoneId; title: Text; rect: Rect; color: number }

export const ZONES: Record<ZoneId, Zone> = {
  manager: { id: 'manager', title: 'MÜDÜR', rect: { x0: -16, z0: -11, x1: -8.5, z1: -4 }, color: 0xe0a33c },
  research: { id: 'research', title: 'ARAŞTIRMA & PLANLAMA', rect: { x0: -8.5, z0: -11, x1: 0, z1: -4 }, color: 0x3f86d8 },
  dev: { id: 'dev', title: 'GELİŞTİRME', rect: { x0: 0, z0: -11, x1: 8.5, z1: -4 }, color: 0x2ba36f },
  design: { id: 'design', title: 'TASARIM & İÇERİK', rect: { x0: -8.5, z0: -1.5, x1: -1, z1: 5.5 }, color: 0xe0617e },
  qa: { id: 'qa', title: 'QA & DENETİM', rect: { x0: 1, z0: -1.5, x1: 8.5, z1: 5.5 }, color: 0x8a6bd6 },
  tech: { id: 'tech', title: 'TEKNİK DEPARTMAN', rect: { x0: 8.5, z0: -11, x1: 16, z1: 2 }, color: 0x27c0d8 },
  coffee: { id: 'coffee', title: 'KAHVE MOLASI', rect: { x0: -16, z0: -1.5, x1: -8.5, z1: 11 }, color: 0xd98a4e },
  library: { id: 'library', title: 'KÜTÜPHANE & ARŞİV', rect: { x0: 8.5, z0: 2, x1: 16, z1: 11 }, color: 0xc98f3a },
  lobby: { id: 'lobby', title: 'AI OFİS', rect: { x0: -8.5, z0: 5.5, x1: 8.5, z1: 11 }, color: 0x8d9aa8 },
};

export const DEPARTMENTS: readonly Department[] = ['research', 'dev', 'design', 'qa'];

export const DEPARTMENT_NAMES: Record<Department, Text> = {
  research: 'Araştırma', dev: 'Geliştirme', design: 'Tasarım', qa: 'QA',
};

export interface Door { at: number; width: number }
/** axis 'x': x boyunca uzanır, `at` sabit z değeridir. axis 'z': z boyunca uzanır, `at` sabit x. */
export interface Wall { axis: 'x' | 'z'; at: number; from: number; to: number; doors: Door[] }

export const GLASS_WALLS: Wall[] = [
  { axis: 'z', at: -8.5, from: -11, to: -4, doors: [] },
  { axis: 'x', at: -4, from: -16, to: -8.5, doors: [{ at: -10.4, width: 1.6 }] },
  { axis: 'z', at: 0, from: -11, to: -4, doors: [] },
  { axis: 'x', at: -4, from: -8.5, to: 0, doors: [{ at: -5.5, width: 1.6 }] },
  { axis: 'x', at: -4, from: 0, to: 8.5, doors: [{ at: 3, width: 1.6 }] },
  { axis: 'x', at: -1.5, from: -8.5, to: -1, doors: [{ at: -3.6, width: 1.6 }] },
  { axis: 'x', at: 5.5, from: -8.5, to: -1, doors: [{ at: -3.6, width: 1.6 }] },
  { axis: 'z', at: -1, from: -1.5, to: 5.5, doors: [] },
  { axis: 'x', at: -1.5, from: 1, to: 8.5, doors: [{ at: 2.7, width: 1.6 }] },
  { axis: 'x', at: 5.5, from: 1, to: 8.5, doors: [{ at: 2.7, width: 1.6 }] },
  { axis: 'z', at: 1, from: -1.5, to: 5.5, doors: [] },
  { axis: 'z', at: 8.5, from: -11, to: 2, doors: [{ at: -2.75, width: 1.7 }] },
  { axis: 'x', at: 2, from: 8.5, to: 16, doors: [{ at: 10.1, width: 1.7 }] },
  { axis: 'z', at: 8.5, from: 2, to: 11, doors: [{ at: 8.2, width: 1.7 }] },
  { axis: 'x', at: -1.5, from: -16, to: -8.5, doors: [{ at: -11.4, width: 2 }] },
  { axis: 'z', at: -8.5, from: -1.5, to: 11, doors: [{ at: 8.2, width: 1.7 }] },
];

export type FurnitureKind =
  | 'desk' | 'execDesk' | 'bashDesk' | 'analysisDesk' | 'chair' | 'execChair' | 'guestChair' | 'stool'
  | 'rack' | 'cooling' | 'elevator' | 'shelf' | 'readTable' | 'counter' | 'fridge' | 'bistro'
  | 'sofa' | 'armchair' | 'coffeeTable' | 'plant' | 'bigPlant' | 'cabinet' | 'reception' | 'bench' | 'water';

export interface Furniture {
  kind: FurnitureKind;
  x: number; z: number;
  /** Radyan; yalnızca 90° katları (ayak izi eksenlere hizalı kalsın diye). */
  rot: number;
  w: number; d: number;
  zone: ZoneId;
  /** Bağlı durak ya da sıra numarası. */
  ref?: string;
  index: number;
}

export type SpotKind =
  | 'desk' | 'managerDesk' | 'managerBoard' | 'managerFront' | 'bash' | 'analysis' | 'rack'
  | 'machine' | 'coffeeSeat' | 'coffeeStand' | 'shelf' | 'read' | 'review' | 'overflow' | 'entrance' | 'service';

export interface Spot extends Point {
  id: string;
  kind: SpotKind;
  zone: ZoneId;
  facing: number;
  /** Yürünebilir en yakın nokta; oturma/durma konumuna buradan geçilir. */
  approach: Point;
  /** 0: ayakta. Aksi halde oturma yüksekliği (m). */
  seat: number;
}

const HALF = Math.PI / 2;
export const FURNITURE: Furniture[] = [];
export const SPOTS = new Map<string, Spot>();

function furnish(kind: FurnitureKind, zone: ZoneId, x: number, z: number, w: number, d: number, rot = 0, ref?: string): Furniture {
  const item: Furniture = { kind, zone, x, z, w, d, rot, ref, index: FURNITURE.filter((f) => f.kind === kind).length };
  FURNITURE.push(item);
  return item;
}

function spot(id: string, kind: SpotKind, zone: ZoneId, x: number, z: number, facing: number, seat = 0, approach: Point = { x, z }): void {
  SPOTS.set(id, { id, kind, zone, x, z, facing, seat, approach });
}

/** Yerel (dx, dz) ofsetini mobilyanın dönüşüne göre dünyaya taşır. */
function offset(f: Point & { rot: number }, dx: number, dz: number): Point {
  const c = Math.cos(f.rot), s = Math.sin(f.rot);
  return { x: f.x + dx * c + dz * s, z: f.z - dx * s + dz * c };
}

/** Kullanıcısı yerel +z tarafında oturan masa, sandalye ve oturma durağı. */
function workstation(kind: FurnitureKind, chair: FurnitureKind, spotId: string, spotKind: SpotKind, zone: ZoneId,
  x: number, z: number, w: number, d: number, rot = 0): void {
  const desk = furnish(kind, zone, x, z, w, d, rot, spotId);
  const seat = offset(desk, 0, d / 2 + 0.34);
  furnish(chair, zone, seat.x, seat.z, 0.56, 0.56, rot + Math.PI, spotId);
  spot(spotId, spotKind, zone, seat.x, seat.z, rot + Math.PI, 0.42, offset(desk, 0, d / 2 + 1.1));
}

// --- Müdür odası: masa kameraya dönük, planlama ekranı arka duvarda.
workstation('execDesk', 'execChair', 'mgr-desk', 'managerDesk', 'manager', -12.5, -7.2, 2.6, 1.05, Math.PI);
spot('mgr-board', 'managerBoard', 'manager', -14.3, -9.9, 1.9);
spot('mgr-front', 'managerFront', 'manager', -10.3, -5.9, 0.5);
furnish('guestChair', 'manager', -13.3, -5.7, 0.6, 0.6, Math.PI);
furnish('guestChair', 'manager', -12.0, -5.7, 0.6, 0.6, Math.PI);
furnish('cabinet', 'manager', -15.6, -7.4, 2.2, 0.5, HALF);
furnish('bigPlant', 'manager', -15.4, -4.8, 0.7, 0.7);
furnish('bigPlant', 'manager', -9.2, -10.3, 0.7, 0.7);

// --- Departman masaları.
const DESK_COLUMNS: Record<Department, number[]> = {
  research: [-6.9, -4.25, -1.6], dev: [1.6, 4.25, 6.9], design: [-7.2, -4.75, -2.3], qa: [4.9, 7.25],
};
for (const dept of DEPARTMENTS) {
  const top = ZONES[dept].rect.z0;
  [1.5, 4.15].forEach((row, r) => DESK_COLUMNS[dept].forEach((x, c) => {
    workstation('desk', 'chair', `${dept}-${r * DESK_COLUMNS[dept].length + c + 1}`, 'desk', dept, x, top + row, 1.5, 0.75);
  }));
}
furnish('plant', 'research', -8.05, -4.45, 0.45, 0.45);
furnish('plant', 'dev', 8.05, -4.45, 0.45, 0.45);
furnish('plant', 'design', -8.05, 5.05, 0.45, 0.45);
furnish('plant', 'qa', 8.05, 5.05, 0.45, 0.45);
for (const [i, z] of [0.7, 2, 3.3].entries()) spot(`review-${i + 1}`, 'review', 'qa', 2.35, z, -HALF);

// --- Teknik kanat.
for (let i = 0; i < SERVER_RACKS; i++) {
  const x = 9.75 + i * 1.4;
  furnish('rack', 'tech', x, -10.25, 1.15, 0.95, 0, String(i));
  spot(`rack-${i + 1}`, 'rack', 'tech', x, -8.95, Math.PI);
}
furnish('cooling', 'tech', 15.35, -10.25, 0.95, 0.95);
[[12.35, -6.7], [14.65, -6.7], [12.35, -3.5], [14.65, -3.5]].forEach(([x, z], i) => {
  workstation('bashDesk', 'chair', `bash-${i + 1}`, 'bash', 'tech', x, z, 1.55, 0.8);
});
workstation('analysisDesk', 'chair', 'analysis', 'analysis', 'tech', 9.35, -6.4, 1.7, 0.6, HALF);
furnish('elevator', 'tech', 15.25, 1.15, 1.3, 1.3, -HALF);
spot('service', 'service', 'tech', 14.1, 1.15, -HALF);

// --- Kahve köşesi.
furnish('counter', 'coffee', -15.5, 2.3, 4.4, 0.85, HALF);
furnish('fridge', 'coffee', -15.5, -0.75, 0.85, 0.8, HALF);
spot('machine-1', 'machine', 'coffee', -14.55, 1.5, -HALF);
spot('machine-2', 'machine', 'coffee', -14.55, 2.7, -HALF);
[[-12.1, 1.3], [-10.4, 3.7]].forEach(([x, z], i) => {
  furnish('bistro', 'coffee', x, z, 0.8, 0.8);
  for (const [j, side] of [-1, 1].entries()) {
    furnish('stool', 'coffee', x + side * 0.78, z, 0.36, 0.36);
    spot(`bistro-${i * 2 + j + 1}`, 'coffeeSeat', 'coffee', x + side * 0.78, z, -side * HALF, 0.6, { x: x + side * 0.85, z: z + 0.6 });
  }
});
furnish('sofa', 'coffee', -15.35, 7.6, 2.8, 0.95, HALF);
spot('sofa-1', 'coffeeSeat', 'coffee', -15.2, 6.95, HALF, 0.38, { x: -14.4, z: 6.95 });
spot('sofa-2', 'coffeeSeat', 'coffee', -15.2, 8.25, HALF, 0.38, { x: -14.4, z: 8.25 });
furnish('coffeeTable', 'coffee', -13.3, 7.6, 1.5, 0.8, HALF);
[6.8, 8.6].forEach((z, i) => {
  furnish('armchair', 'coffee', -11.4, z, 0.9, 0.9, -HALF);
  spot(`armchair-${i + 1}`, 'coffeeSeat', 'coffee', -11.5, z, -HALF, 0.38, { x: -12.25, z });
});
spot('stand-1', 'coffeeStand', 'coffee', -13.6, 4.4, 2.2);
spot('stand-2', 'coffeeStand', 'coffee', -12.7, 4.9, -1.2);
spot('stand-3', 'coffeeStand', 'coffee', -13.2, 3.7, 0.2);
furnish('water', 'coffee', -9.1, -0.85, 0.45, 0.45);
furnish('bigPlant', 'coffee', -15.4, 10.3, 0.7, 0.7);
furnish('bigPlant', 'coffee', -9.2, 10.3, 0.7, 0.7);

// --- Kütüphane.
furnish('shelf', 'library', 12.5, 2.4, 2.1, 0.5, 0);
furnish('shelf', 'library', 14.75, 2.4, 2.1, 0.5, 0);
furnish('shelf', 'library', 8.9, 4.9, 2.6, 0.5, HALF);
spot('shelf-1', 'shelf', 'library', 12.5, 3.15, Math.PI);
spot('shelf-2', 'shelf', 'library', 14.75, 3.15, Math.PI);
spot('shelf-3', 'shelf', 'library', 9.65, 4.4, -HALF);
spot('shelf-4', 'shelf', 'library', 9.65, 5.4, -HALF);
[[12.2, 5.9], [13.9, 8.9]].forEach(([x, z], i) => {
  furnish('readTable', 'library', x, z, 2, 0.95);
  for (const [j, side] of [-1, 1].entries()) {
    const cx = x + side * 0.45;
    const cz = z + side * 0.83;
    const facing = side > 0 ? Math.PI : 0;
    furnish('chair', 'library', cx, cz, 0.56, 0.56, facing);
    spot(`read-${i * 2 + j + 1}`, 'read', 'library', cx, cz, facing, 0.42, { x: cx - side * 0.75, z: z + side * 0.95 });
  }
});
furnish('plant', 'library', 15.5, 10.5, 0.45, 0.45);
furnish('plant', 'library', 9, 10.5, 0.45, 0.45);

// --- Lobi.
furnish('reception', 'lobby', -5.3, 8, 2.6, 0.9);
furnish('bench', 'lobby', 5.4, 9.9, 2.6, 0.7, Math.PI);
furnish('bigPlant', 'lobby', 3.5, 10.2, 0.7, 0.7);
furnish('bigPlant', 'lobby', 7.7, 10.2, 0.7, 0.7);
furnish('bigPlant', 'lobby', -7.8, 10.2, 0.7, 0.7);
spot('entrance', 'entrance', 'lobby', 0, 10.4, Math.PI);
for (let i = 0; i < 8; i++) {
  spot(`overflow-${i + 1}`, 'overflow', 'lobby', 3.2 + (i % 4) * 1.15, 6.9 + Math.floor(i / 4) * 1.3, 0.6);
}

export function footprint(f: Furniture): Rect {
  const turned = Math.abs(Math.sin(f.rot)) > 0.5;
  const hw = (turned ? f.d : f.w) / 2, hd = (turned ? f.w : f.d) / 2;
  return { x0: f.x - hw, z0: f.z - hd, x1: f.x + hw, z1: f.z + hd };
}

/** Duvarın kapılar çıkarıldıktan sonra kalan dolu parçaları. */
export function wallSegments(wall: Wall): [number, number][] {
  const out: [number, number][] = [];
  let start = wall.from;
  for (const door of [...wall.doors].sort((a, b) => a.at - b.at)) {
    out.push([start, door.at - door.width / 2]);
    start = door.at + door.width / 2;
  }
  out.push([start, wall.to]);
  return out;
}

export function spotsOf(kind: SpotKind, zone?: ZoneId): Spot[] {
  return [...SPOTS.values()].filter((s) => s.kind === kind && (!zone || s.zone === zone));
}

export function getSpot(id: string): Spot {
  const s = SPOTS.get(id);
  if (!s) throw new Error(`Bilinmeyen durak: ${id}`);
  return s;
}
