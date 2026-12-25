import {
  MANAGER_ID, type Department, type ManagerState, type OfficeEvent,
} from '../../shared/events.ts';
import {
  DEPARTMENTS, SLOTS_PER_RACK, SPOTS, getSpot, spotsOf, type Point, type SpotKind,
} from '../scene/layout.ts';
import { Actor, type ActorKind, type Step } from './actor.ts';
import { NavGrid } from './nav.ts';
import { ServerPool } from './serverPool.ts';
import { t } from '../../shared/i18n.ts';

/** Görünümün tek seferlik efektleri. */
export type Fx =
  | { type: 'packet'; kind: 'task' | 'confirm'; from: Point; to: Point }
  | { type: 'server'; action: 'add' | 'pulse' | 'remove'; id: string };

export interface TerminalLine { text: string; tone: 'command' | 'output' | 'ok' | 'error' }

/** Teknik kanat çalışanı ve üzerindeki komutlar. */
interface Worker { actor: Actor; desk: string | null; jobs: Set<string>; worked: number }

const MAX_TECHNICIANS = spotsOf('bash').length;
const MAX_ARCHIVISTS = 4;
const MIN_WORK = 2.5;
const COFFEE_TIME = 40;
const IDLE_TIME = 10;
const TECH_NAMES = ['Tekin', 'Usta', 'Volkan', 'Demir'];

/** Olayları ofis davranışına çevirir. Çizimden bağımsızdır ve Node'da test edilir. */
export class Director {
  readonly nav = new NavGrid();
  readonly actors = new Map<string, Actor>();
  readonly servers = new ServerPool();
  /** bash durağı -> son satırlar */
  readonly terminals = new Map<string, TerminalLine[]>(spotsOf('bash').map((s) => [s.id, []]));
  readonly manager: Actor;
  managerState: ManagerState = 'idle';
  managerLabel = '';
  session: { active: boolean; title: string } = { active: false, title: '' };
  decision: { title: string; summary: string } | null = null;
  onFx: (fx: Fx) => void = () => {};

  private known = new Map<string, { name: string; role: string; dept: Department }>();
  private delegators = new Map<string, string>();
  private workers: Worker[] = [];
  private jobs = new Map<string, { command: string; worker: Worker }>();
  private analystTargets = new Set<string>();
  private serial = 0;
  private instant = false;

  constructor() {
    this.manager = new Actor({ id: MANAGER_ID, kind: 'manager', name: t('Müdür'), role: t('Oturum yöneticisi'), dept: null }, 'mgr-desk', this.nav);
    this.actors.set(MANAGER_ID, this.manager);
    this.setManager('idle');
    this.manager.settle();
  }

  /** Alanda oturan, yürüyen ya da gözden geçiren subagent sayısı. */
  get activeAgents(): number {
    let n = 0;
    for (const a of this.actors.values()) if (a.kind === 'subagent' && !a.leaving) n++;
    return n;
  }

  get thinkingActive(): boolean {
    for (const a of this.actors.values()) if (a.thinking) return true;
    return false;
  }

  activeDepartments(): Set<Department> {
    const out = new Set<Department>();
    for (const a of this.actors.values()) {
      if (a.kind !== 'subagent' || !a.dept) continue;
      if (['WORKING', 'THINKING', 'WALKING_TO_DESK', 'SPAWNING'].includes(a.state)) out.add(a.dept);
      if (a.state === 'QA_REVIEW') out.add('qa');
    }
    return out;
  }

  /** Panel yeni açıldığında özet olayları yürüyüş ve efekt olmadan yerleştirir. */
  restore(events: OfficeEvent[]): void {
    this.reset();
    this.instant = true;
    try {
      for (const e of events) this.apply(e);
    } finally {
      this.instant = false;
    }
  }

  reset(): void {
    for (const [id, a] of this.actors) if (a !== this.manager) this.actors.delete(id);
    this.workers = [];
    this.jobs.clear();
    this.known.clear();
    this.delegators.clear();
    this.analystTargets.clear();
    this.servers.clear();
    for (const lines of this.terminals.values()) lines.length = 0;
    this.decision = null;
    this.session = { active: false, title: '' };
    this.manager.thinking = false;
    this.manager.task = '';
    this.manager.lastEvent = '';
    this.setManager('idle');
    this.manager.settle();
  }

