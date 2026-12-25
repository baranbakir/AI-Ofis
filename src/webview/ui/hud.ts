import type { Projection, ViewName } from '../scene/cameraRig.ts';
import type { ThemeName } from '../scene/theme.ts';
import type { Tone } from './describe.ts';
import { button, el, setText } from './dom.ts';
import { icon, type IconName } from './icons.ts';
import { getLang, t, type Text } from '../../shared/i18n.ts';

export interface HudActions {
  stopDemo(): void;
  setSpeed(speed: number): void;
  setTheme(theme: ThemeName): void;
  flyTo(view: ViewName): void;
  setProjection(p: Projection): void;
  setLabels(on: boolean): void;
  /** Yalnızca tarayıcı modunda; canlı köprüye bağlanır ya da bağlantıyı keser. */
  toggleLive: () => void;
  clearSelection(): void;
  /** Verilmezse dil düğmesi görünmez; OpenChamber'da dil uygulamadan gelir. */
  switchLang?: () => void;
}

export interface Connection { state: 'off' | 'wait' | 'on'; text: string }
export interface Detail { icon: IconName; title: string; subtitle: string; state: string; color: string; rows: [string, string][] }

const VIEWS: [ViewName, Text][] = [
  ['overview', 'Genel Bakış'], ['manager', 'Müdür'], ['departments', 'Departmanlar'],
  ['tech', 'Teknik Oda'], ['library', 'Kütüphane'], ['coffee', 'Kahve Köşesi'],
];
const SPEEDS = [1, 2, 4];
const FEED_LIMIT = 20;

/** Sahnenin üzerindeki ince arayüz katmanı. */
export class Hud {
  readonly root = el('div', 'hud');
  private bar: HTMLElement;
  private cameras: HTMLElement;
  /** Yalnızca `?demo` ile açılan örnek senaryo oynarken görünür. */
  private demo: HTMLButtonElement;
  private speeds: HTMLButtonElement[];
  private theme: HTMLButtonElement;
  private themeIcon = el('span', 'swap');
  private themeText = el('span', 'wide');
  private views = new Map<ViewName, HTMLButtonElement>();
  private projection: HTMLButtonElement;
  private projectionText = el('span', 'wide');
  private labels: HTMLButtonElement;
  private servers = el('b', '', '0');
  private agents = el('b', '', '0');
  private title = el('span', 'session', t('Açık oturum yok'));
  private link: HTMLElement;
  private linkText = el('span');
  private feed = el('section', 'panel feed');
  private list = el('ol', 'rows');
  private empty = el('p', 'empty', t('Henüz olay yok. Oturumda bir şey olduğunda burada görünür.'));
  private last = el('span', 'last');
  private decision = el('section', 'panel decision');
  private decisionTitle = el('strong');
  private decisionText = el('p');
  private card = el('section', 'panel card');
  private cardKey = '';
  private dismissed = '';

  constructor(actions: HudActions) {
    this.demo = button('btn demo', t('Demoyu durdur'), actions.stopDemo, icon('stop'), t('Demoyu durdur'));
    this.demo.hidden = true;
    this.speeds = SPEEDS.map((s) => button('seg', t('Hız {0}x', s), () => { this.setSpeed(s); actions.setSpeed(s); }, `${s}x`));
    this.theme = button('btn panel theme', '', () => actions.setTheme(this.theme.dataset.next as ThemeName), this.themeIcon, this.themeText);
    this.labels = button('btn icon', t('İsim etiketleri'), () => {
      const on = this.labels.getAttribute('aria-pressed') !== 'true';
      this.labels.setAttribute('aria-pressed', String(on));
      actions.setLabels(on);
    }, icon('tag'));
    this.labels.setAttribute('aria-pressed', 'true');

    const bar = el('nav', 'panel bar',
      this.demo,
      el('div', 'group', ...this.speeds),
      el('div', 'count', icon('server'), this.servers, el('span', 'wide', t('sunucu'))),
      el('div', 'count', icon('agent'), this.agents, el('span', 'wide', t('aktif ajan'))),
      this.labels,
    );
    if (actions.switchLang) {
      const [code, name] = getLang() === 'tr' ? ['en', 'English'] : ['tr', 'Türkçe'];
      const b = button('btn', name, actions.switchLang, code.toUpperCase());
      b.lang = code;
      bar.append(b);
    }
    bar.setAttribute('aria-label', t('Kontroller'));
    this.bar = bar;

    this.link = button('link', t('Canlı köprüye bağlan'), actions.toggleLive, el('i'), this.linkText);
    const brand = el('header', 'panel brand', el('h1', '', 'AI Ofis'), this.title, this.link);

    this.projection = button('btn', '', () => {
      const next = this.projection.dataset.next as Projection;
      this.setProjection(next);
      actions.setProjection(next);
    }, icon('cube'), this.projectionText);
    const cameras = el('nav', 'panel cameras');
    cameras.setAttribute('aria-label', t('Kamera kısayolları'));
    this.cameras = cameras;
    for (const [name, label] of VIEWS) {
      const b = button('btn', `${t(label)} (${this.views.size + 1})`, () => actions.flyTo(name), t(label));
      this.views.set(name, b);
      cameras.append(b);
    }
    cameras.append(el('span', 'rule'), this.projection);

    const toggle = button('feedhead', t('Olay akışını aç ya da kapat'), () => this.setFeed(this.feed.classList.contains('closed')),
      icon('list'), el('span', 'name', t('Olay akışı')), this.last, el('span', 'chev', icon('chevron')));
    this.feed.append(toggle, this.list, this.empty);
    this.feedToggle = toggle;

    this.decision.setAttribute('role', 'status');
    this.decision.append(
      el('span', 'badge', icon('alert')),
      el('div', '', el('small', '', t('Büyük karar bekleniyor')), this.decisionTitle, this.decisionText),
      button('btn icon', t('Kartı kapat'), () => { this.dismissed = this.decisionTitle.textContent ?? ''; this.decision.hidden = true; }, icon('close')),
    );
    this.decision.hidden = true;
    this.card.hidden = true;
    this.closeCard = button('btn icon close', t('Seçimi kapat'), actions.clearSelection, icon('close'));

    this.root.append(brand, bar, this.theme, this.decision, this.card, cameras, this.feed);
    this.setSpeed(1);
    this.setProjection('iso');
    this.setView('overview');
    this.setFeed(innerWidth > 1275);
  }
  private feedToggle: HTMLButtonElement;
  private closeCard: HTMLButtonElement;

