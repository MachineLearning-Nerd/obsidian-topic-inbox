# Web Clipper Template Contract

Topic Inbox expects Obsidian Web Clipper to create one Markdown file per capture
in the configured inbox folder. The default is `Clippings` because that matches
the official Web Clipper default location.

## Template Settings

- Behavior: `Create a new note`
- Note location: `Clippings`
- Note name: any unique Web Clipper note name pattern
- Note content: selected text plus source metadata

## Required Content Shape

Use this note content if you are configuring the template directly in Web
Clipper:

```markdown
---
title: "{{title}}"
source: "{{url}}"
captured_at: "{{time}}"
---

{{selection}}
```

If you prefer Web Clipper's properties UI, create equivalent properties with
these names:

- `title`
- `source`
- `captured_at`

The body should contain the selected text in Markdown. Web Clipper's `{{content}}`
variable can also work because it resolves to selection/highlights/page content,
but `{{selection}}` is the clearest setting for this plugin.

## Routing Result

When a clip is routed:

- Append mode adds the clip as a new section at the bottom of the selected note.
- Create mode writes a new Markdown note in the selected topic folder.
- The original inbox file moves to the archive folder.
