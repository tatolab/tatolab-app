import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";

/** What a view says of a project the runtime lists `preparing` or `closing`, naming the step under way; `null` for a project in any other state. */
export function compPreparingWords(listedComp: ListedComp | undefined, compWords: string): { title: string; explanation: string } | null {
  if (listedComp === undefined) return null;
  if (listedComp.state === "closing") return { title: `${compWords} is closing`, explanation: "The runtime is unloading its nodes." };
  if (listedComp.state !== "preparing") return null;
  return { title: `${compWords} is preparing`, explanation: preparingStepWords(listedComp.step) };
}

/** A preparing project's step: a step newer than this app in its own spelling; `null` while its action waits in its project's queue. */
export function preparingStepWords(step: string | null): string {
  switch (step) {
    case null:
      return "Waiting for the project's other project actions to finish…";
    case "reading_the_graph_documents":
      return "Reading the comp's graph…";
    case "making_the_venv":
      return "Installing the project's Python packages…";
    case "starting":
      return "Starting its nodes…";
    default:
      return `${step}…`;
  }
}
