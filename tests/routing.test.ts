import { describe, expect, it } from "vitest";
import {
  buildAppendedClipBlock,
  buildNewNoteContent,
  parseClipMarkdown,
  resolveUniqueMarkdownPath,
  sanitizeFileName
} from "../src/routing";

describe("sanitizeFileName", () => {
  it("removes path separators and reserved filename characters", () => {
    expect(sanitizeFileName("System/Design: queues? <fast>")).toBe(
      "System Design queues fast"
    );
  });

  it("falls back to Untitled when the source has no usable characters", () => {
    expect(sanitizeFileName("///***")).toBe("Untitled");
  });
});

describe("parseClipMarkdown", () => {
  it("reads Web Clipper frontmatter aliases and body content", () => {
    const clip = parseClipMarkdown(
      "Clips/Inbox/example.md",
      [
        "---",
        "source_title: Distributed systems guide",
        "source_url: https://example.com/systems",
        "captured_at: 2026-04-29T10:00:00.000Z",
        "---",
        "",
        "Selected paragraph.",
        "",
        "- With a bullet"
      ].join("\n")
    );

    expect(clip.title).toBe("Distributed systems guide");
    expect(clip.sourceUrl).toBe("https://example.com/systems");
    expect(clip.capturedAt).toBe("2026-04-29T10:00:00.000Z");
    expect(clip.body).toBe("Selected paragraph.\n\n- With a bullet");
  });

  it("uses the source filename when metadata is missing", () => {
    const clip = parseClipMarkdown("Clips/Inbox/Queue notes.md", "Body only");

    expect(clip.title).toBe("Queue notes");
    expect(clip.sourceUrl).toBe("");
    expect(clip.body).toBe("Body only");
  });

  it("reads the official Web Clipper source property", () => {
    const clip = parseClipMarkdown(
      "Clippings/Rust traits.md",
      [
        "---",
        "title: Rust traits",
        "source: https://doc.rust-lang.org/book/ch18",
        "created: 2026-04-30",
        "tags:",
        "  - clippings",
        "---",
        "",
        "A captured paragraph."
      ].join("\n")
    );

    expect(clip.title).toBe("Rust traits");
    expect(clip.sourceUrl).toBe("https://doc.rust-lang.org/book/ch18");
    expect(clip.capturedAt).toBe("2026-04-30");
    expect(clip.body).toBe("A captured paragraph.");
  });
});

describe("buildAppendedClipBlock", () => {
  it("formats a routed clip with heading, body, source, and timestamp", () => {
    const block = buildAppendedClipBlock({
      inboxPath: "Clips/Inbox/example.md",
      title: "Caching notes",
      sourceUrl: "https://example.com/cache",
      capturedAt: "2026-04-29T10:00:00.000Z",
      body: "Cache invalidation is a hard boundary."
    });

    expect(block).toContain("## Caching notes");
    expect(block).toContain("Cache invalidation is a hard boundary.");
    expect(block).toContain("Source: [https://example.com/cache](https://example.com/cache)");
    expect(block).toContain("Captured: 2026-04-29T10:00:00.000Z");
  });
});

describe("buildNewNoteContent", () => {
  it("creates a complete markdown note for a routed clip", () => {
    const content = buildNewNoteContent({
      inboxPath: "Clips/Inbox/example.md",
      title: "Queue backpressure",
      sourceUrl: "https://example.com/queues",
      capturedAt: "2026-04-29T10:00:00.000Z",
      body: "Backpressure keeps producers honest."
    });

    expect(content.startsWith("# Queue backpressure")).toBe(true);
    expect(content).toContain("Backpressure keeps producers honest.");
    expect(content).toContain("Source: [https://example.com/queues](https://example.com/queues)");
  });
});

describe("resolveUniqueMarkdownPath", () => {
  it("adds a numeric suffix when a note already exists", () => {
    const path = resolveUniqueMarkdownPath(
      "System Design",
      "Queue backpressure",
      new Set(["System Design/Queue backpressure.md"])
    );

    expect(path).toBe("System Design/Queue backpressure 2.md");
  });

  it("normalizes folder and appends the markdown extension", () => {
    expect(resolveUniqueMarkdownPath("/Jokes/", "DNS", new Set())).toBe(
      "Jokes/DNS.md"
    );
  });
});