  apply(e: OfficeEvent): void {
    switch (e.type) {
      case 'session_start': {
        this.endSession();
        for (const id of [...this.servers.units.keys()]) this.removeServer(id);
        this.session = { active: true, title: e.title ?? t('Yeni oturum') };
        this.manager.task = this.session.title;
        this.manager.lastEvent = t('Oturum başladı');
        break;
      }
      case 'session_title':
        if (!this.session.active) break;
        if (this.manager.task === this.session.title) this.manager.task = e.title;
        this.session.title = e.title;
        break;
      case 'session_end':
        this.endSession();
        this.manager.lastEvent = e.summary ?? t('Oturum bitti');
        break;
      case 'manager_state':
        if (e.state !== 'waiting_decision') this.decision = null;
        this.setManager(e.state, e.label);
        break;
      case 'agent_spawn':
        this.known.set(e.id, { name: e.name, role: e.role, dept: e.department });
        this.toDesk(this.ensureAgent(e.id));
        break;
      case 'agent_state': this.agentState(e); break;
      case 'task_delegate': {
        const to = e.toId === MANAGER_ID ? this.manager : this.ensureAgent(e.toId);
        const from = this.actors.get(e.fromId) ?? this.manager;
        to.task = e.title;
        to.lastEvent = t('Görev alındı: {0}', e.title);
        this.delegators.set(to.id, from.id);
        this.fx({ type: 'packet', kind: 'task', from: this.anchor(from), to: this.anchor(to) });
        break;
      }
      case 'decision_required':
        this.decision = { title: e.title, summary: e.summary };
        this.setManager('waiting_decision', e.title);
        break;
      case 'tool_bash': this.bash(e); break;
      case 'tool_system': this.system(e); break;
      case 'thinking': this.think(e.targetId, e.active, e.summary); break;
      case 'knowledge_archive': this.archive(e.id, e.title); break;
    }
  }

  update(dt: number): void {
    this.servers.update(dt);
    for (const a of this.actors.values()) {
      a.update(dt, this.actors.values());
      if (a.gone) this.forget(a);
    }
    for (const w of this.workers) {
      if (w.actor.state !== 'WORKING' || w.actor.kind !== 'technician') continue;
      w.worked += dt;
      if (w.jobs.size === 0 && w.worked >= MIN_WORK) {
        w.desk = null;
        w.actor.run(this.archivePlan(), () => w.actor.leave('service'));
      }
    }
  }

  /** Bir komutun çalıştığı terminal durağı. */
  terminalBusy(spotId: string): boolean {
    return this.workers.some((w) => w.desk === spotId && w.jobs.size > 0);
  }

  // --- Müdür ---------------------------------------------------------------

  private setManager(state: ManagerState, label = ''): void {
    this.managerState = state;
    this.managerLabel = label;
    if (label) this.manager.lastEvent = label;
    const step: Record<ManagerState, Step> = {
      idle: { spot: 'mgr-desk', walkState: 'WALKING', state: 'IDLE', pose: 'sitSip', carry: 'mug' },
      planning: { spot: 'mgr-board', walkState: 'WALKING', state: 'WORKING', pose: 'present' },
      delegating: { spot: 'mgr-desk', walkState: 'WALKING', state: 'WORKING', pose: 'direct' },
      waiting_decision: { spot: 'mgr-front', walkState: 'WALKING', state: 'IDLE', pose: 'alert' },
    };
    this.go(this.manager, [step[state]]);
  }

  // --- Subagentlar ---------------------------------------------------------

  private ensureAgent(id: string): Actor {
    const info = this.known.get(id) ?? { name: id, role: 'Subagent', dept: 'dev' as Department };
    this.known.set(id, info);
    const existing = this.actors.get(id);
    if (existing) {
      existing.name = info.name;
      existing.role = info.role;
      if (existing.dept !== info.dept) { existing.dept = info.dept; existing.desk = null; }
      if (existing.leaving) this.toDesk(existing);
      return existing;
    }
    const actor = new Actor({ id, kind: 'subagent', ...info }, 'entrance', this.nav);
    this.actors.set(id, actor);
    this.toDesk(actor);
    return actor;
  }

