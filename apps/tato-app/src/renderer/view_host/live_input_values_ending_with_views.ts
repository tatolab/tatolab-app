import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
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
 * drawing from its own camera when the first closes. The window going sets every one back.
 */
export class LiveInputValuesEndingWithViews {
  private readonly inputsHeld = new Map<string, InputHeld>();

  constructor(private readonly sendLive: LiveTransactSending) {}

  /** Note each input value `operations`, applied live in `projectFolder` for `view`, set; a value set back to `null` is no longer held by `view`. */
  hold(view: object, projectFolder: string, operations: readonly StreamGraphAction[]): void {
    for (const operation of operations) {
      if (operation.operation !== "set_node_input_value") continue;
      const key = JSON.stringify([projectFolder, operation.stream, operation.level ?? [], operation.node, operation.input, operation.member ?? null]);
      const held = this.inputsHeld.get(key) ?? { projectFolder, settingBack: { ...operation, value: null }, holders: [] };
      held.holders = held.holders.filter((holder) => holder.view !== view);
      if (operation.value !== null) held.holders.push({ view, setting: operation });
      if (held.holders.length > 0) this.inputsHeld.set(key, held);
      else this.inputsHeld.delete(key);
    }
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
    this.send(settings);
  }

  /** Set every input any view holds back to its saved value, as the window goes. */
  setEveryOneBack(): void {
    const settings = [...this.inputsHeld.values()].map((held) => ({ projectFolder: held.projectFolder, setting: held.settingBack }));
    this.inputsHeld.clear();
    this.send(settings);
  }

  /** Set every input back once `target`, the window, hides its page for good, as it does when the window closes or reloads. */
  setEveryOneBackWhenThePageGoes(target: EventTarget): StopWatching {
    const onPageHide = (event: Event) => {
      // A page kept in the back-forward cache comes back with its views still open.
      if (!("persisted" in event && event.persisted === true)) this.setEveryOneBack();
    };
    target.addEventListener("pagehide", onPageHide);
    return () => target.removeEventListener("pagehide", onPageHide);
  }

  private send(settings: readonly { projectFolder: string; setting: InputValueSet }[]): void {
    for (const projectFolder of new Set(settings.map((setting) => setting.projectFolder))) {
      this.sendLive(
        projectFolder,
        settings.filter((setting) => setting.projectFolder === projectFolder).map((setting) => setting.setting),
      );
    }
  }
}
