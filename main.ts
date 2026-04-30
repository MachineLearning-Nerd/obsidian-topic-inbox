import {
  App,
  ItemView,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TAbstractFile,
  TFile,
  TFolder,
  WorkspaceLeaf
} from "obsidian";
import {
  buildAppendedClipBlock,
  buildNewNoteContent,
  ClipData,
  joinVaultPath,
  normalizeFolderPath,
  parseClipMarkdown,
  resolveUniqueMarkdownPath,
  titleFromPath
} from "./src/routing";

const VIEW_TYPE_TOPIC_INBOX = "topic-inbox-view";

interface TopicInboxSettings {
  inboxFolder: string;
  archiveFolder: string;
  defaultTopicFolder: string;
}

const DEFAULT_SETTINGS: TopicInboxSettings = {
  inboxFolder: "Clippings",
  archiveFolder: "Web Clips/Archive",
  defaultTopicFolder: ""
};

interface PendingClip {
  file: TFile;
  clip: ClipData;
}

export default class TopicInboxPlugin extends Plugin {
  settings: TopicInboxSettings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(
      VIEW_TYPE_TOPIC_INBOX,
      (leaf) => new TopicInboxView(leaf, this)
    );

    this.addRibbonIcon("inbox", "Open Topic Inbox", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-topic-inbox",
      name: "Open Topic Inbox",
      callback: () => {
        void this.activateView();
      }
    });

    this.addCommand({
      id: "route-selected-clip",
      name: "Route selected clip",
      callback: () => {
        const view = this.getOpenTopicInboxView();
        if (!view) {
          new Notice("Open Topic Inbox before routing a clip.");
          void this.activateView();
          return;
        }
        void view.routeSelectedClip();
      }
    });

    this.addCommand({
      id: "archive-selected-clip",
      name: "Archive selected clip",
      callback: () => {
        const view = this.getOpenTopicInboxView();
        if (!view) {
          new Notice("Open Topic Inbox before archiving a clip.");
          void this.activateView();
          return;
        }
        void view.archiveSelectedClip();
      }
    });

    this.addSettingTab(new TopicInboxSettingTab(this.app, this));
  }

  onunload(): void {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_TOPIC_INBOX);
  }

  async activateView(): Promise<void> {
    const existingLeaf = this.app.workspace.getLeavesOfType(
      VIEW_TYPE_TOPIC_INBOX
    )[0];

    if (existingLeaf) {
      await this.app.workspace.revealLeaf(existingLeaf);
      return;
    }

    const leaf = this.app.workspace.getRightLeaf(false);
    if (!leaf) {
      new Notice("Could not open Topic Inbox.");
      return;
    }

    await leaf.setViewState({
      type: VIEW_TYPE_TOPIC_INBOX,
      active: true
    });
    await this.app.workspace.revealLeaf(leaf);
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async getPendingClips(): Promise<PendingClip[]> {
    const inboxFolder = normalizeFolderPath(this.settings.inboxFolder);
    if (!inboxFolder) {
      return [];
    }

    const files = this.app.vault
      .getMarkdownFiles()
      .filter((file) => isPathInsideFolder(file.path, inboxFolder))
      .sort((left, right) => right.stat.mtime - left.stat.mtime);

    const clips: PendingClip[] = [];
    for (const file of files) {
      const markdown = await this.app.vault.cachedRead(file);
      clips.push({
        file,
        clip: parseClipMarkdown(file.path, markdown)
      });
    }

    return clips;
  }

  getMarkdownFilesInFolder(folder: string): TFile[] {
    const topicFolder = normalizeFolderPath(folder);
    if (!topicFolder) {
      return [];
    }

    return this.app.vault
      .getMarkdownFiles()
      .filter((file) => isPathInsideFolder(file.path, topicFolder))
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  async routeClipToExistingNote(
    clipFile: TFile,
    destinationFile: TFile
  ): Promise<void> {
    const clip = await this.readClip(clipFile);
    const block = buildAppendedClipBlock(clip);

    await this.app.vault.process(destinationFile, (data) => {
      const prefix = data.trimEnd();
      return `${prefix}${prefix ? "\n\n" : ""}${block}\n`;
    });

    await this.archiveClip(clipFile);
  }

  async routeClipToNewNote(
    clipFile: TFile,
    destinationFolder: string,
    noteTitle: string
  ): Promise<TFile> {
    const folder = normalizeFolderPath(destinationFolder);
    if (!folder) {
      throw new Error("Choose a topic folder before creating a note.");
    }

    await this.ensureFolder(folder);

    const clip = await this.readClip(clipFile);
    const finalTitle = noteTitle.trim() || clip.title;
    const existingPaths = new Set(
      this.app.vault.getFiles().map((file) => file.path)
    );
    const destinationPath = resolveUniqueMarkdownPath(
      folder,
      finalTitle,
      existingPaths
    );
    const createdFile = await this.app.vault.create(
      destinationPath,
      `${buildNewNoteContent({ ...clip, title: finalTitle })}\n`
    );

    await this.archiveClip(clipFile);
    return createdFile;
  }

  async archiveClip(file: TFile): Promise<void> {
    const archiveFolder = normalizeFolderPath(this.settings.archiveFolder);
    if (!archiveFolder) {
      throw new Error("Archive folder setting cannot be empty.");
    }

    await this.ensureFolder(archiveFolder);

    const existingPaths = new Set(
      this.app.vault.getFiles().map((vaultFile) => vaultFile.path)
    );
    const archivePath = resolveUniqueMarkdownPath(
      archiveFolder,
      titleFromPath(file.path),
      existingPaths
    );
    await this.app.vault.rename(file, archivePath);
  }

  getFile(path: string): TFile | null {
    const item = this.app.vault.getAbstractFileByPath(path);
    return item instanceof TFile ? item : null;
  }

  async ensureFolder(folder: string): Promise<void> {
    const normalizedFolder = normalizeFolderPath(folder);
    if (!normalizedFolder) {
      return;
    }

    let currentPath = "";
    for (const part of normalizedFolder.split("/")) {
      currentPath = joinVaultPath(currentPath, part);
      const existing = this.app.vault.getAbstractFileByPath(currentPath);

      if (!existing) {
        await this.app.vault.createFolder(currentPath);
        continue;
      }

      if (!(existing instanceof TFolder)) {
        throw new Error(`${currentPath} exists but is not a folder.`);
      }
    }
  }

  private async readClip(file: TFile): Promise<ClipData> {
    return parseClipMarkdown(file.path, await this.app.vault.cachedRead(file));
  }

  private getOpenTopicInboxView(): TopicInboxView | null {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TOPIC_INBOX)) {
      if (leaf.view instanceof TopicInboxView) {
        return leaf.view;
      }
    }

    return null;
  }
}

