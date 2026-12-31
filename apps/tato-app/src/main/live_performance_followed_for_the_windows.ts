// What each project a window follows does in each second, pushed by the runtime as
// `live_performance_measured`. A window follows a project under a subject of its own, so the
// runtime is asked for the last minute again as each window starts to follow, and answers every
// window following that project with it. A window is told why while the runtime measures nothing.

import { Effect, Stream } from "effect";
import type { LivePerformanceReading } from "../shared/tatolab_backend_contract.js";
import type { CompsOfTheOpenProjects } from "./comp_graph_changes_followed_for_the_windows.js";
import type { ControlPushesFeed, ControlPushesFollowed, SubjectPushed } from "./control_pushes_followed_for_the_windows.js";
import { RuntimeRefused, type RuntimeControlFailure } from "./runtime_control_failures.js";

/** A window that follows projects' live performance: where what each one it follows did goes. */
export interface WindowFollowingLivePerformance {
  sendTheWindowTheLivePerformanceMeasured(projectDirectory: string, reading: LivePerformanceReading): void;
}

/** Every project whose live performance the app's windows follow, each as `livePerformanceSubjectOf` names it. */
export type LivePerformanceFollowedForTheWindows = ControlPushesFollowed<WindowFollowingLivePerformance>;

/** What a person is told when the runtime answering is from before it measured performance as a project plays. */
export const THE_RUNTIME_IS_TOO_OLD_TO_MEASURE = "The Tatolab runtime that is running is too old to measure this. Update it, then look again.";

/** `failure` of an operation that measures, in words for the person: an operation the runtime does not serve is a runtime from before it measured; any other keeps its own. */
export function inWordsWhereTheRuntimeIsTooOldToMeasure(failure: RuntimeControlFailure): RuntimeControlFailure {
  return failure._tag === "RuntimeRefused" && failure.refusal?.refusal_code === "operation_not_found" ? new RuntimeRefused({ ...failure, words: THE_RUNTIME_IS_TOO_OLD_TO_MEASURE }) : failure;
}

/** What a person is told of a project the runtime does not have open. */
export const THE_PROJECT_IS_NOT_OPEN = "The runtime does not have this project open.";

/** The id the runtime has the project in `projectDirectory` open under, for `operation`; refused where it has not. */
export function openProjectIdFor(operation: string, compsOfTheOpenProjects: CompsOfTheOpenProjects, projectDirectory: string): Effect.Effect<string, RuntimeRefused> {
  // Looked up at each try, as a project still loading is not listed yet.
  return Effect.suspend(() => {
    const projectId = compsOfTheOpenProjects.projectIdOfTheProjectIn(projectDirectory);
    return projectId === null ? Effect.fail(new RuntimeRefused({ operation, words: THE_PROJECT_IS_NOT_OPEN, byTheOperation: false, refusal: undefined })) : Effect.succeed(projectId);
  });
}

/** The project in `projectDirectory` as the window of the contents `windowContentsId` follows it, one subject for each window. */
export function livePerformanceSubjectOf(windowContentsId: number, projectDirectory: string): string {
  return `${windowContentsId} ${projectDirectory}`;
}

function projectDirectoryFollowedUnder(subject: string): string {
  return subject.slice(subject.indexOf(" ") + 1);
}

/** Projects' live performance as followed on a connection: `subscribe_live_performance` for the open project in each directory, and each `live_performance_measured` of it. */
export function livePerformanceFeed(compsOfTheOpenProjects: CompsOfTheOpenProjects): ControlPushesFeed<LivePerformanceReading> {
  const projectSubscribedForEachSubject = new Map<string, string>();
  return {
    subjectAsTheLogNamesIt: "project's live performance",
    subscribe: (connection, subject) =>
      Effect.gen(function* () {
        const operation = "subscribe_live_performance";
        const projectId = yield* openProjectIdFor(operation, compsOfTheOpenProjects, projectDirectoryFollowedUnder(subject));
        projectSubscribedForEachSubject.set(subject, projectId);
        yield* connection.call(operation, { projects: [projectId] }).pipe(Effect.mapError(inWordsWhereTheRuntimeIsTooOldToMeasure));
      }),
    unsubscribed: (subject) => void projectSubscribedForEachSubject.delete(subject),
    pushes: (connection) =>
      connection.notifications("live_performance_measured").pipe(
        Stream.flatMap((measured) =>
          Stream.fromIterable(
            [...projectSubscribedForEachSubject].flatMap(([subject, subscribed]): SubjectPushed<LivePerformanceReading>[] => (subscribed === measured.project_id ? [{ subject, pushed: { kind: "measured", measured } }] : [])),
          ),
        ),
      ),
    pushedWhileNotFollowed: (because) => ({ kind: "not_measured", because }),
  };
}

/** Hand `windowFollowing` what the project followed under `subject` did; nothing as it is subscribed, which the last minute follows. */
export function tellTheWindowTheLivePerformanceMeasured(windowFollowing: WindowFollowingLivePerformance, subject: string, pushed: LivePerformanceReading | null): void {
  if (pushed !== null) windowFollowing.sendTheWindowTheLivePerformanceMeasured(projectDirectoryFollowedUnder(subject), pushed);
}
