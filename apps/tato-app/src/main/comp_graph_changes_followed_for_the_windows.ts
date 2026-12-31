// The graph changes of every comp a window follows, pushed by the runtime for the open project that
// runs it as `graph_changed`, and the changes of the values its inputs read, pushed as
// `input_value_changed`. One connection makes both subscriptions for each project, so the runtime
// sends it no graph change for a value set live. The runtime refuses to subscribe a project it does
// not hold open, so that comp is subscribed again after a wait; once subscribed, the runtime
// follows the project across reloads itself.

import { Effect, Stream } from "effect";
import { inputValueReadOfThePort, type CompGraphInputValueChange } from "../shared/tatolab_backend_contract.js";
import type { ControlPushesFeed, ControlPushesFollowed, SubjectPushed } from "./control_pushes_followed_for_the_windows.js";
import { RuntimeRefused } from "./runtime_control_failures.js";
import type { ControlNotifications } from "./tatolab_runtime_control_operation_call.js";

/** A window that follows comp graphs: where each change of one it follows goes, a value change, or `null` to read the graph again. */
export interface WindowFollowingCompGraphs {
  sendTheWindowTheCompGraphChanged(comp: string, inputValueChange: CompGraphInputValueChange | null): void;
}

/** What a push of a followed comp carries: the change of what one input reads, or `null` when the graph is read again. */
export type CompGraphPushed = CompGraphInputValueChange | null;

/** Every comp graph the app's windows follow, each as `compGraphSubjectOf` names it. */
export type CompGraphChangesFollowedForTheWindows = ControlPushesFollowed<WindowFollowingCompGraphs>;

/** What an input, or the member of a bundle input it names, reads after an `input_value_changed`: a value, a link feeding it, or nothing at all. */
export function inputValueChangeOnTheWire(changed: ControlNotifications["input_value_changed"]): CompGraphInputValueChange {
  return { node: changed.node, input: changed.input, member: changed.member ?? null, value_read: inputValueReadOfThePort(changed) ?? { value: null, comes_from: null } };
}

/** Which open project runs each comp, as the runtime last listed them: a comp's graph changes are pushed as its project's. */
export interface CompsOfTheOpenProjects {
  /** The id of the open project that runs the comp `followed` names; `null` when none is listed running it. */
  projectIdOfTheComp(followed: CompOfAProjectFollowed): string | null;
  /** The id of the open project in `projectFolder`; `null` when none is listed there. */
  projectIdOfTheProjectIn(projectFolder: string): string | null;
}

/** One comp a window follows: by its id, and by the folder of the project it is of, `null` when the window names none. */
export interface CompOfAProjectFollowed {
  readonly comp: string;
  readonly projectFolder: string | null;
}

/** `followed` as the subject its pushes are followed under, so a comp two projects hold is one subject for each. */
export function compGraphSubjectOf({ comp, projectFolder }: CompOfAProjectFollowed): string {
  return projectFolder === null ? comp : `${projectFolder}${COMP_AFTER_ITS_PROJECT_FOLDER}${comp}`;
}

/** What parts a project's folder from the comp in a subject: a character no comp's id holds. */
const COMP_AFTER_ITS_PROJECT_FOLDER = " > ";

function compFollowedUnder(subject: string): CompOfAProjectFollowed {
  const at = subject.lastIndexOf(COMP_AFTER_ITS_PROJECT_FOLDER);
  return at === -1 ? { comp: subject, projectFolder: null } : { comp: subject.slice(at + COMP_AFTER_ITS_PROJECT_FOLDER.length), projectFolder: subject.slice(0, at) };
}

/** Each comp and each folder followed taken for the open project of that id. */
export const EACH_COMP_ITS_OWN_PROJECT: CompsOfTheOpenProjects = { projectIdOfTheComp: ({ comp }) => comp, projectIdOfTheProjectIn: (projectFolder) => projectFolder };

/** Whether a subject is the comp `comp`, of whichever project: a window follows a comp of one project at a time. */
export function isTheCompFollowedUnder(comp: string): (subject: string) => boolean {
  return (subject) => compFollowedUnder(subject).comp === comp;
}

/** What the runtime pushed about one open project, by its project id. */
interface ProjectPushed {
  readonly projectId: string;
  readonly pushed: CompGraphPushed;
}

/**
 * Comp graphs as followed on a connection: both subscriptions for the open project that runs each comp, each `graph_changed` and each
 * `input_value_changed` of a project handed to each comp followed that was subscribed as that project's.
 */
export function compGraphChangesFeed(compsOfTheOpenProjects: CompsOfTheOpenProjects): ControlPushesFeed<CompGraphPushed> {
  const projectSubscribedForEachSubject = new Map<string, string>();
  return {
    subjectAsTheLogNamesIt: "comp graph",
    // Looked up at each try, as a project still loading does not list its comps yet. The runtime would take the comp's own id by then, but it pushes every change under the project's.
    subscribe: (connection, subject) =>
      Effect.suspend(() => {
        const followed = compFollowedUnder(subject);
        const listedProjectId = compsOfTheOpenProjects.projectIdOfTheComp(followed);
        if (listedProjectId === null && followed.projectFolder !== null) {
          return Effect.fail(new RuntimeRefused({ operation: "subscribe_graph_changes", words: `The runtime lists no comp ${followed.comp} yet.`, byTheOperation: false, refusal: undefined }));
        }
        const projectId = listedProjectId ?? followed.comp;
        projectSubscribedForEachSubject.set(subject, projectId);
        const projects = [projectId];
        return connection.call("subscribe_graph_changes", { projects }).pipe(Effect.andThen(connection.call("subscribe_input_value_changes", { projects })), Effect.asVoid);
      }),
    pushes: (connection) =>
      Stream.merge(
        connection.notifications("graph_changed").pipe(Stream.map((change): ProjectPushed => ({ projectId: change.project_id, pushed: null }))),
        connection.notifications("input_value_changed").pipe(Stream.map((changed): ProjectPushed => ({ projectId: changed.project_id, pushed: inputValueChangeOnTheWire(changed) }))),
      ).pipe(
        Stream.flatMap(({ projectId, pushed }) =>
          Stream.fromIterable([...projectSubscribedForEachSubject].flatMap(([subject, subscribed]): SubjectPushed<CompGraphPushed>[] => (subscribed === projectId ? [{ subject, pushed }] : []))),
        ),
      ),
  };
}

/** Hand `windowFollowing` what the runtime pushed of the comp followed under `subject`. */
export function tellTheWindowTheCompGraphChanged(windowFollowing: WindowFollowingCompGraphs, subject: string, pushed: CompGraphPushed): void {
  windowFollowing.sendTheWindowTheCompGraphChanged(compFollowedUnder(subject).comp, pushed);
}
