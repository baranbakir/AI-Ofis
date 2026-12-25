import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BOUNDS, ZONES, type Rect } from './layout.ts';

export type ViewName = 'overview' | 'manager' | 'departments' | 'tech' | 'library' | 'coffee';
export type Projection = 'iso' | 'perspective';

/** İki kameranın ortak dili: hedef, açı ve ekranın yarı yüksekliği (m). */
interface View { target: THREE.Vector3; azimuth: number; polar: number; half: number }

const FOV = 28;
const ORTHO_HALF = 10;
const ORTHO_DISTANCE = 60;
const ISO_POLAR = 0.96; // ≈ 55°, klasik izometrik eğim
const MAX_POLAR = 1.38;
const MIN_HALF = 2;
const MAX_HALF = 34;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const VIEWS: Record<ViewName, { rect: Rect; azimuth: number; polar?: number; margin: number }> = {
  overview: { rect: BOUNDS, azimuth: Math.PI / 4, margin: 1.02 },
  manager: { rect: ZONES.manager.rect, azimuth: 0.62, margin: 1.12 },
  departments: { rect: { x0: -8.5, z0: -11, x1: 8.5, z1: 5.5 }, azimuth: 0.6, margin: 1.02 },
  tech: { rect: ZONES.tech.rect, azimuth: 0.66, margin: 1.08 },
  library: { rect: ZONES.library.rect, azimuth: 0.7, margin: 1.1 },
  coffee: { rect: ZONES.coffee.rect, azimuth: 0.8, margin: 1.06 },
};

export class CameraRig {
  camera: THREE.Camera;
  projection: Projection = 'iso';
  /** Son seçilen kısayol; kullanıcı elle oynatınca null olur. */
  view: ViewName | null = 'overview';
  onViewChange: (view: ViewName | null) => void = () => {};

  /** Arayüzün sahnenin üstünden ve altından kapattığı pikseller. */
  insets: () => { top: number; bottom: number } = () => ({ top: 0, bottom: 0 });

  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  private persp = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  private controls: OrbitControls;
  private flight: { from: View; to: View; t: number } | null = null;
  private aspect = 1;
  private height = 1;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(element: HTMLElement) {
    this.camera = this.ortho;
    const c = new OrbitControls(this.ortho, element);
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.maxPolarAngle = MAX_POLAR;
    c.minPolarAngle = 0.05;
    c.screenSpacePanning = false;
    c.minZoom = ORTHO_HALF / MAX_HALF;
    c.maxZoom = ORTHO_HALF / MIN_HALF;
    c.minDistance = MIN_HALF / TAN;
    c.maxDistance = MAX_HALF / TAN;
    c.zoomToCursor = true;
    c.addEventListener('start', () => this.release());
    element.addEventListener('wheel', () => this.release(), { passive: true });
    this.controls = c;
    this.apply(this.framed('overview'));
  }

  resize(width: number, height: number): void {
    this.aspect = width / Math.max(1, height);
    this.height = Math.max(1, height);
    this.persp.aspect = this.aspect;
    this.persp.updateProjectionMatrix();
    this.ortho.top = ORTHO_HALF;
    this.ortho.bottom = -ORTHO_HALF;
    this.ortho.left = -ORTHO_HALF * this.aspect;
    this.ortho.right = ORTHO_HALF * this.aspect;
    this.ortho.updateProjectionMatrix();
    if (this.view) { this.flight = null; this.apply(this.framed(this.view)); }
  }

  fly(name: ViewName): void {
    this.view = name;
    this.onViewChange(name);
    const to = this.framed(name);
    if (this.calm.matches) { this.flight = null; this.apply(to); return; }
    const from = this.current();
    // Kısa yönden dön.
    to.azimuth = from.azimuth + THREE.MathUtils.euclideanModulo(to.azimuth - from.azimuth + Math.PI, Math.PI * 2) - Math.PI;
    this.flight = { from, to, t: 0 };
  }

  setProjection(p: Projection): void {
    if (p === this.projection) return;
    const v = this.current();
    this.projection = p;
    this.camera = p === 'iso' ? this.ortho : this.persp;
    this.controls.object = this.camera;
    this.apply(v);
  }

  update(dt: number): void {
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / 1.1);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.apply({
        target: f.from.target.clone().lerp(f.to.target, e),
        azimuth: THREE.MathUtils.lerp(f.from.azimuth, f.to.azimuth, e),
        polar: THREE.MathUtils.lerp(f.from.polar, f.to.polar, e),
        half: Math.exp(THREE.MathUtils.lerp(Math.log(f.from.half), Math.log(f.to.half), e)),
      });
      if (f.t === 1) this.flight = null;
      return;
    }
    this.controls.update();
    // Hedefi platformun üstünde ve zeminde tut.
    const t = this.controls.target;
    const x = THREE.MathUtils.clamp(t.x, BOUNDS.x0, BOUNDS.x1);
    const z = THREE.MathUtils.clamp(t.z, BOUNDS.z0, BOUNDS.z1);
    const y = THREE.MathUtils.clamp(t.y, 0, 1.5);
    this.camera.position.add(new THREE.Vector3(x - t.x, y - t.y, z - t.z));
    t.set(x, y, z);
  }

  private release(): void {
    this.flight = null;
    if (this.view === null) return;
    this.view = null;
    this.onViewChange(null);
  }

  private current(): View {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    return {
      target: this.controls.target.clone(), azimuth: s.theta, polar: s.phi,
      half: this.projection === 'iso' ? ORTHO_HALF / this.ortho.zoom : s.radius * TAN,
    };
  }

  private apply(v: View): void {
    const distance = this.projection === 'iso' ? ORTHO_DISTANCE : v.half / TAN;
    this.camera.position.setFromSphericalCoords(distance, v.polar, v.azimuth).add(v.target);
    this.controls.target.copy(v.target);
    this.camera.lookAt(v.target);
    if (this.projection === 'iso') {
      this.ortho.zoom = ORTHO_HALF / v.half;
      this.ortho.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /** Bölgeyi, köşeleri ekrana sığacak en yakın mesafeden çerçeveler. */
  private framed(name: ViewName): View {
    const { rect, azimuth, polar = ISO_POLAR, margin } = VIEWS[name];
    const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
    const dir = new THREE.Vector3().setFromSphericalCoords(1, polar, azimuth);
    const up = new THREE.Vector3().crossVectors(dir, right);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const x of [rect.x0, rect.x1]) for (const z of [rect.z0, rect.z1]) for (const y of [-0.6, 2.4]) {
      const p = new THREE.Vector3(x, y, z);
      const u = p.dot(right), v = p.dot(up);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const target = new THREE.Vector3((rect.x0 + rect.x1) / 2, 0.6, (rect.z0 + rect.z1) / 2);
    const { top, bottom } = this.insets();
    const free = Math.max(0.4, 1 - (top + bottom) / this.height);
    const half = THREE.MathUtils.clamp(Math.max((v1 - v0) / 2 / free, (u1 - u0) / 2 / this.aspect) * margin, MIN_HALF, MAX_HALF);
    // Bölgenin ortasını, panellerin arasında kalan boş alanın ortasına getir.
    const shiftV = (v0 + v1) / 2 - target.dot(up) + ((top - bottom) / this.height) * half;
    const toward = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
    target.addScaledVector(right, (u0 + u1) / 2 - target.dot(right)).addScaledVector(toward, shiftV / Math.cos(polar));
    return { target, azimuth, polar, half };
  }
}