class TopicInboxView extends ItemView {
  private plugin: TopicInboxPlugin;
  private selectedClipPath: string | null = null;
  private destinationFolder = "";
  private existingNotePath = "";
  private newNoteTitle = "";

  constructor(leaf: WorkspaceLeaf, plugin: TopicInboxPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.icon = "inbox";
    this.navigation = false;
  }

  getViewType(): string {
    return VIEW_TYPE_TOPIC_INBOX;
  }

  getDisplayText(): string {
    return "Topic Inbox";
  }

  async routeSelectedClip(): Promise<void> {
    const clipFile = this.getSelectedClipFile();
    if (!clipFile) {
      new Notice("Select a clip first.");
      return;
    }

    if (this.existingNotePath) {
      await this.routeToExistingNote();
      return;
    }

    await this.routeToNewNote();
  }

  async archiveSelectedClip(): Promise<void> {
    const clipFile = this.getSelectedClipFile();
    if (!clipFile) {
      new Notice("Select a clip first.");
      return;
    }

    try {
      await this.plugin.archiveClip(clipFile);
      new Notice("Clip archived.");
      this.selectedClipPath = null;
      await this.render();
    } catch (error) {
      new Notice(messageFromError(error));
    }
  }

  protected async onOpen(): Promise<void> {
    this.destinationFolder = this.plugin.settings.defaultTopicFolder;
    this.registerEvent(
      this.app.vault.on("create", (file) => this.refreshIfRelevant(file))
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => this.refreshIfRelevant(file))
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => this.refreshIfRelevant(file))
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        this.refreshIfRelevant(file, oldPath);
      })
    );
    await this.render();
  }

  protected async onClose(): Promise<void> {
    this.contentEl.empty();
  }

  private async render(): Promise<void> {
    const clips = await this.plugin.getPendingClips();
    if (
      this.selectedClipPath &&
      !clips.some((pending) => pending.file.path === this.selectedClipPath)
    ) {
      this.selectedClipPath = null;
    }

    if (!this.selectedClipPath && clips.length > 0) {
      this.selectedClipPath = clips[0].file.path;
    }

    const selected = clips.find(
      (pending) => pending.file.path === this.selectedClipPath
    );

    this.contentEl.empty();
    this.contentEl.addClass("topic-inbox-view");
    this.renderHeader(this.contentEl, clips.length);

    if (clips.length === 0) {
      this.renderEmptyState(this.contentEl);
      return;
    }

    const shell = this.contentEl.createDiv({ cls: "topic-inbox-shell" });
    this.renderClipList(shell, clips);
    this.renderClipDetail(shell, selected ?? clips[0]);
  }

  private renderHeader(container: HTMLElement, count: number): void {
    const header = container.createDiv({ cls: "topic-inbox-header" });
    header.createEl("h2", { text: "Topic Inbox" });
    header.createEl("span", {
      cls: "topic-inbox-count",
      text: `${count} pending`
    });

    const refreshButton = header.createEl("button", {
      cls: "mod-cta",
      text: "Refresh"
    });
    refreshButton.addEventListener("click", () => {
      void this.render();
    });
  }

  private refreshIfRelevant(file: TAbstractFile, oldPath?: string): void {
    const inboxFolder = this.plugin.settings.inboxFolder;
    const archiveFolder = this.plugin.settings.archiveFolder;

    if (
      isPathInsideFolder(file.path, inboxFolder) ||
      isPathInsideFolder(file.path, archiveFolder) ||
      (oldPath !== undefined && isPathInsideFolder(oldPath, inboxFolder))
    ) {
      void this.render();
    }
  }

  private renderEmptyState(container: HTMLElement): void {
    const empty = container.createDiv({ cls: "topic-inbox-empty" });
    empty.createEl("p", {
      text: `No pending clips found in ${this.plugin.settings.inboxFolder}.`
    });
    empty.createEl("p", {
      text: "Configure Obsidian Web Clipper to create one Markdown file per clip in the inbox folder."
    });
  }

  private renderClipList(container: HTMLElement, clips: PendingClip[]): void {
    const list = container.createDiv({ cls: "topic-inbox-list" });
    list.createEl("h3", { text: "Pending clips" });

    for (const pending of clips) {
      const button = list.createEl("button", {
        cls:
          pending.file.path === this.selectedClipPath
            ? "topic-inbox-clip is-selected"
            : "topic-inbox-clip"
      });
      button.setAttr("title", pending.file.path);
      button.createSpan({
        cls: "topic-inbox-clip-title",
        text: pending.clip.title
      });
      button.addEventListener("click", () => {
        this.selectedClipPath = pending.file.path;
        this.newNoteTitle = pending.clip.title;
        void this.render();
      });
    }
  }

  private renderClipDetail(container: HTMLElement, pending: PendingClip): void {
    this.newNoteTitle ||= pending.clip.title;

    const detail = container.createDiv({ cls: "topic-inbox-detail" });
    detail.createEl("h3", { text: pending.clip.title });

    if (pending.clip.sourceUrl) {
      const source = detail.createEl("a", {
        cls: "topic-inbox-source",
        href: pending.clip.sourceUrl,
        text: pending.clip.sourceUrl
      });
      source.setAttr("target", "_blank");
      source.setAttr("rel", "noopener");
    }

    const preview = detail.createEl("pre", { cls: "topic-inbox-preview" });
    preview.setText(pending.clip.body || "(Empty clip body)");

    this.renderRoutingControls(detail);
  }

  private renderRoutingControls(container: HTMLElement): void {
    const controls = container.createDiv({ cls: "topic-inbox-controls" });
    let existingNoteContainer: HTMLDivElement | null = null;

    new Setting(controls)
      .setName("Topic folder")
      .setDesc("Destination folder.")
      .addText((text) =>
        text
          .setPlaceholder("System Design")
          .setValue(this.destinationFolder)
          .onChange((value) => {
            this.destinationFolder = value;
            this.existingNotePath = "";
            if (existingNoteContainer) {
              existingNoteContainer.empty();
              this.renderExistingNoteSetting(existingNoteContainer);
            }
          })
      );

    existingNoteContainer = controls.createDiv({
      cls: "topic-inbox-existing-note"
    });
    this.renderExistingNoteSetting(existingNoteContainer);

    new Setting(controls)
      .setName("Note title")
      .setDesc("Used for new notes.")
      .addText((text) =>
        text
          .setPlaceholder("Use clip title")
          .setValue(this.newNoteTitle)
          .onChange((value) => {
            this.newNoteTitle = value;
          })
      );

    const actions = controls.createDiv({ cls: "topic-inbox-actions" });
    const appendButton = actions.createEl("button", {
      text: "Append to note"
    });
    appendButton.addEventListener("click", () => {
      void this.routeToExistingNote();
    });

    const createButton = actions.createEl("button", {
      cls: "mod-cta",
      text: "Create note"
    });
    createButton.addEventListener("click", () => {
      void this.routeToNewNote();
    });

    const archiveButton = actions.createEl("button", {
      cls: "mod-warning",
      text: "Archive"
    });
    archiveButton.addEventListener("click", () => {
      void this.archiveSelectedClip();
    });
  }

  private renderExistingNoteSetting(container: HTMLElement): void {
    const existingNotes = this.plugin.getMarkdownFilesInFolder(
      this.destinationFolder
    );

    new Setting(container)
      .setName("Destination note")
      .setDesc("Leave as create new note unless appending.")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "Create new note");
        for (const file of existingNotes) {
          dropdown.addOption(file.path, file.path);
        }
        dropdown.setValue(this.existingNotePath);
        dropdown.onChange((value) => {
          this.existingNotePath = value;
        });
      });
  }

  private async routeToExistingNote(): Promise<void> {
    const clipFile = this.getSelectedClipFile();
    if (!clipFile) {
      new Notice("Select a clip first.");
      return;
    }

    const destinationFile = this.plugin.getFile(this.existingNotePath);
    if (!destinationFile) {
      new Notice("Choose an existing destination note.");
      return;
    }

    try {
      await this.plugin.routeClipToExistingNote(clipFile, destinationFile);
      new Notice(`Clip appended to ${destinationFile.path}.`);
      this.selectedClipPath = null;
      this.existingNotePath = "";
      this.newNoteTitle = "";
      await this.render();
    } catch (error) {
      new Notice(messageFromError(error));
    }
  }

  private async routeToNewNote(): Promise<void> {
    const clipFile = this.getSelectedClipFile();
    if (!clipFile) {
      new Notice("Select a clip first.");
      return;
    }

    try {
      const createdFile = await this.plugin.routeClipToNewNote(
        clipFile,
        this.destinationFolder,
        this.newNoteTitle
      );
      new Notice(`Clip routed to ${createdFile.path}.`);
      this.selectedClipPath = null;
      this.existingNotePath = "";
      this.newNoteTitle = "";
      await this.render();
    } catch (error) {
      new Notice(messageFromError(error));
    }
  }

  private getSelectedClipFile(): TFile | null {
    if (!this.selectedClipPath) {
      return null;
    }

    return this.plugin.getFile(this.selectedClipPath);
  }
}

