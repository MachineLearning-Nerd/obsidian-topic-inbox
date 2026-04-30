export interface ClipData {
  inboxPath: string;
  title: string;
  sourceUrl: string;
  capturedAt: string;
  body: string;
}

const RESERVED_FILENAME_CHARS = /[\\/:*?"<>|#^\[\]]/g;
const FRONTMATTER_BOUNDARY = "---";

export function sanitizeFileName(input: string): string {
  const cleaned = input
    .replace(RESERVED_FILENAME_CHARS, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.length > 0 ? cleaned : "Untitled";
}

export function normalizeFolderPath(folder: string): string {
  return folder
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");
}

export function resolveUniqueMarkdownPath(
  folder: string,
  title: string,
  existingPaths: ReadonlySet<string>
): string {
  const normalizedFolder = normalizeFolderPath(folder);
  const baseName = sanitizeFileName(stripMarkdownExtension(title));
  let candidate = joinVaultPath(normalizedFolder, `${baseName}.md`);
  let suffix = 2;

  while (existingPaths.has(candidate)) {
    candidate = joinVaultPath(normalizedFolder, `${baseName} ${suffix}.md`);
    suffix += 1;
  }

  return candidate;
}

export function parseClipMarkdown(inboxPath: string, markdown: string): ClipData {
  const { frontmatter, body } = splitFrontmatter(markdown);
  const fileTitle = titleFromPath(inboxPath);
  const title =
    firstNonEmpty(
      frontmatter.source_title,
      frontmatter.title,
      frontmatter.page_title,
      fileTitle
    ) ?? "Untitled";

  return {
    inboxPath,
    title,
    sourceUrl:
      firstNonEmpty(
        frontmatter.source_url,
        frontmatter.source,
        frontmatter.url,
        frontmatter.link
      ) ?? "",
    capturedAt:
      firstNonEmpty(
        frontmatter.captured_at,
        frontmatter.created,
        frontmatter.date
      ) ?? "",
    body: body.trim()
  };
}

export function buildAppendedClipBlock(clip: ClipData): string {
  return [
    "",
    `## ${clip.title}`,
    "",
    clip.body.trim(),
    "",
    ...buildSourceLines(clip),
    ""
  ]
    .filter((line, index, lines) => {
      const previous = index > 0 ? lines[index - 1] : undefined;
      return !(line === "" && previous === "");
    })
    .join("\n")
    .trimEnd();
}

export function buildNewNoteContent(clip: ClipData): string {
  return [
    `# ${clip.title}`,
    "",
    clip.body.trim(),
    "",
    ...buildSourceLines(clip),
    ""
  ]
    .filter((line, index, lines) => {
      const previous = index > 0 ? lines[index - 1] : undefined;
      return !(line === "" && previous === "");
    })
    .join("\n")
    .trimEnd();
}

export function stripMarkdownExtension(pathOrName: string): string {
  return pathOrName.replace(/\.md$/i, "");
}

export function titleFromPath(path: string): string {
  const parts = path.split("/");
  const filename = parts[parts.length - 1] ?? path;
  return stripMarkdownExtension(filename).trim() || "Untitled";
}

export function joinVaultPath(...parts: string[]): string {
  return parts
    .flatMap((part) => part.replace(/\\/g, "/").split("/"))
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");
}

function buildSourceLines(clip: ClipData): string[] {
  const lines: string[] = [];

  if (clip.sourceUrl) {
    lines.push(`Source: [${clip.sourceUrl}](${clip.sourceUrl})`);
  }

  if (clip.capturedAt) {
    lines.push(`Captured: ${clip.capturedAt}`);
  }

  return lines;
}

function splitFrontmatter(markdown: string): {
  frontmatter: Record<string, string>;
  body: string;
} {
  const normalized = markdown.replace(/\r\n/g, "\n");

  if (!normalized.startsWith(`${FRONTMATTER_BOUNDARY}\n`)) {
    return { frontmatter: {}, body: normalized };
  }

  const closingIndex = normalized.indexOf(`\n${FRONTMATTER_BOUNDARY}`, 4);
  if (closingIndex === -1) {
    return { frontmatter: {}, body: normalized };
  }

  const frontmatterRaw = normalized.slice(4, closingIndex);
  const bodyStart = closingIndex + FRONTMATTER_BOUNDARY.length + 1;
  const body = normalized.slice(bodyStart).replace(/^\n/, "");

  return {
    frontmatter: parseSimpleYaml(frontmatterRaw),
    body
  };
}

function parseSimpleYaml(raw: string): Record<string, string> {
  const values: Record<string, string> = {};

  for (const line of raw.split("\n")) {
    const separatorIndex = line.indexOf(":");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line
      .slice(separatorIndex + 1)
      .trim()
      .replace(/^["']|["']$/g, "");

    if (key) {
      values[key] = value;
    }
  }

  return values;
}

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => value !== undefined && value.trim().length > 0);
}
