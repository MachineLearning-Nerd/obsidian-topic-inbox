# Topic Inbox

Topic Inbox is an Obsidian companion plugin for routing Obsidian Web Clipper
captures into topic folders.

It watches a clipping inbox, shows pending captures in a side panel, and lets you
either create a new topic note or append the clipping to an existing note. After
routing, the original clipping is moved to the archive folder.

## Screenshots

Screenshots and a short workflow GIF will be added during alpha testing.

## Install with BRAT

Topic Inbox is distributed as a public alpha before submission to the official
Obsidian Community Plugins directory.

1. Install and enable BRAT in Obsidian.
2. Run `BRAT: Add a beta plugin for testing`.
3. Enter `https://github.com/MachineLearning-Nerd/obsidian-topic-inbox`.
4. Enable `Topic Inbox` in Community plugins.

BRAT installs the GitHub release whose tag matches `manifest.json` version.

## Manual Install

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub
   release.
2. Place those three files in `<vault>/.obsidian/plugins/topic-inbox/`.
3. Reload Obsidian.
4. Enable `Topic Inbox` in Community plugins.

## Web Clipper Workflow

1. Capture selected text with the official Obsidian Web Clipper.
2. Web Clipper creates one Markdown file per clip in `Clippings`.
3. Open the Topic Inbox side panel in Obsidian.
4. Select a clipping.
5. Choose a topic folder and either create a new note or append to an existing
   note in that folder.
6. The original inbox file moves to `Web Clips/Archive`.

## Development

```bash
npm install
npm test
npm run build
```

For local Obsidian testing, copy or symlink this folder into:

```text
<vault>/.obsidian/plugins/topic-inbox
```

Then run `npm run build`, restart Obsidian, enable community plugins, and enable
Topic Inbox.

Do plugin development in a test vault, not in your main vault.

## Settings

- `Inbox folder`: where Web Clipper writes pending captures. Defaults to
  `Clippings`, matching the official Web Clipper default.
- `Archive folder`: where routed captures are moved.
- `Default topic folder`: optional folder pre-filled in the side panel.

See [docs/web-clipper-template.md](docs/web-clipper-template.md) for the Web
Clipper template setup.

## Release Checklist

See [docs/release.md](docs/release.md).
