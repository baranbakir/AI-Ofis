/** Gündüz (0) ile gece mesaisi (1) arasında yumuşak geçen tek değer. */
export type ThemeName = 'day' | 'night';

export class Theme {
  /** 0 gündüz, 1 gece. */
  t = 0;
  name: ThemeName = 'day';
  private listeners: ((t: number) => void)[] = [];

  onChange(fn: (t: number) => void): void {
    this.listeners.push(fn);
    fn(this.t);
  }

  set(name: ThemeName, instant = false): void {
    this.name = name;
    if (instant) this.apply(name === 'night' ? 1 : 0);
  }

  update(dt: number): void {
    const goal = this.name === 'night' ? 1 : 0;
    if (this.t === goal) return;
    const step = dt / 0.9;
    this.apply(goal > this.t ? Math.min(goal, this.t + step) : Math.max(goal, this.t - step));
  }

  private apply(t: number): void {
    this.t = t;
    for (const fn of this.listeners) fn(t);
  }
}

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