  private toDesk(a: Actor): void {
    a.desk ??= this.freeDesk(a.dept ?? 'dev');
    this.go(a, [this.deskStep(a)]);
  }

  private deskStep(a: Actor): Step {
    a.desk ??= this.freeDesk(a.dept ?? 'dev');
    const seated = getSpot(a.desk).seat > 0;
    return { spot: a.desk, walkState: 'WALKING_TO_DESK', state: 'WORKING', pose: seated ? 'type' : 'review' };
  }

  private freeDesk(dept: Department): string {
    const order = [dept, ...DEPARTMENTS.filter((d) => d !== dept)];
    for (const d of order) {
      const s = spotsOf('desk', d).find((c) => !this.claimed(c.id));
      if (s) return s.id;
    }
    return this.pick('overflow');
  }

  private agentState(e: Extract<OfficeEvent, { type: 'agent_state' }>): void {
    if (e.state === 'idle' && !this.actors.has(e.id)) return;
    const a = this.ensureAgent(e.id);
    if (a.kind !== 'subagent') return;
    const wasBusy = a.state === 'WORKING' || a.state === 'THINKING' || a.state === 'QA_REVIEW';
    a.thinking = e.state === 'thinking';
    if (e.label) {
      a.lastEvent = e.label;
      if (e.state === 'working' && !a.task) a.task = e.label;
    }
    switch (e.state) {
      case 'working':
      case 'thinking': this.toDesk(a); break;
      case 'qa_review':
        this.confirm(a);
        this.go(a, [{ spot: this.pick('review', a), walkState: 'WALKING_TO_QA', state: 'QA_REVIEW', pose: 'review' }]);
        break;
      case 'coffee_break':
        if (wasBusy) this.confirm(a);
        this.go(a, [
          { spot: this.pick('machine', a), walkState: 'WALKING_TO_COFFEE', state: 'WALKING_TO_COFFEE', pose: 'brew', duration: 2.2 },
          this.coffeeStep(a),
        ], () => a.leave('entrance'));
        break;
      case 'library':
        if (wasBusy) this.confirm(a);
        this.go(a, this.archivePlan(a), () => a.leave('entrance'));
        break;
      case 'idle':
        if (wasBusy) this.confirm(a);
        if (a.desk && wasBusy && a.state !== 'QA_REVIEW') {
          this.go(a, [{ spot: a.desk, walkState: 'WALKING', state: 'IDLE', pose: 'sitIdle', duration: IDLE_TIME }], () => a.leave('entrance'));
        } else a.leave('entrance');
        break;
    }
  }

  private coffeeStep(a: Actor): Step {
    const seat = this.free('coffeeSeat', a);
    return {
      spot: seat ?? this.pick('coffeeStand', a),
      walkState: 'WALKING_TO_COFFEE', walkCarry: 'mug', state: 'COFFEE_BREAK',
      pose: seat ? 'sitSip' : 'standSip', carry: 'mug', duration: COFFEE_TIME,
    };
  }

  private confirm(a: Actor): void {
    const to = this.actors.get(this.delegators.get(a.id) ?? MANAGER_ID) ?? this.manager;
    this.fx({ type: 'packet', kind: 'confirm', from: this.anchor(a), to: this.anchor(to) });
  }

  // --- Teknik kanat --------------------------------------------------------

  private bash(e: Extract<OfficeEvent, { type: 'tool_bash' }>): void {
    let job = this.jobs.get(e.id);
    if (!job) {
      // Yalnızca bitiş bildiren araçlar da en azından kısa bir çalışma göstersin.
      const command = e.command || e.id;
      const worker = this.bashWorker();
      job = { command, worker };
      this.jobs.set(e.id, job);
      worker.jobs.add(e.id);
      worker.actor.task = command;
      this.print(worker, { text: `$ ${command}`, tone: 'command' });
    }
    const { worker, command } = job;
    worker.actor.lastEvent = `${{ running: '$', done: '✓', error: '✗' }[e.status]} ${command}`;
    if (e.status === 'running') return;
    this.print(worker, e.status === 'done' ? { text: t('✓ tamamlandı'), tone: 'ok' } : { text: t('✗ hata ile çıktı'), tone: 'error' });
    worker.jobs.delete(e.id);
    this.jobs.delete(e.id);
  }

