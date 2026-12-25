import './ui/style.css';
import { App } from './app.ts';
import { EventSourceLink } from './source.ts';
import { el } from './ui/dom.ts';

const root = document.getElementById('app')!;
try {
  const app = new App(root, (onMessage, onLink) => new EventSourceLink(onMessage, onLink));
  app.start();
  if (import.meta.env.DEV) Object.assign(window, { app });
} catch (error) {
  // En olası neden: WebGL kapalı (uzak masaüstü, donanım hızlandırma devre dışı).
  root.replaceChildren(el('div', 'fatal', el('strong', '', 'AI Ofis açılamadı'), el('p', '', (error as Error).message)));
  throw error;
}
