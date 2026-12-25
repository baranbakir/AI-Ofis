import * as THREE from 'three';
import type { Department } from '../../shared/events.ts';
import type { TerminalLine } from '../simulation/director.ts';
import { t, type Text } from '../../shared/i18n.ts';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const MONO = 'Consolas, Menlo, "DejaVu Sans Mono", monospace';

/** Her çalıştırmada aynı görünen sözde rastgele üreteç. */
export function random(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}

function texture(ctx: CanvasRenderingContext2D, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const shade = (rgb: [number, number, number], k: number) => `rgb(${rgb.map((v) => Math.round(Math.min(255, v * k))).join()})`;

/** Şaşırtmalı parke; `base` ortalama renk. */
export function planks(base: [number, number, number], seed: number, contrast = 0.12): THREE.CanvasTexture {
  const ctx = canvas(512, 512);
  const rnd = random(seed);
  const rows = 8, h = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 256;
    const wrapped: [number, number, string][] = [];
    while (x < 512) {
      const w = 170 + rnd() * 90;
      wrapped.push([x, w, shade(base, 1 - contrast / 2 + rnd() * contrast)]);
      x += w;
    }
    for (const [px, w, color] of wrapped) {
      ctx.fillStyle = color;
      ctx.fillRect(px, r * h, w, h);
      ctx.strokeStyle = 'rgba(60,35,15,.07)';
      for (let i = 0; i < 4; i++) {
        const y = r * h + 6 + rnd() * (h - 12);
        ctx.beginPath();
        ctx.moveTo(px, y);
        ctx.bezierCurveTo(px + w / 3, y + rnd() * 6 - 3, px + (w * 2) / 3, y + rnd() * 6 - 3, px + w, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(40,22,8,.28)';
      ctx.fillRect(px, r * h, 1.5, h);
    }
    ctx.fillStyle = 'rgba(40,22,8,.28)';
    ctx.fillRect(0, r * h, 512, 1.5);
  }
  return texture(ctx, true);
}

export function terrazzo(): THREE.CanvasTexture {
  const ctx = canvas(512, 512);
  const rnd = random(11);
  ctx.fillStyle = '#d9d5cc';
  ctx.fillRect(0, 0, 512, 512);
  const chips = ['#bdb6a8', '#c9c2b6', '#a9a89f', '#e8e4db', '#c4ad93', '#b3bbbd'];
  for (let i = 0; i < 620; i++) {
    ctx.fillStyle = chips[Math.floor(rnd() * chips.length)];
    ctx.save();
    ctx.translate(rnd() * 512, rnd() * 512);
    ctx.rotate(rnd() * 6);
    ctx.fillRect(0, 0, 3 + rnd() * 8, 2 + rnd() * 5);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(90,84,74,.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);
  return texture(ctx, true);
}

export function tiles(a: string, b: string, grout: string): THREE.CanvasTexture {
  const ctx = canvas(256, 256);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = (i + Math.floor(i / 2)) % 2 ? a : b;
    ctx.fillRect((i % 2) * 128, Math.floor(i / 2) * 128, 128, 128);
  }
  ctx.strokeStyle = grout;
  ctx.lineWidth = 3;
  for (let i = 0; i <= 2; i++) {
    ctx.strokeRect(i * 128, -4, 0.01, 264);
    ctx.strokeRect(-4, i * 128, 264, 0.01);
  }
  return texture(ctx, true);
}

export function techFloor(): THREE.CanvasTexture {
  const ctx = canvas(256, 256);
  ctx.fillStyle = '#39434f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#232b35';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(150,175,200,.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.fillStyle = '#2b343f';
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    ctx.beginPath();
    ctx.arc(48 + x * 40, 48 + y * 40, 4, 0, 7);
    ctx.fill();
  }
  return texture(ctx, true);
}

/** Camdaki çapraz ışık yansıması. */
export function glassStreaks(): THREE.CanvasTexture {
  const ctx = canvas(256, 256);
  ctx.fillStyle = 'rgb(105,105,105)';
  ctx.fillRect(0, 0, 256, 256);
  for (const [x, w, a] of [[20, 34, 0.55], [70, 10, 0.4], [170, 18, 0.35]]) {
    for (const shift of [-256, 0, 256]) {
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.moveTo(x + shift, 256);
      ctx.lineTo(x + shift + 256, 0);
      ctx.lineTo(x + shift + 256 + w, 0);
      ctx.lineTo(x + shift + w, 256);
      ctx.fill();
    }
  }
  const t = texture(ctx, true);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function radialGlow(): THREE.CanvasTexture {
  const ctx = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,.42)');
  g.addColorStop(0.65, 'rgba(255,255,255,.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texture(ctx);
}

/** Zemine yazılan bölge adı. En-boy oranı 8:1. */
export function floorText(text: string, large = false): THREE.CanvasTexture {
  const ctx = canvas(1024, 128);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = large ? '18px' : '6px';
  let size = large ? 112 : 78;
  do ctx.font = `700 ${size}px ${FONT}`; while (ctx.measureText(text).width > 1000 && --size > 20);
  ctx.fillText(text, 512, 68);
  return texture(ctx);
}

const INK: Record<Department, [string, string[]]> = {
  research: ['#0f2238', ['#7ab8ff', '#cfe4ff', '#4d86c6', '#f0c674']],
  dev: ['#0f1f1b', ['#7ee2a8', '#c5cdd3', '#e3b56a', '#7fb7f0', '#d48bd0']],
  design: ['#fdf3f4', ['#e0617e', '#f2a65a', '#5aa9e6', '#7fc8a9']],
  qa: ['#1c1730', ['#b49bf5', '#6fdc9f', '#d9d3ee', '#f08a8a']],
};

/** Departmana özgü, dikey kayan ekran içeriği. */
export function screenContent(dept: Department): THREE.CanvasTexture {
  const ctx = canvas(256, 256);
  const [bg, ink] = INK[dept];
  const rnd = random(dept.length * 97);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  const color = () => ink[Math.floor(rnd() * ink.length)];
  if (dept === 'design') {
    for (let i = 0; i < 4; i++) {
      const y = i * 64;
      ctx.fillStyle = color(); ctx.fillRect(12, y + 8, 92, 48);
      ctx.fillStyle = color(); ctx.beginPath(); ctx.arc(142, y + 32, 22, 0, 7); ctx.fill();
      ctx.fillStyle = '#d8c7cb';
      ctx.fillRect(176, y + 14, 66, 9); ctx.fillRect(176, y + 30, 50, 7); ctx.fillRect(176, y + 43, 58, 7);
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const y = i * 16 + 5;
      let x = 12;
      if (dept === 'qa') {
        ctx.fillStyle = rnd() < 0.85 ? ink[1] : ink[3];
        ctx.fillRect(x, y, 9, 8);
        x += 18;
      } else if (dept === 'dev') x += Math.floor(rnd() * 4) * 14;
      const words = 1 + Math.floor(rnd() * 4);
      for (let w = 0; w < words && x < 225; w++) {
        const width = Math.min(240 - x, 18 + rnd() * 48);
        ctx.fillStyle = color();
        ctx.fillRect(x, y, width, 7);
        x += width + 8;
      }
    }
  }
  const t = texture(ctx, true);
  t.repeat.set(1, 0.62);
  return t;
}

const TONES: Record<TerminalLine['tone'], string> = { command: '#e8f4ff', output: '#7f93a6', ok: '#58e08f', error: '#ff7b72' };
const CHATTER: Text[] = ['çözümleniyor…', 'okunuyor: src/', 'yazılıyor: dist/', 'bağlantı kuruldu', 'önbellek güncel', 'paketler denetleniyor', '128 modül işlendi', 'denetim sürüyor…'];

/** Gerçek komutları gösteren akan terminal. */
export class TerminalScreen {
  readonly texture: THREE.CanvasTexture;
  private ctx = canvas(384, 224);
  private extra: { text: string; after: number }[] = [];
  private clock = 0;
  private spinner = 0;
  private wasBusy = true;
  private seen = 0;

  constructor() {
    this.texture = texture(this.ctx);
    this.draw([], false);
  }

  update(dt: number, lines: TerminalLine[], busy: boolean): void {
    const changed = lines.length !== this.seen;
    this.clock += dt;
    if (!changed && busy === this.wasBusy && !(busy && this.clock > 0.16)) return;
    if (lines.length < this.seen) this.extra = [];
    this.seen = lines.length;
    this.wasBusy = busy;
    this.clock = 0;
    this.spinner++;
    if (busy && this.spinner % 5 === 0) {
      this.extra.push({ text: t(CHATTER[(this.spinner / 5) % CHATTER.length]), after: lines.length });
      if (this.extra.length > 10) this.extra.shift();
    }
    this.draw(lines, busy);
  }

  private draw(lines: TerminalLine[], busy: boolean): void {
    const { ctx } = this;
    ctx.fillStyle = '#0a1017';
    ctx.fillRect(0, 0, 384, 224);
    ctx.fillStyle = '#16212c';
    ctx.fillRect(0, 0, 384, 24);
    ['#ff6b61', '#f5bf4f', '#61c554'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(16 + i * 18, 12, 5, 0, 7);
      ctx.fill();
    });
    const rows: { text: string; color: string }[] = [];
    for (let i = 0; i <= lines.length; i++) {
      for (const e of this.extra) if (e.after === i) rows.push({ text: '  ' + e.text, color: TONES.output });
      if (i < lines.length) rows.push({ text: lines[i].text, color: TONES[lines[i].tone] });
    }
    ctx.font = `19px ${MONO}`;
    ctx.textBaseline = 'top';
    const view = rows.slice(-7);
    view.forEach((r, i) => {
      ctx.fillStyle = r.color;
      ctx.fillText(r.text.slice(0, 34), 12, 34 + i * 25);
    });
    if (busy) {
      ctx.fillStyle = '#58e08f';
      ctx.fillRect(12 + (this.spinner % 14) * 26, 215, 26, 4);
    } else {
      ctx.fillStyle = '#4b5d6e';
      if (view.length < 7) ctx.fillText('$ _', 12, 34 + view.length * 25);
    }
    this.texture.needsUpdate = true;
  }
}

/** Teknik kanattaki analiz panosu: düşünme sırasında canlanan düğüm ağı. */
export class AnalysisBoard {
  readonly texture: THREE.CanvasTexture;
  private ctx = canvas(512, 256);
  private nodes: { x: number; y: number; links: number[] }[] = [];
  private clock = 1;
  private time = 0;
  private level = 0;
  private drawn = -1;

  constructor() {
    this.texture = texture(this.ctx);
    const rnd = random(23);
    for (let i = 0; i < 15; i++) {
      this.nodes.push({ x: 40 + (i % 5) * 108 + rnd() * 34 - 17, y: 74 + Math.floor(i / 5) * 62 + rnd() * 26 - 13, links: [] });
      if (i % 5 < 4) this.nodes[i].links.push(i + 1);
      if (i < 10) this.nodes[i].links.push(i + 5 - (rnd() < 0.4 && i % 5 > 0 ? 1 : 0));
    }
  }

  /** @returns 0..1 parlaklık */
  update(dt: number, active: boolean): number {
    this.level += ((active ? 1 : 0) - this.level) * (1 - Math.exp(-dt * 4));
    this.time += dt;
    this.clock += dt;
    const settled = this.level < 0.01;
    if (this.clock > 0.08 && !(settled && this.drawn === 0)) {
      this.clock = 0;
      this.draw();
      this.drawn = settled ? 0 : 1;
    }
    return this.level;
  }

  private draw(): void {
    const { ctx, level } = this;
    ctx.fillStyle = '#0d1a26';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = `rgba(120,225,245,${0.35 + level * 0.65})`;
    ctx.font = `600 24px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(level > 0.4 ? t('ANALİZ SÜRÜYOR') : t('ANALİZ PANOSU'), 22, 28);
    const pulse = (this.time * 0.45) % 1;
    for (const [i, n] of this.nodes.entries()) {
      for (const j of n.links) {
        const m = this.nodes[j];
        ctx.strokeStyle = `rgba(90,190,220,${0.16 + level * 0.34})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        if (level > 0.1) {
          const p = (pulse + i * 0.137) % 1;
          ctx.fillStyle = `rgba(255,214,120,${level})`;
          ctx.beginPath();
          ctx.arc(n.x + (m.x - n.x) * p, n.y + (m.y - n.y) * p, 4, 0, 7);
          ctx.fill();
        }
      }
    }
    for (const [i, n] of this.nodes.entries()) {
      const beat = 0.5 + 0.5 * Math.sin(this.time * 3 + i * 1.7);
      ctx.fillStyle = `rgba(130,235,250,${0.3 + level * (0.35 + beat * 0.35)})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 8 + level * beat * 4, 0, 7);
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }
}

/** Müdür odasındaki duvar ekranı: oturum adı ve durum. */
export class StatusScreen {
  readonly texture: THREE.CanvasTexture;
  private ctx = canvas(640, 320);
  private key = '';

  constructor() { this.texture = texture(this.ctx); }

  update(title: string, state: string, detail: string, color: string): void {
    const key = [title, state, detail, color].join('|');
    if (key === this.key) return;
    this.key = key;
    const { ctx } = this;
    ctx.fillStyle = '#111c2b';
    ctx.fillRect(0, 0, 640, 320);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 14, 320);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#9fb2c8';
    ctx.font = `500 34px ${FONT}`;
    ctx.fillText(fit(ctx, title, 570), 44, 68);
    ctx.fillStyle = color;
    let size = 78;
    do ctx.font = `700 ${size}px ${FONT}`; while (ctx.measureText(state).width > 570 && --size > 30);
    ctx.fillText(state, 42, 168);
    ctx.fillStyle = '#e6edf5';
    ctx.font = `500 36px ${FONT}`;
    ctx.fillText(fit(ctx, detail, 570), 44, 244);
    this.texture.needsUpdate = true;
  }
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let s = text;
  while (s && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}
