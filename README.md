# OpenCode Deck

A floating workspace card for OpenCode Desktop. Keeps your active project, editor launcher, per-project scripts, and connected provider usage one click away in the top-right corner of the session view.

## Features

- **Project switcher**: Displays the current host and project folder, reveals the folder in your file manager, switches between known projects, and adds new projects. Projects with idle threads show an expand dropdown to jump straight into an existing thread.
- **Open in editor**: Launches the active project in your preferred installed editor (defaults to VS Code when installed) and remembers the last editor you picked.
- **Project scripts**: Add, edit, delete, and run custom shell commands per project. Scripts persist across restarts and run in a terminal tab of the active session.
- **Provider usage**: Shows compact OpenCode Go allowance bars (5-hour, weekly, monthly) with inline reset times, OpenCode Console budgets when configured, and today's local step and token activity for every connected provider. OpenAI links directly to ChatGPT usage.
- **Stay out of the way**: Only shows in active threads (root session views). Auto-hides on Settings, Automations, Home, new session drafts, subagent views, right-hand side panels (Review, Files, Terminal, Browser, Media, Context), dialogs, and narrow windows, and returns automatically when back in a thread. Usage updates silently in the background.

## Install

Add the repository to `plugins` in your global `~/.config/opencode/opencode.json`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "github:orkuhh/opencode-deck"
  ]
}
```

OpenCode loads the plugin live without a restart. OpenCode Desktop will prompt once to approve the plugin's requested capabilities.

## Usage

Toggle Deck using any of:

- The **Workspace deck** icon in the session header
- The host pill in the sidebar footer / titlebar
- `Ctrl+Alt+P` (`Cmd+Alt+P` on macOS)
- `/deck` in the prompt or **Workspace deck** in the command palette

Hover the top-right header of the card to reveal the close button. Click any saved script row to run it, or its edit icon to edit or delete it.

## Capabilities and privacy

Declared in `gui/plugin.toml` (OpenCode GUI plugin contract `1.22`):

- `terminal`: Starts project scripts in session terminal tabs.
- `workspace-write`: Required by `Workspace.OpenIn` to launch an editor on the project folder.

Only active connection metadata (integration ID and label) is read from `/api/credential`. Credential secrets and account emails are never stored, logged, or displayed.

## Development

The plugin has a minimal server entrypoint (`src/index.ts`) so OpenCode Desktop discovers the `./gui-experimental` bundle, and CommonJS GUI modules under `gui/`:

- `gui/plugin.toml` — manifest, capabilities, and durable store declarations
- `gui/init.js` — window half lifecycle, server reads, and host commands/slots
- `gui/data.js` — OpenCode server API fetches
- `gui/view.js` — declarative `@opencode/ui` layout
- `gui/util.js` — pure formatting, grouping, and visibility helpers
- `gui/icons/` — SVG icons

To develop locally, point `plugins` in `~/.config/opencode/opencode.json` at your local checkout path.

## License

MIT