class TopicInboxSettingTab extends PluginSettingTab {
  plugin: TopicInboxPlugin;

  constructor(app: App, plugin: TopicInboxPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Inbox folder")
      .setDesc("Folder where Obsidian Web Clipper creates one file per clip.")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.inboxFolder)
          .setValue(this.plugin.settings.inboxFolder)
          .onChange(async (value) => {
            this.plugin.settings.inboxFolder = normalizeFolderPath(value);
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Archive folder")
      .setDesc("Folder where routed clips are moved after successful routing.")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.archiveFolder)
          .setValue(this.plugin.settings.archiveFolder)
          .onChange(async (value) => {
            this.plugin.settings.archiveFolder = normalizeFolderPath(value);
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default topic folder")
      .setDesc("Optional folder pre-filled when opening Topic Inbox.")
      .addText((text) =>
        text
          .setPlaceholder("System Design")
          .setValue(this.plugin.settings.defaultTopicFolder)
          .onChange(async (value) => {
            this.plugin.settings.defaultTopicFolder = normalizeFolderPath(value);
            await this.plugin.saveSettings();
          })
      );
  }
}

function isPathInsideFolder(path: string, folder: string): boolean {
  const normalizedFolder = normalizeFolderPath(folder);
  return normalizedFolder.length > 0 && path.startsWith(`${normalizedFolder}/`);
}

function messageFromError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Topic Inbox action failed.";
}
