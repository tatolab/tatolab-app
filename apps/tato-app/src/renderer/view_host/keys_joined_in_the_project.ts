// Which keys the window's project hears: the ones its bindings join to something, listed by the runtime
// again as a binding is saved, undone or removed, and every key but Escape and Tab while a person is asked
// for a control to learn. Each key heard is told to the runtime, one key's release after its press.

import { transactionsHolding } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { KeyOfAKeyboard, LearnExternalControlToolResult, OpenProjectReading } from "../../shared/tatolab_backend_contract";
import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import type { KeysSentToTheProjectServices } from "./keys_sent_to_the_project";

/** The keys that leave a learn, or step to its Cancel, rather than being learned. */
const KEYS_NOT_LEARNED: ReadonlySet<string> = new Set(["Escape", "Tab"]);

type KeysBackend = Pick<TatolabBackend, "listExternalControlsOfTheOpenProject" | "learnAnExternalControl" | "reportAKeyToTheOpenProject" | "onProjectTransactionsChanged">;

export class KeysJoinedInTheProject implements KeysSentToTheProjectServices {
  private codesJoined: ReadonlySet<string> = new Set();
  private listingsAsked = 0;
  private learnsWaiting = 0;
  private openProjectFolder: string | null = null;
  private bindingsChangedBy = "";
  /** The last report of each key still on its way, which the key's next waits for. */
  private readonly reportsOnTheirWay = new Map<string, Promise<void>>();

  constructor(
    private readonly backend: KeysBackend,
    watchOpenProject: (listener: (reading: OpenProjectReading) => void) => () => void,
  ) {
    watchOpenProject((openProject) => {
      const folder = openProject.kind === "read" ? openProject.open_project.project.folder : null;
      if (folder === this.openProjectFolder) return;
      this.openProjectFolder = folder;
      this.listTheKeysAgain();
    });
    // The history stops being read as the runtime stops, so the keys are listed again as it runs again too.
    backend.onProjectTransactionsChanged((history) => {
      const changedBy = `${history.kind} ${transactionsHolding(history, "change_external_control_binding")}`;
      if (changedBy === this.bindingsChangedBy) return;
      this.bindingsChangedBy = changedBy;
      this.listTheKeysAgain();
    });
  }

  isHeard(code: string): boolean {
    return this.codesJoined.has(code) || (this.learnsWaiting > 0 && !KEYS_NOT_LEARNED.has(code));
  }

  hasTheFocus(): boolean {
    return document.hasFocus();
  }

  send(key: KeyOfAKeyboard, position: 0 | 1): void {
    const before = this.reportsOnTheirWay.get(key.code) ?? Promise.resolve();
    const report = before
      .then(() => this.backend.reportAKeyToTheOpenProject(key, position))
      .catch((rejection: unknown) => console.warn(`The project did not hear the key ${key.code}: ${describeBackendRejection(rejection)}`))
      .finally(() => {
        if (this.reportsOnTheirWay.get(key.code) === report) this.reportsOnTheirWay.delete(key.code);
      });
    this.reportsOnTheirWay.set(key.code, report);
  }

  /** The backend's learn, every key heard until it answers. */
  readonly learnAControl = async (): Promise<LearnExternalControlToolResult> => {
    this.learnsWaiting += 1;
    try {
      return await this.backend.learnAnExternalControl();
    } finally {
      this.learnsWaiting -= 1;
    }
  };

  private listTheKeysAgain(): void {
    this.listingsAsked += 1;
    const listing = this.listingsAsked;
    const takeTheCodes = (codes: readonly string[]): void => {
      if (listing === this.listingsAsked) this.codesJoined = new Set(codes);
    };
    if (this.openProjectFolder === null) return takeTheCodes([]);
    this.backend.listExternalControlsOfTheOpenProject().then(
      ({ bindings }) => takeTheCodes(bindings.flatMap(({ control }) => (control.kind === "key" ? [control.code] : []))),
      // No key moves anything while no runtime lists them; they are listed again once it runs.
      () => takeTheCodes([]),
    );
  }
}
