# Release Checklist

Use this checklist for each public alpha release.

## Version

- Confirm `manifest.json.version` is the release version.
- Confirm `package.json.version` is the same version.
- Confirm `package-lock.json` is the same version.
- Confirm `versions.json` contains the same version key.
- Use a GitHub release tag that exactly matches `manifest.json.version`.

## Local Verification

```bash
npm test
npm run typecheck
npm run build
```

## GitHub Release

For `0.1.0`, create a release with:

- Tag: `0.1.0`
- Title: `0.1.0 Alpha`
- Notes: `Local alpha for routing official Obsidian Web Clipper notes from Clippings into topic folders.`

Upload these release assets:

- `main.js`
- `manifest.json`
- `styles.css`

## BRAT Smoke Test

1. Install BRAT in Obsidian.
2. Run `BRAT: Add a beta plugin for testing`.
3. Enter `https://github.com/MachineLearning-Nerd/obsidian-topic-inbox`.
4. Enable `Topic Inbox` in Community plugins.
5. Capture a page into `Clippings`.
6. Route it into a topic folder.
7. Confirm the original clipping moved to `Web Clips/Archive`.
