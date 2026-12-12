import { expect, test } from "vitest";
import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { compPreparingWords } from "./comp_preparing_words";

const listed = (state: string, step: string | null): ListedComp => ({
  stream: "night-show-main-b21feb", project_id: "night-show-main-b21feb",
  display_name: "main",
  location: null,
  state,
  node_count: null,
  failed_because: null,
  capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
  action: state === "preparing" ? "start" : null,
  step,
});

test("names a preparing stream's step, waits in its queue, keeps a newer step's spelling, and says nothing of a stream at rest", () => {
  expect(compPreparingWords(listed("preparing", "making_the_venv"), "main")).toEqual({ title: "main is preparing", explanation: "Installing the project's Python packages…" });
  expect(compPreparingWords(listed("preparing", null), "main")?.explanation).toBe("Waiting for the project's other project actions to finish…");
  expect(compPreparingWords(listed("preparing", "warming_the_cache"), "main")?.explanation).toBe("warming_the_cache…");
  expect(compPreparingWords(listed("closing", null), "main")?.title).toBe("main is closing");
  expect(compPreparingWords(listed("running", null), "main")).toBeNull();
  expect(compPreparingWords(undefined, "main")).toBeNull();
});
