// When each node a window follows finishes its pictures, pushed by the runtime as
// `pictures_finished`. As with live performance, each window follows under a subject of its own, so
// it is sent the last minute as it starts. The runtime sends a connection the pictures of one node of
// each project, so a window that follows another node of a project takes it over from the others.

import { Effect, Stream } from "effect";
import type { FinishedPicturesReading } from "../shared/tatolab_backend_contract.js";
import type { CompsOfTheOpenProjects } from "./comp_graph_changes_followed_for_the_windows.js";
import type { ControlPushesFeed, ControlPushesFollowed, SubjectPushed } from "./control_pushes_followed_for_the_windows.js";
import { inWordsWhereTheRuntimeIsTooOldToMeasure } from "./live_performance_followed_for_the_windows.js";
import { RuntimeRefused } from "./runtime_control_failures.js";

/** A window that follows nodes' finished pictures: where those of each one it follows go. */
export interface WindowFollowingFinishedPictures {
  sendTheWindowThePicturesFinished(projectDirectory: string, node: string, reading: FinishedPicturesReading): void;
}

/** Every node whose finished pictures the app's windows follow, each as `finishedPicturesSubjectOf` names it. */
export type FinishedPicturesFollowedForTheWindows = ControlPushesFollowed<WindowFollowingFinishedPictures>;

/** What a window is told as another takes the project over to follow another node of it. */
export const ANOTHER_WINDOW_SHOWS_ANOTHER_NODE = "Another window shows the pictures of another node of this project. Pick the output again to show it here.";

/** The node `node` of the project in `projectDirectory` as the window of the contents `windowContentsId` follows it. A node's id holds no space. */
export function finishedPicturesSubjectOf(windowContentsId: number, projectDirectory: string, node: string): string {
  return `${windowContentsId} ${node} ${projectDirectory}`;
}

function followedUnder(subject: string): { projectDirectory: string; node: string } {
  const [, node = "", ...directory] = subject.split(" ");
  return { projectDirectory: directory.join(" "), node };
}

/** Nodes' finished pictures as followed on a connection: `subscribe_finished_pictures` for each, and each `pictures_finished` of it. */
export function finishedPicturesFeed(compsOfTheOpenProjects: CompsOfTheOpenProjects): ControlPushesFeed<FinishedPicturesReading> {
  const subscribedForEachSubject = new Map<string, { projectId: string; node: string }>();
  return {
    subjectAsTheLogNamesIt: "node's finished pictures",
    // Looked up at each try, as a project still loading is not listed yet.
    subscribe: (connection, subject) =>
      Effect.suspend(() => {
        const operation = "subscribe_finished_pictures";
        const { projectDirectory, node } = followedUnder(subject);
        const projectId = compsOfTheOpenProjects.projectIdOfTheProjectIn(projectDirectory);
        if (projectId === null) return Effect.fail(new RuntimeRefused({ operation, words: "The runtime does not have this project open.", byTheOperation: false, refusal: undefined }));
        subscribedForEachSubject.set(subject, { projectId, node });
        return connection.call(operation, { project_id: projectId, node }).pipe(Effect.mapError(inWordsWhereTheRuntimeIsTooOldToMeasure), Effect.asVoid);
      }),
    pushes: (connection) =>
      connection.notifications("pictures_finished").pipe(
        Stream.flatMap((finished) =>
          Stream.fromIterable(
            [...subscribedForEachSubject].flatMap(([subject, subscribed]): SubjectPushed<FinishedPicturesReading>[] => {
              if (subscribed.projectId !== finished.project_id) return [];
              if (subscribed.node === finished.node) return [{ subject, pushed: { kind: "finished", finished } }];
              return finished.starts_over ? [{ subject, pushed: { kind: "not_told", because: ANOTHER_WINDOW_SHOWS_ANOTHER_NODE } }] : [];
            }),
          ),
        ),
      ),
    pushedWhileNotFollowed: (because) => ({ kind: "not_told", because }),
  };
}

/** Hand `windowFollowing` the pictures finished by the node followed under `subject`; nothing as it is subscribed, which the last minute follows. */
export function tellTheWindowThePicturesFinished(windowFollowing: WindowFollowingFinishedPictures, subject: string, pushed: FinishedPicturesReading | null): void {
  if (pushed === null) return;
  const { projectDirectory, node } = followedUnder(subject);
  windowFollowing.sendTheWindowThePicturesFinished(projectDirectory, node, pushed);
}
