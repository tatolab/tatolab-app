// The graph changes of every comp a window follows, pushed by the runtime for the open project that
// runs it as `graph_changed`, and the changes of the values its inputs read, pushed as
// `input_value_changed`. One connection makes both subscriptions for each project, so the runtime
// sends it no graph change for a value set live. The runtime refuses to subscribe a project it does
// not hold open, so that comp is subscribed again after a wait; once subscribed, the runtime
// follows the project across reloads itself.

import { Effect, Stream } from "effect";
import { inputValueReadOfThePort, type CompGraphInputValueChange } from "../shared/tatolab_backend_contract.js";
import type { ControlPushesFeed, ControlPushesFollowed, SubjectPushed } from "./control_pushes_followed_for_the_windows.js";
import type { ControlNotifications } from "./tatolab_runtime_control_operation_call.js";

/** A window that follows comp graphs: where each change of one it follows goes, a value change, or `null` to read the graph again. */
export interface WindowFollowingCompGraphs {
  sendTheWindowTheCompGraphChanged(comp: string, inputValueChange: CompGraphInputValueChange | null): void;
}

/** What a push of a followed comp carries: the change of what one input reads, or `null` when the graph is read again. */
export type CompGraphPushed = CompGraphInputValueChange | null;

/** Every comp graph the app's windows follow, each by its comp id. */
export type CompGraphChangesFollowedForTheWindows = ControlPushesFollowed<WindowFollowingCompGraphs>;

/** What an input, or the member of a bundle input it names, reads after an `input_value_changed`: a value, a link feeding it, or nothing at all. */
export function inputValueChangeOnTheWire(changed: ControlNotifications["input_value_changed"]): CompGraphInputValueChange {
  return { node: changed.node, input: changed.input, member: changed.member ?? null, value_read: inputValueReadOfThePort(changed) ?? { value: null, comes_from: null } };
}

/** Which open project runs each comp, as the runtime last listed them: a comp's graph changes are pushed as its project's. */
export interface CompsOfTheOpenProjects {
  /** The id of the open project that runs the comp `comp`; `null` when none is listed running it. */
  projectIdOfTheComp(comp: string): string | null;
  /** Each comp the open project `projectId` runs, as last listed. */
  compsOfTheProject(projectId: string): readonly string[];
}

/** No comp listed: each subject is taken for the open project it names. */
export const NO_COMPS_LISTED: CompsOfTheOpenProjects = { projectIdOfTheComp: () => null, compsOfTheProject: () => [] };

/** The subjects a push of the open project `projectId` reaches: the project itself and each comp of it. */
function theSubjectsOfTheProject(compsOfTheOpenProjects: CompsOfTheOpenProjects, projectId: string): readonly string[] {
  return [projectId, ...compsOfTheOpenProjects.compsOfTheProject(projectId).filter((comp) => comp !== projectId)];
}

/** What the runtime pushed about one open project, by its project id. */
interface ProjectPushed {
  readonly projectId: string;
  readonly pushed: CompGraphPushed;
}

/**
 * Comp graphs as followed on a connection: both subscriptions for the open project that runs each comp, each `graph_changed` and each
 * `input_value_changed` of a project handed to each comp of it.
 */
export function compGraphChangesFeed(compsOfTheOpenProjects: CompsOfTheOpenProjects): ControlPushesFeed<CompGraphPushed> {
  return {
    subjectAsTheLogNamesIt: "comp graph",
    // Looked up at each try: a comp the runtime did not list yet at the first is listed by the next.
    subscribe: (connection, comp) =>
      Effect.suspend(() => {
        const projects = [compsOfTheOpenProjects.projectIdOfTheComp(comp) ?? comp];
        return connection.call("subscribe_graph_changes", { projects }).pipe(Effect.andThen(connection.call("subscribe_input_value_changes", { projects })), Effect.asVoid);
      }),
    pushes: (connection) =>
      Stream.merge(
        connection.notifications("graph_changed").pipe(Stream.map((change): ProjectPushed => ({ projectId: change.project_id, pushed: null }))),
        connection.notifications("input_value_changed").pipe(Stream.map((changed): ProjectPushed => ({ projectId: changed.project_id, pushed: inputValueChangeOnTheWire(changed) }))),
      ).pipe(
        Stream.flatMap(({ projectId, pushed }) =>
          Stream.fromIterable(theSubjectsOfTheProject(compsOfTheOpenProjects, projectId).map((subject): SubjectPushed<CompGraphPushed> => ({ subject, pushed }))),
        ),
      ),
  };
}

/** Hand `windowFollowing` what the runtime pushed of `project`. */
export function tellTheWindowTheCompGraphChanged(windowFollowing: WindowFollowingCompGraphs, comp: string, pushed: CompGraphPushed): void {
  windowFollowing.sendTheWindowTheCompGraphChanged(comp, pushed);
}
