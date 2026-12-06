import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { TatolabBackend } from "../backend/tatolab_backend";
import type { ProjectTransactionsReadings } from "./project_transactions_readings";
import type { StopWatching } from "./studio_view_contract";

type InputValueSet = Extract<StreamGraphAction, { operation: "set_node_input_value" }>;

/** Sends `operations` live on the streams of the project at `projectFolder`, as one transaction. */
export type LiveTransactSending = (projectFolder: string, operations: readonly StreamGraphAction[]) => void;

interface InputHeld {
  projectFolder: string;
  /** The set that puts the input back to its saved value. */
  settingBack: InputValueSet;
  /** Each view holding the input, with the value it last set, the one that set it last at the end. */
  holders: { view: object; setting: InputValueSet }[];
}

/**
 * Every input value the window's open views set live to end with them, by its project and address. When the last view holding an input lets it go, the
 * input is set back to its saved value; while another view still holds it, it is set to that view's value, so a second Scene view on the same stream keeps
 * drawing from its own camera when the first closes. The window going sets every one back. A popped-out view's window holds its own, so a view there and
 * one in the main window on the same stream are not held together: a view still open sends its values again once it reads them set back.
 */
export class LiveInputValuesEndingWithViews {
  private readonly inputsHeld = new Map<string, InputHeld>();

  constructor(private readonly sendLive: LiveTransactSending) {}

  /** Note each input value `operations`, applied live in `projectFolder` for `view`, set; a value set back to `null` is no longer held by `view`, and is set to the value of a view still holding it. */
  hold(view: object, projectFolder: string, operations: readonly StreamGraphAction[]): void {
    const settingsAgain: { projectFolder: string; setting: InputValueSet }[] = [];
    for (const operation of operations) {
      if (operation.operation !== "set_node_input_value") continue;
      const key = JSON.stringify([projectFolder, operation.stream, operation.level ?? [], operation.node, operation.input, operation.member ?? null]);
      const held = this.inputsHeld.get(key) ?? { projectFolder, settingBack: { ...operation, value: null }, holders: [] };
      const wasSetLastByTheView = held.holders.at(-1)?.view === view;
      held.holders = held.holders.filter((holder) => holder.view !== view);
      if (operation.value !== null) held.holders.push({ view, setting: operation });
      const latest = held.holders.at(-1);
      // A view setting its own value back hands the input to the view that set it before, as closing would.
      if (operation.value === null && wasSetLastByTheView && latest !== undefined) settingsAgain.push({ projectFolder, setting: latest.setting });
      if (held.holders.length > 0) this.inputsHeld.set(key, held);
      else this.inputsHeld.delete(key);
    }
    this.send(settingsAgain, this.sendLive);
  }

  /** Let go of every input `view` holds: each one no other view holds is set back to its saved value, and each other set to the value of the view that set it last. */
  letGo(view: object): void {
    const settings: { projectFolder: string; setting: InputValueSet }[] = [];
    for (const [key, held] of this.inputsHeld) {
      const holders = held.holders.filter((holder) => holder.view !== view);
      if (holders.length === held.holders.length) continue;
      const latest = holders.at(-1);
      // Only the value of the view that set it last stands, so the input changes only when the view letting go set it last.
      if (latest === undefined) settings.push({ projectFolder: held.projectFolder, setting: held.settingBack });
      else if (held.holders.at(-1)?.view === view) settings.push({ projectFolder: held.projectFolder, setting: latest.setting });
      held.holders = holders;
      if (holders.length === 0) this.inputsHeld.delete(key);
    }
    this.send(settings, this.sendLive);
  }

  /**
   * Set every input back through `sendAtOnce` once `target`, the window, hides its page for good, as it does when the window closes or reloads. The page
   * gives its listener one turn, so `sendAtOnce` must send before it returns, never behind an answer still awaited.
   */
  setEveryOneBackWhenThePageGoes(target: EventTarget, sendAtOnce: LiveTransactSending): StopWatching {
    const onPageHide = (event: Event) => {
      // A page kept in the back-forward cache comes back with its views still open.
      if ("persisted" in event && event.persisted === true) return;
      const settings = [...this.inputsHeld.values()].map((held) => ({ projectFolder: held.projectFolder, setting: held.settingBack }));
      this.inputsHeld.clear();
      this.send(settings, sendAtOnce);
    };
    target.addEventListener("pagehide", onPageHide);
    return () => target.removeEventListener("pagehide", onPageHide);
  }

  private send(settings: readonly { projectFolder: string; setting: InputValueSet }[], sending: LiveTransactSending): void {
    for (const projectFolder of new Set(settings.map((setting) => setting.projectFolder))) {
      sending(
        projectFolder,
        settings.filter((setting) => setting.projectFolder === projectFolder).map((setting) => setting.setting),
      );
    }
  }
}

/**
 * The window's live input values, sent in order with its other transactions while it shows, and set back straight through `backend` once `page` goes for
 * good, past the wait on an unanswered undo, since a page going has no later turn to send in. The page owns the listener for its life.
 */
export function liveInputValuesOfTheWindow(
  page: EventTarget,
  backend: Pick<TatolabBackend, "transactInTheOpenProject">,
  readTheOpenProjectFolder: () => string | null,
  projectTransactions: Pick<ProjectTransactionsReadings, "transactInTheProject">,
): LiveInputValuesEndingWithViews {
  const liveInputValues = new LiveInputValuesEndingWithViews((projectFolder, operations) => void projectTransactions.transactInTheProject(projectFolder, operations, "live", null));
  liveInputValues.setEveryOneBackWhenThePageGoes(page, (projectFolder, operations) => {
    if (readTheOpenProjectFolder() === projectFolder) backend.transactInTheOpenProject(operations, "live", null).catch(() => {});
  });
  return liveInputValues;
}
