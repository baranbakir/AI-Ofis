/** 20x20 çizgi ikonlar. Tümü bu dosyadaki sabit yollardan üretilir. */
const PATHS = {
  stop: 'M5 5h10v10H5z',
  sun: 'M10 6.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM10 2v1.8M10 16.2V18M2 10h1.8M16.2 10H18M4.3 4.3l1.3 1.3M14.4 14.4l1.3 1.3M4.3 15.7l1.3-1.3M14.4 5.6l1.3-1.3',
  moon: 'M16 11.8A6.5 6.5 0 018.2 4a6.5 6.5 0 107.8 7.8z',
  server: 'M3 4h14v5H3zM3 11h14v5H3zM6 6.5h.01M6 13.5h.01M9 6.5h5M9 13.5h5',
  agent: 'M10 3a3 3 0 100 6 3 3 0 000-6zM4 17c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5',
  list: 'M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01',
  chevron: 'M5 8l5 5 5-5',
  close: 'M5 5l10 10M15 5L5 15',
  alert: 'M10 3l8 14H2zM10 8v4M10 14.5h.01',
  terminal: 'M3 4h14v12H3zM6 8l2.5 2L6 12M10.5 12.5H14',
  bulb: 'M7.5 14.5h5M8.3 17h3.4M10 2.8a5 5 0 00-3 9c.6.5 1 1.1 1 1.9h4c0-.8.4-1.4 1-1.9a5 5 0 00-3-9z',
  book: 'M10 5.5C8 4 5.5 4 3 4.5V16c2.5-.5 5-.5 7 1 2-1.5 4.5-1.5 7-1V4.5C14.500 4 12 4 10 5.5zM10 5.500V17',
  cup: 'M4 7h10v5a4 4 0 01-4 4H8a4 4 0 01-4-4zM14 8.500h1.500a2 2 0 010 4H14M7 2.500V4.500M11 2.500V4.500',
  arrow: 'M3 10h13M11 5l5 5-5 5',
  flag: 'M5 17V3M5 4h10l-2 3.500 2 3.500H5',
  check: 'M4 10.500l4 4 8-9',
  desk: 'M2 9h16M4 9v7M16 9v7M7 3.500h6v4H7z',
  cube: 'M10 2.500l7 3.700v7.600l-7 3.700-7-3.700V6.200zM3 6.200l7 3.800 7-3.800M10 10v7.500',
  tag: 'M3 3h7l7 7-7 7-7-7zM6.500 6.500h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
