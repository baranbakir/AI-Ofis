import * as THREE from 'three';
import { ZONES } from '../scene/layout.ts';
import type { Actor } from '../simulation/actor.ts';
import { el, setText } from './dom.ts';

const BUBBLE_TIME = 4.2;

interface Tag { root: HTMLElement; name: HTMLElement; bubble: HTMLElement; seen: string; left: number }

const COLORS = { manager: '#d99a2b', technician: '#f0802a', analyst: '#27a9c4', archivist: '#a8743f' } as const;

export function actorColor(a: Actor): string {
  return a.kind === 'subagent' ? `#${ZONES[a.dept ?? 'dev'].color.toString(16).padStart(6, '0')}` : COLORS[a.kind];
}

/** Karakterlerin üstündeki isim etiketi ve kısa süreli etkinlik balonu (DOM). */
export class Labels {
  readonly root = el('div', 'labels');
  enabled = true;
  private tags = new Map<string, Tag>();
  private point = new THREE.Vector3();

  update(dt: number, actors: Iterable<Actor>, camera: THREE.Camera, width: number, height: number, selected: string | null, hovered: string | null): void {
    const live = new Set<string>();
    for (const a of actors) {
      live.add(a.id);
      let tag = this.tags.get(a.id);
      if (!tag) {
        const name = el('span', 'who', a.name), bubble = el('span', 'bubble');
        tag = { root: el('div', `tag ${a.kind}`, bubble, name), name, bubble, seen: a.lastEvent, left: 0 };
        this.root.append(tag.root);
        this.tags.set(a.id, tag);
      }
      setText(tag.name, a.name);
      tag.root.style.setProperty('--c', actorColor(a));
      if (a.lastEvent !== tag.seen) { tag.seen = a.lastEvent; tag.left = a.lastEvent ? BUBBLE_TIME : 0; }
      tag.left -= dt;
      const focus = a.id === selected || a.id === hovered;
      const show = (this.enabled || focus) && a.presence > 0.5;
      tag.root.classList.toggle('on', show);
      tag.root.classList.toggle('focus', focus);
      const talk = !!a.lastEvent && (focus || tag.left > 0);
      if (talk) setText(tag.bubble, a.lastEvent);
      tag.root.classList.toggle('talk', talk);
      if (!show) continue;

      const head = (a.seat > 0 ? a.seat + 0.08 : 0.44) + (a.thinking ? 1.62 : 1.02);
      this.point.set(a.x, head, a.z).project(camera);
      const x = (this.point.x * 0.5 + 0.5) * width, y = (0.5 - this.point.y * 0.5) * height;
      tag.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      tag.root.style.zIndex = String((focus ? 20000 : talk ? 10000 : 0) + Math.round(y));
    }
    for (const [id, tag] of this.tags) if (!live.has(id)) { tag.root.remove(); this.tags.delete(id); }
  }
}
