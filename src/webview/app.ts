import * as THREE from 'three';
import type { HostMessage, OfficeEvent } from '../shared/events.ts';
import { CharacterView } from './entities/character.ts';
import { Effects } from './entities/effects.ts';
import { ServerRacks } from './entities/servers.ts';
import type { ViewName } from './scene/cameraRig.ts';
import { DEPARTMENT_NAMES, FURNITURE, SPOTS, ZONES, type SpotKind } from './scene/layout.ts';
import { Materials } from './scene/materials.ts';
import { Office, type Pick } from './scene/office.ts';
import { Stage } from './scene/stage.ts';
import { Theme, type ThemeName } from './scene/theme.ts';
import type { Actor } from './simulation/actor.ts';
import { DemoPlayer } from './simulation/demo.ts';
import { Director } from './simulation/director.ts';
import type { OfficeSource, SourceFactory } from './source.ts';
import { STATE_NAMES, describe } from './ui/describe.ts';
import { el } from './ui/dom.ts';
import { Hud, type Detail } from './ui/hud.ts';
import { Labels, actorColor } from './ui/labels.ts';
import { getLang, localize, t } from '../shared/i18n.ts';

const THEME_KEY = 'ai-ofis-theme';
const VIEW_KEYS: ViewName[] = ['overview', 'manager', 'departments', 'tech', 'library', 'coffee'];

/** Simülasyonu, sahneyi ve arayüzü tek döngüde birleştirir. */
export class App {
  readonly director = new Director();
  readonly stage: Stage;
  private theme = new Theme();
  private materials: Materials;
  private office: Office;
  private racks: ServerRacks;
  private effects: Effects;
  private views = new Map<Actor, CharacterView>();
  private labels = new Labels();
  private hud: Hud;
  private demo: DemoPlayer;
  private source: OfficeSource;
  private picks: Set<THREE.Object3D>;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private selected: Pick | null = null;
  private hovered: Pick | null = null;
  private pointer: { x: number; y: number } | null = null;
  private speed = 1;
  private time = 0;
  private uiClock = 0;
  private host: HTMLElement;
  private root: HTMLElement;
  private listeners = new AbortController();

