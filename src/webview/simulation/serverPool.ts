import { SERVER_RACKS, SLOTS_PER_RACK } from '../scene/layout.ts';
import { t } from '../../shared/i18n.ts';

export interface ServerUnit {
  id: string;
  label: string;
  /** null: kapasite dolu, yük mevcut raflara biner. */
  slot: number | null;
  /** 0..1, son tetiklemeden kalan etkinlik. */
  activity: number;
  lastEvent: string;
}

/** Yuvalar göz hizasından başlayarak dolar. */
const FILL_ORDER = [3, 2, 4, 1, 0];

export const CAPACITY = SERVER_RACKS * SLOTS_PER_RACK;

/** Sunucu kimliklerini raf yuvalarına yerleştirir; kapasite aşımını ısıya çevirir. */
export class ServerPool {
  readonly units = new Map<string, ServerUnit>();
  /** 0 soğuk, 1 tam yük. Yumuşatılmış değer. */
  heat = 0;

  add(id: string, label: string): ServerUnit {
    const existing = this.units.get(id);
    if (existing) {
      existing.label = label;
      return this.touch(existing, t('Yeniden yapılandırıldı'));
    }
    const unit: ServerUnit = { id, label, slot: this.freeSlot(), activity: 0, lastEvent: '' };
    this.units.set(id, unit);
    return this.touch(unit, unit.slot === null ? t('Kapasite dolu: yük paylaştırıldı') : t('Rafa takıldı'));
  }

  pulse(id: string, label: string): ServerUnit | null {
    const unit = this.units.get(id);
    return unit ? this.touch(unit, label) : null;
  }

  remove(id: string): ServerUnit | null {
    const unit = this.units.get(id);
    if (!unit) return null;
    this.units.delete(id);
    if (unit.slot !== null) {
      const waiting = [...this.units.values()].find((u) => u.slot === null);
      if (waiting) { waiting.slot = unit.slot; this.touch(waiting, t('Boşalan yuvaya takıldı')); }
    }
    return unit;
  }

  get overflow(): number {
    let n = 0;
    for (const u of this.units.values()) if (u.slot === null) n++;
    return n;
  }

  update(dt: number): void {
    let activity = 0;
    for (const u of this.units.values()) {
      u.activity = Math.max(0, u.activity - dt / 4);
      activity += u.activity;
    }
    const mounted = this.units.size - this.overflow;
    const target = Math.min(1, (mounted / CAPACITY) * 0.45 + this.overflow * 0.12 + Math.min(0.2, activity * 0.05));
    this.heat += (target - this.heat) * (1 - Math.exp(-dt * 1.5));
  }

  clear(): void { this.units.clear(); this.heat = 0; }

  private touch(unit: ServerUnit, event: string): ServerUnit {
    unit.activity = 1;
    unit.lastEvent = event;
    return unit;
  }

  /** Önce en boş rafı doldurur; ünitelerin raflara dengeli dağılması için. */
  private freeSlot(): number | null {
    const used = new Set([...this.units.values()].map((u) => u.slot));
    let best: number | null = null, bestCount = SLOTS_PER_RACK;
    for (let rack = 0; rack < SERVER_RACKS; rack++) {
      const slots = FILL_ORDER.map((i) => rack * SLOTS_PER_RACK + i);
      const count = slots.filter((s) => used.has(s)).length;
      if (count < bestCount) { bestCount = count; best = slots.find((s) => !used.has(s))!; }
    }
    return best;
  }
}
