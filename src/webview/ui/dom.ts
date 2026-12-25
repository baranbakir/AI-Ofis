type Child = Node | string | null | false;

/** Küçük DOM yardımcısı. Metinler hep metin düğümü olur; olay verisi HTML olarak yorumlanmaz. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const c of children) if (c) node.append(c);
  return node;
}

export function button(className: string, label: string, onClick: () => void, ...children: Child[]): HTMLButtonElement {
  const b = el('button', className, ...children);
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
