import './ui/style.css';
import { getLang, langOf, setLang, t } from '../shared/i18n.ts';
import { App } from './app.ts';
import { EventSourceLink } from './source.ts';
import { el } from './ui/dom.ts';

const LANG_KEY = 'ai-ofis-dil';

function stored(): string | null {
  try { return localStorage.getItem(LANG_KEY); } catch { return null; }
}

/** Yazılar kurulurken çizildiği için sayfa yenilenir; ofisin hali sunucudan geri gelir. */
function switchLang(): void {
  try { localStorage.setItem(LANG_KEY, getLang() === 'tr' ? 'en' : 'tr'); } catch { return; }
  location.reload();
}

setLang(langOf(stored() ?? navigator.language));
const root = document.getElementById('app')!;
try {
  const app = new App(root, (onMessage, onLink) => new EventSourceLink(onMessage, onLink), switchLang);
  app.start();
  if (import.meta.env.DEV) Object.assign(window, { app });
} catch (error) {
  // En olası neden: WebGL kapalı (uzak masaüstü, donanım hızlandırma devre dışı).
  root.replaceChildren(el('div', 'fatal', el('strong', '', t('AI Ofis açılamadı')), el('p', '', (error as Error).message)));
  throw error;
}
