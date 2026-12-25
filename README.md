# AI Ofis

**English** | [Türkçe](README.tr.md)

A Claude Code plugin that shows your session, subagents and commands live in a 3D isometric office. It uses no external models, fonts or CDNs.

![The office by day: agents at their desks, a technician running tests](docs/office-day.jpg)

![Night shift: the manager is waiting for a decision](docs/office-night.jpg)

*Images from the built-in sample scenario.*

"Ofis" is Turkish for "office". The interface is in English and Turkish.

Using OpenChamber? See [AI Ofis for OpenChamber](https://github.com/baranbakir/ai-ofis-openchamber).

## Install

You need Node.js.

- **Claude desktop app:** **+** next to the message box → **Plugins** → **Add marketplace** → `baranbakir/AI-Ofis`, then add **AI Ofis**.
- **Claude Code in a terminal:**

  ```text
  /plugin marketplace add baranbakir/AI-Ofis
  /plugin install ai-ofis@ai-ofis
  ```

  From Claude Code 2.1.275 on, one line is enough: `/plugin install ai-ofis --marketplace baranbakir/AI-Ofis`

Installed at user scope (the default), it works in all your folders.

## Use

Start a new session and type:

```text
/ai-ofis:ac
```

(*aç* means "open".) The office opens in the Claude app's browser pane or in your default browser. To watch a sample scenario, type `/ai-ofis:ac demo`.

The office opens in Turkish if your browser is set to Turkish, otherwise in English. The **TR** / **EN** button at the top switches the language, and your choice is remembered.

| In Claude Code | In the office |
| --- | --- |
| You send a prompt | The manager plans and thinks |
| A subagent starts / finishes | An agent arrives and takes the task / goes for a coffee break |
| Bash, PowerShell | A technician works; the result appears on the terminal |
| Permission request, question, plan approval | A "big decision" alert |
| MCP tool | That server's unit is added to the rack, or lights up |
| Writing a document (`.md`, `.txt` ...) | It is archived in the library |
| Context compaction | The analysis station runs |

- Each project folder has its own office. Two sessions open in the same folder share one office; the latest to start sends the previous team away.
- The start of your prompts, your commands and file names are visible in the office. This data only goes to `127.0.0.1`. Keep it in mind when sharing your screen.
- Claude Code has no separate hook for a granted permission. The alert clears when the approved tool finishes or at the next step.
- On older versions such as 2.1.153, the `/plugin` screen shows an error for the `Interrupt` hook. The plugin still works; only stopping with `Esc` is not reflected in the office.

### How it works

Hooks send events to a small server at `127.0.0.1:43124`. It starts with your session and shuts down after two hours without use. If the port is taken, a free one is chosen; set `AI_OFIS_PORT` to change it. A failing hook never stops Claude Code.

## Develop

```sh
npm install
npm run dev
npm run build
npm run typecheck
npm test
```

`npm run dev` serves the interface at `http://127.0.0.1:5178`. The plugin itself is in `plugin/`. `plugin/web` and `plugin/scripts/server.mjs` are generated: after changing `src`, run `npm run build` and commit them too. When releasing, raise `version` in `plugin/.claude-plugin/plugin.json`, otherwise installed copies do not update.

To try the repository without publishing it, run `claude --plugin-dir ./plugin`.

## Event types

| Type | Fields |
| --- | --- |
| `session_start` | `title` |
| `session_title` | `title` (renames the open session) |
| `session_end` | `summary` |
| `manager_state` | `state`: `planning`, `delegating`, `waiting_decision`, `idle`; `label` |
| `agent_spawn` | `id`, `name`, `role`, `department`: `research`, `dev`, `design`, `qa` |
| `agent_state` | `id`, `state`: `working`, `thinking`, `qa_review`, `coffee_break`, `library`, `idle`; `label` |
| `task_delegate` | `fromId`, `toId`, `title` |
| `decision_required` | `title`, `summary` |
| `tool_bash` | `id`, `command`, `status`: `running`, `done`, `error` |
| `tool_system` | `id`, `label`, `action`: `add_server`, `pulse`, `remove_server` |
| `thinking` | `targetId`, `active`, `summary` |
| `knowledge_archive` | `id`, `title` |

Behavior notes:

- The manager's id is `manager`. A `targetId` with no character (such as `tech`) thinks at the analysis station.
- An agent that becomes `idle` stays at its desk briefly, then leaves. It comes back if a new event arrives.
- The decision alert clears on any `manager_state` other than `waiting_decision`.
- One session is shown at a time. A new `session_start` closes the previous one.

## Commands

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the interface and the server into `plugin/` |
| `npm run bridge` | Bridge for trying events without Claude Code (port 43123) |
| `npm test` | Simulation, pathfinding, bridge and JSONL tests |
| `npm run typecheck` | TypeScript check |
| `node scripts/e2e.mjs` | End-to-end browser test (needs `npm run dev` running, and Chrome) |
| `node scripts/readme-shots.mjs` | Regenerates the images in `docs/` (same requirements) |

## Layout

- `src/shared`: event schema, session snapshot, and translations (`i18n.ts`)
- `plugin`: the Claude Code plugin (hooks, `/ai-ofis:ac`, built interface)
- `plugin/scripts/translate.mjs`: translates hooks into office events
- `src/server`: local server, HTTP/WebSocket bridge, JSONL watcher
- `src/webview/scene`: floor plan, architecture, lighting, themes, camera
- `src/webview/entities`: characters, props, server racks, effects
- `src/webview/simulation`: pathfinding, state machine, event director, demo
- `src/webview/ui`: HUD, labels, event feed

To add a room, door or desk, edit only `src/webview/scene/layout.ts`. The 3D model and the pathfinding are built from the same data.

## Send your own events

To try the office with another tool, run `npm run bridge` and `npm run dev` in separate terminals, press **Connect to live bridge** on the page, and send events:

```powershell
Invoke-RestMethod http://127.0.0.1:43123/events -Method Post -InFile examples/oturum.jsonl
```

```bash
curl http://127.0.0.1:43123/events -d '{"type":"agent_spawn","id":"a1","name":"Ada","role":"Developer","department":"dev"}'
```

The body can be a single event, an array of events, or JSON lines. To watch a JSONL file: `npm run bridge -- 43123 events.jsonl`

## License

[MIT](LICENSE). Bundled libraries are listed in [THIRD_PARTY_NOTICES.md](plugin/THIRD_PARTY_NOTICES.md).