  constructor(root: HTMLElement, connect: SourceFactory, switchLang?: () => void) {
    document.documentElement.lang = getLang();
    this.root = root;
    this.host = el('div', 'stage');
    root.append(this.host, this.labels.root);
    this.stage = new Stage(this.host, this.theme);
    this.materials = new Materials(this.theme);
    this.office = new Office(this.materials, this.theme);
    this.racks = new ServerRacks(this.materials.metal);
    const counter = FURNITURE.find((f) => f.kind === 'counter')!;
    this.effects = new Effects(this.materials.glow, new THREE.Vector3(counter.x + 0.05, 1.35, counter.z - 0.8));
    this.theme.onChange((t) => this.effects.setNight(t));
    this.picks = new Set(this.office.picks);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0fb596, transparent: true, depthWrite: false }));
    this.ring.visible = false;
    this.stage.scene.add(this.office.group, this.racks.group, this.effects.group, this.ring);

    this.demo = new DemoPlayer((e) => this.receive(e));
    this.hud = new Hud({
      stopDemo: () => this.stopDemo(),
      setSpeed: (s) => { this.speed = s; },
      setTheme: (t) => this.setTheme(t),
      flyTo: (v) => this.stage.rig.fly(v),
      setProjection: (p) => this.stage.rig.setProjection(p),
      setLabels: (on) => { this.labels.enabled = on; },
      toggleLive: () => this.source.toggle(),
      clearSelection: () => this.select(null),
      switchLang,
    });
    root.append(this.hud.root);
    this.stage.rig.insets = () => this.hud.insets();
    this.stage.rig.resize(this.host.clientWidth, this.host.clientHeight);
    this.stage.rig.onViewChange = (v) => this.hud.setView(v);
    this.director.onFx = (fx) => {
      if (fx.type === 'packet') this.effects.packet(fx.kind, fx.from, fx.to);
      else if (fx.action !== 'remove') this.pulseServer(fx.id, fx.action === 'add' ? 1.1 : 0);
    };

    this.setTheme(stored() ?? 'day', true);
    this.bindInput();
    this.source = connect((m) => this.onHost(m), (state, text) => {
      const shown = { on: 'on', connecting: 'wait', off: 'off' } as const;
      const fallback = { on: t('Canlı'), connecting: t('Köprü aranıyor…'), off: t('Canlı köprüye bağlan') };
      this.hud.setConnection({ state: shown[state], text: text ?? fallback[state] });
    });
    if (new URLSearchParams(location.search).has('demo')) this.startDemo();
  }

  start(): void {
    const timer = new THREE.Timer();
    timer.connect(document);
    this.stage.renderer.setAnimationLoop(() => {
      timer.update();
      const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
      this.frame(dt);
    });
  }

  /** Yazılar kurulurken çizildiği için dil değişince ofis bırakılıp yenisi kurulur. */
  dispose(): void {
    this.listeners.abort();
    this.stage.dispose();
    this.root.replaceChildren();
  }

  private frame(dt: number): void {
    const step = dt * this.speed;
    this.time += step;
    this.demo.update(step);
    this.director.update(step);
    this.theme.update(dt);
    this.office.update(dt, this.director);
    this.racks.update(step, this.director.servers, this.theme.t, this.picks);
    this.updatePulses(step);

    const actors = this.director.actors;
    for (const a of actors.values()) {
      let view = this.views.get(a);
      if (!view) {
        view = new CharacterView(a, this.materials.matte);
        this.views.set(a, view);
        this.stage.scene.add(view.root);
        this.picks.add(view.pick);
      }
      view.update(a, step, this.time);
    }
    for (const [a, view] of this.views) {
      if (actors.get(a.id) === a) continue;
      this.picks.delete(view.pick);
      view.dispose();
      this.views.delete(a);
    }
    this.effects.update(step, actors.values(), this.stage.rig.camera);
    this.hover();
    this.updateRing(dt);
    this.stage.render(dt);

    const selected = this.selected?.type === 'actor' ? this.selected.id : null;
    const hovered = this.hovered?.type === 'actor' ? this.hovered.id : null;
    this.labels.update(step, actors.values(), this.stage.rig.camera, this.host.clientWidth, this.host.clientHeight, selected, hovered);
    this.uiClock += dt;
    if (this.uiClock > 0.15) { this.uiClock = 0; this.refresh(); }
  }

  // --- Olay akışı ------------------------------------------------------------

  private receive(raw: OfficeEvent): void {
    const e = localize(raw);
    this.director.apply(e);
    const row = describe(e, (id) => this.director.actors.get(id)?.name ?? (id === 'tech' ? t('Analiz istasyonu') : id));
    this.hud.log(row.icon, row.text, row.tone);
  }

  private onHost(m: HostMessage): void {
    switch (m.kind) {
      case 'event':
        // Gerçek bir oturum başladıysa demo kenara çekilir.
        if (this.demo.running) this.stopDemo();
        else this.receive(m.event);
        break;
      case 'snapshot':
        if (!this.demo.running) this.director.restore(m.events.map(localize));
        break;
    }
  }

  private startDemo(): void {
    this.clear();
    this.demo.start();
    this.hud.setDemo(true);
  }

  /** Demodan sonra, varsa canlı oturumun güncel hali geri yüklenir. */
  private stopDemo(): void {
    this.demo.stop();
    this.hud.setDemo(false);
    this.clear();
    this.source.requestSnapshot();
  }

  /** Sahneyi ve olay akışını boşaltır; başka bir oturuma geçerken de kullanılır. */
  clear(): void {
    this.director.reset();
    this.effects.clear();
    this.hud.clearLog();
    this.select(null);
  }

  // --- Tema ------------------------------------------------------------------

  setTheme(name: ThemeName, instant = false): void {
    this.theme.set(name, instant);
    this.hud.setTheme(name);
    try { localStorage.setItem(THEME_KEY, name); } catch { /* Depolama kapalıysa tema yalnızca bu oturumda kalır. */ }
  }

  // --- Seçim -----------------------------------------------------------------

  private bindInput(): void {
    const canvas = this.stage.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
    canvas.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) this.select(this.cast(e.clientX, e.clientY));
      down = null;
    });
    canvas.addEventListener('pointermove', (e) => { this.pointer = e.buttons === 0 && e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') this.select(null);
      const view = VIEW_KEYS[Number(e.key) - 1];
      if (view) this.stage.rig.fly(view);
    }, { signal: this.listeners.signal });
  }

  private cast(clientX: number, clientY: number): Pick | null {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.stage.rig.camera);
    const hits = ray.intersectObjects([...this.picks], false);
    // Masasında oturan karakter, önündeki masa kutusuna yenilmesin.
    const near = hits[0]?.distance ?? 0;
    const actor = hits.find((h) => h.distance < near + 1.2 && (h.object.userData.pick as Pick).type === 'actor');
    return ((actor ?? hits[0])?.object.userData.pick as Pick | undefined) ?? null;
  }

  private hover(): void {
    this.hovered = this.pointer ? this.cast(this.pointer.x, this.pointer.y) : null;
    this.host.classList.toggle('hit', this.hovered !== null);
  }

  private select(p: Pick | null): void {
    this.selected = p;
    this.hud.setDetail(p && this.detail(p));
  }

  private updateRing(dt: number): void {
    const p = this.selected;
    let at: { x: number; z: number; size: number } | null = null;
    if (p?.type === 'actor') {
      const a = this.director.actors.get(p.id);
      if (a) at = { x: a.x, z: a.z, size: 1 };
    } else if (p?.type === 'desk') {
      const f = FURNITURE.find((x) => x.ref === p.id);
      if (f) at = { x: f.x, z: f.z, size: f.w * 1.35 };
    } else if (p?.type === 'server') {
      const v = this.racks.locate(p.id);
      if (v) at = { x: v.x, z: v.z + 0.3, size: 1.3 };
    }
    this.ring.visible = at !== null;
    if (!at) return;
    this.ring.position.set(at.x, 0.035, at.z);
    const goal = at.size * (1 + Math.sin(performance.now() / 260) * 0.04);
    this.ring.scale.setScalar(this.ring.scale.x + (goal - this.ring.scale.x) * Math.min(1, dt * 12));
  }

  private detail(p: Pick): Detail | null {
    const d = this.director;
    if (p.type === 'actor') {
      const a = d.actors.get(p.id);
      if (!a) return null;
      const where = a.dept ? `${a.role} · ${t(DEPARTMENT_NAMES[a.dept])}` : a.role;
      return {
        icon: a.kind === 'technician' ? 'terminal' : a.kind === 'archivist' ? 'book' : 'agent',
        title: a.name, subtitle: where, color: actorColor(a),
        state: a === d.manager ? this.managerState() : t(STATE_NAMES[a.state]),
        rows: [[t('Aktif görev'), a.task || t('Atanmış görev yok')], [t('Son olay'), a.lastEvent || t('Henüz olay yok')]],
      };
    }
    if (p.type === 'server') {
      const u = d.servers.units.get(p.id);
      if (!u || u.slot === null) return null;
      return {
        icon: 'server', title: u.label, color: '#1f9fb8',
        subtitle: t('Raf {0}, yuva {1}', Math.floor(u.slot / 5) + 1, (u.slot % 5) + 1),
        state: u.activity > 0.05 ? t('Yoğun') : t('Çalışıyor'),
        rows: [[t('Son olay'), u.lastEvent], [t('Raf yükü'), t('%{0}', Math.round(d.servers.heat * 100))]],
      };
    }
    const spot = SPOTS.get(p.id)!;
    const owner = [...d.actors.values()].find((a) => a.claims(p.id) && !a.leaving);
    const titles: Partial<Record<SpotKind, string>> = { managerDesk: t('Müdür masası'), bash: t('Terminal masası'), analysis: t('Analiz istasyonu') };
    const command = d.terminals.get(p.id)?.findLast((l) => l.tone === 'command')?.text;
    return {
      icon: spot.kind === 'bash' ? 'terminal' : 'desk',
      title: titles[spot.kind] ?? t('Masa {0}', p.id.split('-')[1]),
      subtitle: t(ZONES[spot.zone].title).toLocaleLowerCase(getLang()).replace(/(^|\s)\S/g, (c) => c.toLocaleUpperCase(getLang())).replace('Qa', 'QA'),
      color: `#${ZONES[spot.zone].color.toString(16).padStart(6, '0')}`,
      state: owner ? `${owner.name}: ${t(STATE_NAMES[owner.state])}` : t('Boş'),
      rows: [[t('Aktif görev'), owner?.task ?? ''], [t('Son komut'), command ?? ''], [t('Son olay'), owner?.lastEvent ?? '']],
    };
  }

  private managerState(): string {
    return { idle: t('Boşta'), planning: t('Planlıyor'), delegating: t('Görev dağıtıyor'), waiting_decision: t('Büyük karar bekliyor') }[this.director.managerState];
  }

  private refresh(): void {
    const d = this.director;
    this.hud.setCounts(d.servers.units.size, d.servers.overflow, d.activeAgents);
    this.hud.setSession(d.session.active ? d.session.title : t('Açık oturum yok'));
    this.hud.setDecision(d.decision);
    if (this.selected) {
      const detail = this.detail(this.selected);
      if (detail) this.hud.setDetail(detail);
      else this.select(null);
    }
  }

  // --- Sunucu halkaları --------------------------------------------------------

  private pulses: { id: string; wait: number }[] = [];

  /** Ünite yuvasına oturduğu anda zeminde halka gösterir. */
  private pulseServer(id: string, wait: number): void { this.pulses.push({ id, wait }); }

  private updatePulses(dt: number): void {
    this.pulses = this.pulses.filter((p) => {
      p.wait -= dt;
      if (p.wait > 0) return true;
      const at = this.racks.locate(p.id);
      if (at) this.effects.pulse(at, 0x27c0d8, 0.8);
      return false;
    });
  }
}

function stored(): ThemeName | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'day' || v === 'night' ? v : null;
  } catch { return null; }
}