  /** Üst bar ile alt kısayolların sahneden kapattığı yükseklik. */
  insets(): { top: number; bottom: number } {
    return { top: this.bar.offsetTop + this.bar.offsetHeight, bottom: this.root.clientHeight - this.cameras.offsetTop };
  }

  setDemo(running: boolean): void {
    this.demo.hidden = !running;
  }

  setSpeed(speed: number): void {
    this.speeds.forEach((b, i) => b.setAttribute('aria-pressed', String(SPEEDS[i] === speed)));
  }

  setTheme(name: ThemeName): void {
    document.documentElement.dataset.theme = name;
    const next = name === 'day' ? 'night' : 'day';
    const label = next === 'night' ? t('Gece mesaisi') : t('Gündüz');
    this.theme.dataset.next = next;
    this.theme.title = t('{0} temasına geç', getLang() === 'en' ? label.toLowerCase() : label);
    this.theme.setAttribute('aria-label', this.theme.title);
    this.themeIcon.replaceChildren(icon(next === 'night' ? 'moon' : 'sun'));
    setText(this.themeText, label);
  }

  setView(view: ViewName | null): void {
    for (const [name, b] of this.views) b.setAttribute('aria-pressed', String(name === view));
  }

  setProjection(p: Projection): void {
    this.projection.dataset.next = p === 'iso' ? 'perspective' : 'iso';
    const label = p === 'iso' ? t('İzometrik') : t('Perspektif');
    setText(this.projectionText, label);
    this.projection.title = t('{0} kamera. Değiştirmek için tıklayın.', label);
    this.projection.setAttribute('aria-label', this.projection.title);
  }

  setConnection(c: Connection): void {
    this.link.dataset.state = c.state;
    setText(this.linkText, c.text);
  }

  setCounts(servers: number, overflow: number, agents: number): void {
    setText(this.servers, overflow ? `${servers - overflow}+${overflow}` : String(servers));
    setText(this.agents, String(agents));
  }

  setSession(title: string): void { setText(this.title, title); this.title.title = title; }

  setDecision(d: { title: string; summary: string } | null): void {
    if (!d) { this.decision.hidden = true; this.dismissed = ''; return; }
    setText(this.decisionTitle, d.title);
    setText(this.decisionText, d.summary);
    this.decision.hidden = d.title === this.dismissed;
  }

  log(name: IconName, text: string, tone: Tone): void {
    const time = new Date().toLocaleTimeString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const line = el('span', 'text', text);
    line.title = text;
    const row = el('li', tone, icon(name), line, el('time', '', time));
    this.list.prepend(row);
    while (this.list.children.length > FEED_LIMIT) this.list.lastElementChild!.remove();
    setText(this.last, text);
    this.empty.hidden = true;
  }

  clearLog(): void {
    this.list.replaceChildren();
    setText(this.last, '');
    this.empty.hidden = false;
  }

  setDetail(d: Detail | null): void {
    const key = JSON.stringify(d);
    if (key === this.cardKey) return;
    this.cardKey = key;
    this.card.hidden = !d;
    if (!d) return;
    const badge = el('span', 'badge', icon(d.icon));
    badge.style.setProperty('--c', d.color);
    const rows = el('dl');
    for (const [k, v] of d.rows) if (v) rows.append(el('dt', '', k), el('dd', '', v));
    this.card.replaceChildren(
      el('header', '', badge, el('div', '', el('strong', '', d.title), el('small', '', d.subtitle)), this.closeCard),
      el('p', 'state', d.state), rows,
    );
  }

  private setFeed(open: boolean): void {
    this.feed.classList.toggle('closed', !open);
    this.feedToggle.setAttribute('aria-expanded', String(open));
  }
}