  private bashWorker(): Worker {
    const free = this.workers.find((w) => w.actor.kind === 'technician' && !w.desk);
    const worker = free
      ?? (this.workers.filter((w) => w.actor.kind === 'technician').length < MAX_TECHNICIANS ? this.hire('technician') : null)
      ?? this.workers.filter((w) => w.actor.kind === 'technician').sort((a, b) => a.jobs.size - b.jobs.size)[0];
    if (!worker.desk) {
      worker.desk = spotsOf('bash').find((s) => !this.workers.some((w) => w.desk === s.id))!.id;
      worker.worked = 0;
      this.terminals.get(worker.desk)!.length = 0;
      this.go(worker.actor, [{ spot: worker.desk, walkState: 'WALKING_TO_DESK', state: 'WORKING', pose: 'type' }]);
    }
    return worker;
  }

  private print(worker: Worker, line: TerminalLine): void {
    const lines = worker.desk ? this.terminals.get(worker.desk) : undefined;
    if (!lines) return;
    lines.push(line);
    if (lines.length > 12) lines.shift();
  }

  private hire(kind: Extract<ActorKind, 'technician' | 'analyst' | 'archivist'>): Worker {
    const n = this.serial++;
    const taken = new Set(this.workers.map((w) => w.actor.name));
    const titles = { technician: t('Bash teknisyeni'), analyst: t('Analiz uzmanı'), archivist: t('Arşiv görevlisi') };
    const names = { technician: TECH_NAMES.find((t) => !taken.has(t)) ?? t('Teknisyen'), analyst: t('Analist'), archivist: t('Arşivci') };
    const actor = new Actor({ id: `~${kind}-${n}`, kind, name: names[kind], role: titles[kind], dept: null }, 'service', this.nav);
    this.actors.set(actor.id, actor);
    const worker: Worker = { actor, desk: null, jobs: new Set(), worked: 0 };
    this.workers.push(worker);
    return worker;
  }

  private system(e: Extract<OfficeEvent, { type: 'tool_system' }>): void {
    if (e.action === 'remove_server') { this.removeServer(e.id); return; }
    if (e.action === 'pulse') {
      if (this.servers.pulse(e.id, e.label)) { this.fx({ type: 'server', action: 'pulse', id: e.id }); return; }
      // Bilinmeyen bir sunucu tetiklendiyse önce rafa eklenir.
    }
    const unit = this.servers.add(e.id, e.label);
    this.fx({ type: 'server', action: 'add', id: e.id });
    if (unit.slot === null || this.instant) return;

    const technicians = this.workers.filter((w) => w.actor.kind === 'technician');
    const worker = technicians.find((w) => !w.desk && w.actor.state !== 'WORKING')
      ?? (technicians.length < MAX_TECHNICIANS ? this.hire('technician') : null);
    if (!worker) return;
    worker.actor.task = t('Sunucu kurulumu: {0}', e.label);
    worker.actor.lastEvent = t('Sisteme eklendi: {0}', e.label);
    const rack = `rack-${Math.floor(unit.slot / SLOTS_PER_RACK) + 1}`;
    worker.actor.run([
      { spot: rack, walkState: 'WALKING', state: 'WORKING', pose: 'install', duration: 3.2 },
      ...this.archivePlan(worker.actor),
    ], () => worker.actor.leave('service'));
  }

  private removeServer(id: string): void {
    if (this.servers.remove(id)) this.fx({ type: 'server', action: 'remove', id });
  }

  private think(targetId: string, active: boolean, summary?: string): void {
    const actor = this.actors.get(targetId) ?? this.jobs.get(targetId)?.worker.actor;
    if (actor) {
      actor.thinking = active;
      if (summary) actor.lastEvent = summary;
      return;
    }
    // Karakteri olmayan hedefler teknik kanattaki analiz istasyonunda düşünür.
    if (active) this.analystTargets.add(targetId);
    else if (!this.analystTargets.delete(targetId)) return;

    let analyst = this.workers.find((w) => w.actor.kind === 'analyst');
    if (this.analystTargets.size) {
      analyst ??= this.hire('analyst');
      analyst.actor.thinking = true;
      analyst.actor.task = summary ?? t('Akıl yürütme');
      analyst.actor.lastEvent = analyst.actor.task;
      this.go(analyst.actor, [{ spot: 'analysis', walkState: 'WALKING_TO_DESK', state: 'WORKING', pose: 'type' }]);
    } else if (analyst) {
      const { actor: a } = analyst;
      a.thinking = false;
      a.run(this.archivePlan(a), () => a.leave('service'));
    }
  }

