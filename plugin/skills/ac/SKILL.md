---
description: Opens AI Ofis and shows this session live in the 3D office. Add "demo" to play the sample scenario.
argument-hint: "[demo]"
disable-model-invocation: true
allowed-tools: Bash(node *)
---

The user wants to open AI Ofis. Requested mode: "$ARGUMENTS"

1. If you have the browser pane tools (`mcp__Claude_Browser__preview_start`), run:

   `node "${CLAUDE_PLUGIN_ROOT}/scripts/ac.mjs" --data "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}" --yalniz-adres $ARGUMENTS`

   Open the address it prints with `preview_start` (`url`). If the pane cannot be opened, go to step 2.

2. Without those tools, run the same command without `--yalniz-adres`; it opens the office in the user's default browser.

Then say in one sentence, in the user's language, that the office is open and give its address. Do nothing else. If the command fails, report the error as is.
