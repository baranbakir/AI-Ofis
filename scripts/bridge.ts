/** Claude Code olmadan olay göndermek için tek ofisli köprü: node scripts/bridge.ts [port] [olaylar.jsonl] */
import { DEFAULT_PORT } from '../src/shared/events.ts';
import { EventBridge } from '../src/server/bridge.ts';
import { EventHub } from '../src/server/hub.ts';
import { JsonlWatcher } from '../src/server/jsonlWatcher.ts';

const hub = new EventHub();
hub.onEvent((event) => console.log(JSON.stringify(event)));
const port = await new EventBridge(hub).start(Number(process.argv[2]) || DEFAULT_PORT);
console.log(`Dinleniyor: http://127.0.0.1:${port}/events`);

const file = process.argv[3];
if (file) {
  new JsonlWatcher(file, (value) => {
    const result = hub.submit(value);
    if (!result.ok) console.error(result.error);
  }, console.error).start(false);
  console.log(`İzleniyor: ${file}`);
}
