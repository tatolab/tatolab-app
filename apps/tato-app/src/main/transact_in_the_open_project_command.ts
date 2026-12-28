// `transact_in_the_open_project`: a graph edit from a studio window, run on Effect from the window's
// command to the runtime's `transact` and back. Its arguments are decoded once, at the edge; the
// runtime's answer and its refusal are the contract's types from the socket on.

import { Data, Effect, type ManagedRuntime } from "effect";
import type { ProjectGraphTransaction, ProjectGraphTransactionTheRuntimeAnswered } from "../shared/tatolab_backend_contract.js";
import type { TatolabCommandAnswerTo } from "../shared/tatolab_electron_bridge_contract.js";
import { theNameTheRuntimeTakesForTheCompAWindowNames } from "./comp_of_one_project.js";
import { isAJsonValue } from "./json_on_the_wire.js";
import { projectActionRefusalOfTheContract } from "./project_transactions_on_the_wire.js";
import { ProjectsBeforeAChange } from "./projects_before_a_change_shown.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { fromResult } from "./result_as_effect.js";
import { ListedComps, PersonEditingInStudio, StudioWindows, type StudioServices } from "./studio_runtime.js";
import type { TatolabCommandFromWindow } from "./tatolab_command_answers.js";
import { authorOnTheWire, RuntimeControl, type GraphTransactionToolResult } from "./tatolab_runtime_control_operation_call.js";
import { TransactInTheOpenProjectArguments, type ProjectGraphTransactionSentByTheWindow } from "../shared/transact_in_the_open_project_arguments.js";
import { CommandRefused, windowCommand } from "./window_command.js";

/** `transact` answered on the contract, with a transaction the window does not read, as one in a mode it has no view of. */
export class TransactAnswerTheWindowDoesNotRead extends Data.TaggedError("TransactAnswerTheWindowDoesNotRead")<{ readonly words: string }> {}

/** The transaction `transact` answered, as the window reads it: each absent key the contract allows as `null` or empty; or why its mode or an operation is not one the window reads. */
function transactionTheWindowReads(answered: GraphTransactionToolResult): Result<ProjectGraphTransaction, string> {
  const { mode, operations } = answered;
  if (mode !== "commit" && mode !== "live") return failedWith(`the runtime's transact answered on the contract in the mode \`${mode}\`, but the window reads only commit or live`);
  if (!operations.every(isAJsonValue)) return failedWith("the runtime's transact answered on the contract with an applied operation that is not JSON, which the window cannot read");
  return succeeded({
    mode,
    transaction: answered.transaction ?? null,
    commit: answered.commit ?? null,
    operations,
    added_nodes: answered.added_nodes.map((addedNode) => ({ project_id: addedNode.project_id, node: addedNode.node, name: addedNode.name, as: addedNode.as ?? null })),
    connected_links: answered.connected_links.map((connectedLink) => ({
      project_id: connectedLink.project_id,
      source: { node: connectedLink.source.node, port: connectedLink.source.port },
      target: { node: connectedLink.target.node, port: connectedLink.target.port },
      state: connectedLink.state ?? null,
      error_reason: connectedLink.error_reason ?? null,
    })),
    added_groups: (answered.added_groups ?? []).map((addedGroup) => ({ project_id: addedGroup.project_id, group: addedGroup.group, title: addedGroup.title })),
    added_notes: (answered.added_notes ?? []).map((addedNote) => ({ project_id: addedNote.project_id, note: addedNote.note })),
  });
}

/**
 * The runtime's `transact` of the window's graph actions by the person editing in Studio, answering what it applied or its
 * structured refusal, whatever JSON-RPC code carried it; a comp, named by its asset or its project id, that is not one of
 * the window's project's, nor, set live, one of that project from before a change the window shows, is refused in Studio's words, and a refusal the runtime gave no structure for in the runtime's own.
 */
export const transactInTheOpenProject = Effect.fn("transact_in_the_open_project")(function* (
  transacting: ProjectGraphTransactionSentByTheWindow,
  commandFromWindow: TatolabCommandFromWindow,
) {
  const studioWindows = yield* StudioWindows;
  const projectFolder = yield* studioWindows.projectFolderOfTheWindow(commandFromWindow);
  const listedComps = yield* ListedComps;
  // The window steers the editor view of its project from before a change, and edits nothing there.
  const foldersItSteersLive = transacting.mode === "live" ? (yield* ProjectsBeforeAChange).foldersShownTo(commandFromWindow.windowContentsId) : [];
  const foreignOperation = transacting.operations.find((operation) => ![projectFolder, ...foldersItSteersLive].some((folder) => listedComps.namesACompOfTheProject(folder, operation.comp)));
  if (foreignOperation !== undefined) {
    return yield* new CommandRefused({ words: `The comp ${foreignOperation.comp} is not one of the comps the runtime lists in ${projectFolder}, by its asset or its project id.` });
  }
  const operations = yield* Effect.forEach(transacting.operations, (operation) =>
    theNameTheRuntimeTakesForTheCompAWindowNames(operation.comp, commandFromWindow).pipe(Effect.map((comp) => ({ ...operation, comp }))),
  );
  const { author } = yield* PersonEditingInStudio;
  const runtimeControl = yield* RuntimeControl;
  return yield* runtimeControl
    .call("transact", {
      operations,
      mode: transacting.mode,
      author: authorOnTheWire(author),
      ...(transacting.idempotency_key === null ? {} : { idempotency_key: transacting.idempotency_key }),
    })
    .pipe(
      Effect.flatMap((answered) => fromResult(transactionTheWindowReads(answered), (words) => new TransactAnswerTheWindowDoesNotRead({ words }))),
      Effect.map((transaction): ProjectGraphTransactionTheRuntimeAnswered => ({ kind: "applied", transaction })),
      Effect.catchTag("RuntimeRefused", (refused) =>
        refused.refusal === undefined ? Effect.fail(refused) : Effect.succeed<ProjectGraphTransactionTheRuntimeAnswered>({ kind: "refused", refusal: projectActionRefusalOfTheContract(refused.refusal) }),
      ),
    );
});

/** The window's `transact_in_the_open_project` on `studioRuntime`. */
export function transactInTheOpenProjectCommand(
  studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>,
): (sent: unknown, commandFromWindow: TatolabCommandFromWindow) => Promise<TatolabCommandAnswerTo<"transact_in_the_open_project">> {
  return windowCommand(studioRuntime, "transact_in_the_open_project", TransactInTheOpenProjectArguments, transactInTheOpenProject);
}
