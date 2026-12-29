// The files a code area has open, their edits not saved kept across the frame loading again and the app opening again: each one's text as
// read from disk and as edited, the version a save is checked against, what Pyright says of it, what
// the runtime's check found in it after its last save, and how that save went. One Pyright session serves each project with a Python file open, and ends
// when the project's last one closes.

import type { CodeEditorDiagnostic, CodeEditorLanguageHelp } from "@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_types";
import type { ProjectFileFinding, PythonLanguageServerConnection, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { PythonLanguageClient } from "./python_language_client";

/** What the open documents ask of Studio. */
export type OpenCodeDocumentsHost = Pick<TatoAppViewConnection, "readProjectFile" | "saveProjectFile" | "checkProjectFile" | "connectToPythonLanguageServer">;

/** Who a mark of the runtime's check is shown as found by. */
export const RUNTIME_CHECK_MARK_SOURCE = "Tato runtime check";

/** A file's edits not saved, and the version on disk they were made over. */
export interface CodeEditsNotSaved {
  text: string;
  based_on_version: string;
}

/** Where a code area keeps each file's edits not saved, so a frame loaded again, or the app opened again, takes them back. */
export interface CodeEditsNotSavedStore {
  editsOf(file: string): CodeEditsNotSaved | null;
  keep(file: string, edits: CodeEditsNotSaved): void;
  forget(file: string): void;
}

/** How a document's last save went, or one under way. */
export type OpenCodeDocumentSave = { kind: "none" } | { kind: "saving" } | { kind: "refused"; because: string };

/** One open file as the code pane shows it. */
export type OpenCodeDocument =
  | { kind: "reading"; file: string }
  | { kind: "not_read"; file: string; because: string }
  | {
      kind: "read";
      file: string;
      project_folder: string;
      is_editable: boolean;
      /** The text as the user has it, edits included. */
      text: string;
      /** The text as last read from or written to disk. */
      text_on_disk: string;
      /** The version the text as edited was made over: an earlier one than the disk's where the file changed under the edits. */
      version_on_disk: string;
      /** Whether the file on disk changed while it held edits not saved, so neither is taken over the other unasked. */
      is_changed_on_disk: boolean;
      diagnostics: readonly CodeEditorDiagnostic[];
      /** What the runtime's check found in the file as last saved, each on its line; none before a save, or once it passes. */
      runtime_check_marks: readonly CodeEditorDiagnostic[];
      save: OpenCodeDocumentSave;
      language_help: CodeEditorLanguageHelp | null;
      /** Why the project's Pyright session ended, or `null` while it serves or the file is not Python. */
      language_server_ended_because: string | null;
    };

/** Whether `document` holds edits not yet saved. */
export function hasEditsNotSaved(document: OpenCodeDocument | undefined): boolean {
  return document?.kind === "read" && document.text !== document.text_on_disk;
}

function isAPythonFile(file: string): boolean {
  return file.endsWith(".py") || file.endsWith(".pyi");
}

/** Whether the runtime's check reads `file`: a Python node file, or a `.ts` file of a view or of the node UI folder. */
function isAFileTheRuntimeChecks(file: string): boolean {
  return file.endsWith(".py") || file.endsWith(".ts");
}

/** `finding` as a mark in `text`: at its line and column, to the end of that line; on the first line when it names none. */
export function runtimeCheckMarkOf(finding: ProjectFileFinding, text: string): CodeEditorDiagnostic {
  const lines = text.split("\n");
  const line = Math.min(Math.max(finding.line ?? 1, 1), Math.max(lines.length, 1));
  const lineLength = (lines[line - 1] ?? "").length;
  const column = Math.min(Math.max(finding.column ?? 1, 1), lineLength + 1);
  return {
    start_line: line,
    start_column: column,
    end_line: line,
    end_column: Math.max(lineLength + 1, column + 1),
    severity: finding.severity,
    message: `${finding.words} (${finding.finding_code})`,
    source: RUNTIME_CHECK_MARK_SOURCE,
  };
}

/** One project's Pyright session and the documents it serves. */
interface ProjectLanguageSession {
  client: PythonLanguageClient;
  connection: PythonLanguageServerConnection;
  files: Set<string>;
  ended_because: string | null;
}

/** Every file a code area has open, read and saved through `host`. */
export class OpenCodeDocuments {
  private readonly documentsByFile = new Map<string, OpenCodeDocument>();
  private readonly languageSessionsByProjectFolder = new Map<string, ProjectLanguageSession>();
  private readonly listeners = new Set<() => void>();
  /** The files whose edits these documents keep: another code area may keep edits of a file these show as it is on disk. */
  private readonly filesWithEditsKept = new Set<string>();
  private snapshotCount = 0;

  constructor(
    private readonly host: OpenCodeDocumentsHost,
    private readonly forgetTheEditorsCopy: (file: string) => void,
    private readonly editsNotSaved: CodeEditsNotSavedStore,
  ) {}

  /** Calls `listener` after every change to any document; the returned function stops it. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** A number that changes with every change, for `useSyncExternalStore`. */
  readonly snapshot = (): number => this.snapshotCount;

  documentOf(file: string): OpenCodeDocument | undefined {
    return this.documentsByFile.get(file);
  }

  /** Whether `file` holds edits not yet saved, the kept ones of a file not read here included. */
  holdsEditsNotSaved(file: string): boolean {
    const document = this.documentsByFile.get(file);
    return document?.kind === "read" ? hasEditsNotSaved(document) : this.editsNotSaved.editsOf(file) !== null;
  }

  /** Read `file` from disk the first time it is asked for. */
  open(file: string): void {
    if (this.documentsByFile.has(file)) return;
    this.documentsByFile.set(file, { kind: "reading", file });
    this.publish();
    void this.readFromDisk(file, "first_read");
  }

  /** Take `text` as the user's edit of `file`. */
  editText(file: string, text: string): void {
    const document = this.documentsByFile.get(file);
    if (document?.kind !== "read" || !document.is_editable || document.text === text) return;
    this.documentsByFile.set(file, { ...document, text });
    this.languageSessionsByProjectFolder.get(document.project_folder)?.client.changeDocument(file, text);
    this.publish();
  }

  /** Write `file`'s edits to disk, unless it changed there since it was read. */
  async save(file: string): Promise<void> {
    const document = this.documentsByFile.get(file);
    if (document?.kind !== "read" || !document.is_editable || document.save.kind === "saving") return;
    if (document.text === document.text_on_disk && document.save.kind === "none") return;
    await this.writeToDisk(document, document.version_on_disk);
  }

  /** Write `file`'s edits over whatever is on disk now, as the person chose after a refused save. */
  async saveOverTheFileOnDisk(file: string): Promise<void> {
    const document = this.documentsByFile.get(file);
    if (document?.kind !== "read" || !document.is_editable) return;
    const reading = await this.host.readProjectFile(file);
    if (reading.kind === "not_read") {
      this.replaceTheReadDocument(file, (latest) => ({ ...latest, save: { kind: "refused", because: reading.because } }));
      return;
    }
    const latest = this.documentsByFile.get(file);
    if (latest?.kind === "read") await this.writeToDisk(latest, reading.file_read.version);
  }

  /** Take `file`'s text from disk again, dropping any edits. */
  async reloadFromDisk(file: string): Promise<void> {
    await this.readFromDisk(file, "reload");
  }

  /** Read `file` again and take what changed on disk, unless edits are held, which are marked as changed under them. */
  async checkForChangesOnDisk(file: string): Promise<void> {
    const document = this.documentsByFile.get(file);
    if (document?.kind === "not_read") {
      await this.readFromDisk(file, "reload");
      return;
    }
    if (document?.kind !== "read" || document.save.kind === "saving") return;
    await this.readFromDisk(file, "check");
  }

  /** Close `file`: its edits not saved, its text, its Pyright document, and the project's session once it serves no other. */
  close(file: string): void {
    const document = this.documentsByFile.get(file);
    if (this.filesWithEditsKept.delete(file) || document?.kind !== "read") this.editsNotSaved.forget(file);
    if (document === undefined) return;
    this.documentsByFile.delete(file);
    this.forgetTheEditorsCopy(file);
    if (document.kind === "read") {
      const session = this.languageSessionsByProjectFolder.get(document.project_folder);
      if (session !== undefined && session.files.delete(file)) {
        session.client.closeDocument(file);
        if (session.files.size === 0) {
          session.client.end();
          session.connection.close();
          this.languageSessionsByProjectFolder.delete(document.project_folder);
        }
      }
    }
    this.publish();
  }

  private async readFromDisk(file: string, why: "first_read" | "reload" | "check"): Promise<void> {
    const reading = await this.host.readProjectFile(file);
    const before = this.documentsByFile.get(file);
    if (before === undefined) return;
    if (reading.kind === "not_read") {
      if (before.kind === "read" && why === "check") return;
      this.documentsByFile.set(file, { kind: "not_read", file, because: reading.because });
      this.publish();
      return;
    }
    const { file_read: fileRead } = reading;
    if (before.kind === "read") {
      if (why === "check") {
        if (fileRead.version === before.version_on_disk) return;
        const hasEdits = before.text !== before.text_on_disk && before.text !== fileRead.text;
        this.documentsByFile.set(
          file,
          hasEdits ? { ...before, is_changed_on_disk: true } : { ...before, text: fileRead.text, text_on_disk: fileRead.text, version_on_disk: fileRead.version, is_changed_on_disk: false },
        );
      } else {
        this.documentsByFile.set(file, { ...before, text: fileRead.text, text_on_disk: fileRead.text, version_on_disk: fileRead.version, is_changed_on_disk: false, save: { kind: "none" } });
      }
      const latest = this.documentsByFile.get(file);
      if (latest?.kind === "read") this.languageSessionsByProjectFolder.get(latest.project_folder)?.client.changeDocument(file, latest.text);
      this.publish();
      return;
    }
    const session = isAPythonFile(file) ? this.languageSessionOf(fileRead.project_folder) : null;
    const keptEdits = fileRead.is_editable ? this.editsNotSaved.editsOf(file) : null;
    if (keptEdits !== null) this.filesWithEditsKept.add(file);
    const isChangedUnderTheEdits = keptEdits !== null && keptEdits.text !== fileRead.text && keptEdits.based_on_version !== fileRead.version;
    const text = keptEdits?.text ?? fileRead.text;
    this.documentsByFile.set(file, {
      kind: "read",
      file,
      project_folder: fileRead.project_folder,
      is_editable: fileRead.is_editable,
      text,
      text_on_disk: fileRead.text,
      version_on_disk: isChangedUnderTheEdits ? keptEdits.based_on_version : fileRead.version,
      is_changed_on_disk: isChangedUnderTheEdits,
      diagnostics: [],
      runtime_check_marks: [],
      save: { kind: "none" },
      language_help:
        session === null
          ? null
          : {
              completionsAt: (line, character) => session.client.completionsAt(file, line, character),
              hoverAt: (line, character) => session.client.hoverAt(file, line, character),
            },
      language_server_ended_because: session?.ended_because ?? null,
    });
    if (session !== null) {
      session.files.add(file);
      session.client.openDocument(file, text);
    }
    this.publish();
  }

  private async writeToDisk(document: Extract<OpenCodeDocument, { kind: "read" }>, basedOnVersion: string): Promise<void> {
    const { file, text } = document;
    this.replaceTheReadDocument(file, (latest) => ({ ...latest, save: { kind: "saving" } }));
    const saving = await this.host.saveProjectFile(file, text, basedOnVersion);
    if (saving.kind === "not_saved") {
      this.replaceTheReadDocument(file, (latest) => ({ ...latest, save: { kind: "refused", because: saving.because } }));
      return;
    }
    this.replaceTheReadDocument(file, (latest) => ({ ...latest, text_on_disk: text, version_on_disk: saving.version, is_changed_on_disk: false, save: { kind: "none" } }));
    this.languageSessionsByProjectFolder.get(document.project_folder)?.client.noteDocumentSaved(file);
    if (isAFileTheRuntimeChecks(file)) await this.markWhatTheRuntimesCheckFinds(file, text);
  }

  /** Mark in `file` what the runtime's check finds in it as saved with `textSaved`; marks kept as they were when the check is not answered, or the file was saved again since. */
  private async markWhatTheRuntimesCheckFinds(file: string, textSaved: string): Promise<void> {
    const checking = await this.host.checkProjectFile(file);
    if (checking.kind === "not_checked") return;
    this.replaceTheReadDocument(file, (latest) =>
      latest.text_on_disk === textSaved ? { ...latest, runtime_check_marks: checking.findings.map((finding) => runtimeCheckMarkOf(finding, textSaved)) } : latest,
    );
  }

  private replaceTheReadDocument(file: string, replace: (latest: Extract<OpenCodeDocument, { kind: "read" }>) => OpenCodeDocument): void {
    const latest = this.documentsByFile.get(file);
    if (latest?.kind !== "read") return;
    this.documentsByFile.set(file, replace(latest));
    this.publish();
  }

  private languageSessionOf(projectFolder: string): ProjectLanguageSession {
    const known = this.languageSessionsByProjectFolder.get(projectFolder);
    if (known !== undefined) return known;
    const files = new Set<string>();
    let client: PythonLanguageClient | null = null;
    const connection = this.host.connectToPythonLanguageServer(projectFolder, (event) => {
      if (event.kind === "message") {
        client?.receive(event.message);
        return;
      }
      client?.end();
      session.ended_because = event.because;
      for (const file of session.files) {
        this.replaceTheReadDocument(file, (latest) => ({ ...latest, language_help: null, language_server_ended_because: event.because }));
      }
    });
    client = new PythonLanguageClient((message) => connection.send(message), projectFolder, {
      onDiagnosticsPublished: (file, diagnostics) => this.replaceTheReadDocument(file, (latest) => ({ ...latest, diagnostics })),
    });
    const session: ProjectLanguageSession = { client, connection, files, ended_because: null };
    this.languageSessionsByProjectFolder.set(projectFolder, session);
    client.start();
    return session;
  }

  private publish(): void {
    for (const document of this.documentsByFile.values()) {
      if (document.kind !== "read") continue;
      if (hasEditsNotSaved(document)) {
        this.filesWithEditsKept.add(document.file);
        this.editsNotSaved.keep(document.file, { text: document.text, based_on_version: document.version_on_disk });
      } else if (this.filesWithEditsKept.delete(document.file)) {
        this.editsNotSaved.forget(document.file);
      }
    }
    this.snapshotCount += 1;
    for (const listener of [...this.listeners]) listener();
  }
}
