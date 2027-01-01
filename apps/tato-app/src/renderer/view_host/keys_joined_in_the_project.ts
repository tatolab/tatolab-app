// Which keys the window's project hears: the ones its bindings join to something, listed by the runtime
// again as a binding is saved, undone or removed, and any key while a person is asked for a control to
// learn. Each key heard is told to the runtime, one key's release after its press.

import { transactionsHolding } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { KeyOfAKeyboard, LearnExternalControlToolResult, OpenProjectReading } from "../../shared/tatolab_backend_contract";
import type { TatolabBackend } from "../backend/tatolab_backend";
import type { KeysSentToTheProjectServices } from "./keys_sent_to_the_project";

type KeysBackend = Pick<TatolabBackend, "listExternalControlsOfTheOpenProject" | "learnAnExternalControl" | "reportAKeyToTheOpenProject" | "onProjectTransactionsChanged">;

export class KeysJoinedInTheProject implements KeysSentToTheProjectServices {
  private codesJoined: ReadonlySet<string> = new Set();
  private listingsAsked = 0;
  /** What ends each learn under way: with why nothing is learned, or `null` for one the person left. */
  private readonly learnsWaiting = new Set<(because: string | null) => void>();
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

  isJoined(code: string): boolean {
    return this.codesJoined.has(code);
  }

  isLearning(): boolean {
    return this.learnsWaiting.size > 0;
  }

  refuseTheKeyPressed(because: string): void {
    for (const end of [...this.learnsWaiting]) end(because);
  }

  leaveTheLearn(): void {
    for (const end of [...this.learnsWaiting]) end(null);
  }

  hasTheFocus(): boolean {
    return document.hasFocus();
  }

  send(key: KeyOfAKeyboard, position: 0 | 1): void {
    const before = this.reportsOnTheirWay.get(key.code) ?? Promise.resolve();
    const report = before
      .then(() => this.backend.reportAKeyToTheOpenProject(key, position))
      // A key refused, as while the project loads, moves nothing, which the person sees by itself.
      .catch(() => undefined)
      .finally(() => {
        if (this.reportsOnTheirWay.get(key.code) === report) this.reportsOnTheirWay.delete(key.code);
      });
    this.reportsOnTheirWay.set(key.code, report);
  }

  /** The backend's learn, every key heard until it answers, or a key is refused; `null` once the person leaves it or `ended` aborts. */
  readonly learnAControl = async (ended: AbortSignal): Promise<LearnExternalControlToolResult | null> => {
    const endsWithTheLearn = new AbortController();
    const refusedOrEnded = new Promise<null>((resolve, reject) => {
      const end = (because: string | null): void => (because === null ? resolve(null) : reject(because));
      this.learnsWaiting.add(end);
      endsWithTheLearn.signal.addEventListener("abort", () => this.learnsWaiting.delete(end));
      ended.addEventListener("abort", () => end(null), { signal: endsWithTheLearn.signal });
    });
    try {
      return await Promise.race([refusedOrEnded, this.backend.learnAnExternalControl()]);
    } finally {
      endsWithTheLearn.abort();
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
