/** Ofisi açar ve adresini yazar: node ac.mjs --data <klasör> --session <id> [--yalniz-adres] [demo] */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ensureServer, roomOf } from './office.mjs';
import { Notes } from './translate.mjs';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const data = option('--data');
const session = String(option('--session') ?? '').replace(/[^\w-]/g, '_');

// Klasör sonradan değişmiş olabilir; oturumun asıl projesini hook kaydından öğren.
const room = new Notes(path.join(data, 'oturumlar', session || '_')).get('room')?.room ?? roomOf(process.cwd());
const { port } = await ensureServer(data);
const url = `http://127.0.0.1:${port}/?proje=${room}${args.includes('demo') ? '&demo' : ''}`;

if (!args.includes('--yalniz-adres')) {
  const [command, rest] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(command, rest, { detached: true, stdio: 'ignore' });
  child.on('error', () => console.log('The browser could not be opened; open the address yourself.'));
  child.unref();
}
console.log(url);