  // --- Kütüphane -----------------------------------------------------------

  private archive(id: string, title: string): void {
    if (this.instant) return;
    const agent = this.actors.get(id);
    if (agent?.kind === 'subagent') {
      const working = agent.state === 'WORKING' || agent.state === 'THINKING' || agent.state === 'WALKING_TO_DESK';
      agent.lastEvent = t('Arşivlendi: {0}', title);
      agent.thinking = false;
      agent.run([...this.archivePlan(agent), ...(working ? [this.deskStep(agent)] : [])], () => agent.leave('entrance'));
      return;
    }
    if (this.workers.filter((w) => w.actor.kind === 'archivist').length >= MAX_ARCHIVISTS) return;
    const { actor } = this.hire('archivist');
    actor.task = t('Arşivleme: {0}', title);
    actor.lastEvent = title;
    actor.run(this.archivePlan(actor), () => actor.leave('service'));
  }

  private archivePlan(who?: Actor): Step[] {
    const steps: Step[] = [{
      spot: this.pick('shelf', who), walkState: 'WALKING_TO_LIBRARY', walkCarry: 'book',
      state: 'ARCHIVING', pose: 'shelve', carry: 'book', duration: 4,
    }];
    const seat = this.free('read', who);
    // Sırayla: biri yalnızca rafa yerleştirir, diğeri ardından okuma masasına geçer.
    if (this.serial++ % 2 === 0 && seat) {
      steps.push({
        spot: seat, walkState: 'WALKING_TO_LIBRARY', walkCarry: 'book',
        state: 'ARCHIVING', pose: 'read', carry: 'book', duration: 8,
      });
    }
    return steps;
  }

  // --- Yardımcılar ---------------------------------------------------------

  private endSession(): void {
    this.session.active = false;
    this.decision = null;
    this.manager.thinking = false;
    this.manager.task = '';
    this.analystTargets.clear();
    this.jobs.clear();
    for (const w of this.workers) {
      w.jobs.clear();
      if (w.actor.kind === 'analyst' && w.actor.thinking) {
        w.actor.thinking = false;
        w.actor.run(this.archivePlan(w.actor), () => w.actor.leave('service'));
      }
    }
    for (const a of this.actors.values()) if (a.kind === 'subagent' && !a.leaving) a.leave('entrance');
    this.setManager('idle');
  }

  private go(a: Actor, plan: Step[], onDone: (() => void) | null = null): void {
    a.run(plan, onDone);
    if (this.instant) a.settle();
  }

  private claimed(spotId: string, except?: Actor): boolean {
    for (const a of this.actors.values()) if (a !== except && a.claims(spotId)) return true;
    return false;
  }

  private free(kind: SpotKind, except?: Actor): string | null {
    const open = spotsOf(kind).filter((s) => !this.claimed(s.id, except));
    return open.length ? open[this.serial++ % open.length].id : null;
  }

  /** Boş durak; hepsi doluysa sırayla paylaşılan bir durak. */
  private pick(kind: SpotKind, except?: Actor): string {
    const all = spotsOf(kind);
    return this.free(kind, except) ?? all[this.serial++ % all.length].id;
  }

  /** Efektlerin çıkış/varış noktası: masası varsa masası. */
  private anchor(a: Actor): Point {
    const spot = a === this.manager ? SPOTS.get('mgr-desk') : a.desk ? SPOTS.get(a.desk) : undefined;
    return spot ? { x: spot.x, z: spot.z } : { x: a.x, z: a.z };
  }

  private fx(fx: Fx): void { if (!this.instant) this.onFx(fx); }

  private forget(a: Actor): void {
    this.actors.delete(a.id);
    this.delegators.delete(a.id);
    this.workers = this.workers.filter((w) => w.actor !== a);
  }
}
