// The runtime's project actions followed over one `/control/ws` connection, so the status is read
// again the moment a load, a run, a stop or any other action moves on, rather than at the status
// poll's next round, and each project's `.venv` sync is read as uv moves. Each
// `project_action_changed` names the action, which `describe_project_action` describes on the same
// connection; `missed` describes every action followed again. An action's sync is under way while
// it is on its `making_the_venv` step, and is handed over once as just ended when a later
// description carries it on another step or ended, so a sync shorter than a status round still
// reaches the window. A close, removal or deletion described as done, whichever client asked for
// it, tells of the project it let go of, so its studio window closes. A connection that cannot
// open, cannot subscribe, closes or breaks is opened again on a schedule, and what it noticed is
// forgotten.

import { Duration, Effect, Fiber, FiberSet, Latch, Result as EffectResult, type Scope, Stream } from "effect";
import { PROJECT_ACTION_STEP_MAKING_THE_VENV, type FailedProjectAction, type ProjectVenvSyncOfAProjectAction, type ProjectActionDescription } from "../shared/tatolab_backend_contract.js";
import { everyOneRead, jsonObject, requiredArray } from "./json_on_the_wire.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { projectActionDescriptionFromTheDescribeProjectActionToolResult } from "./project_action_description.js";
import { followedUntilTheConnectionEnds, runsOneAtATime, type AfterTheRun } from "./runtime_connection_following.js";
import { controlOperationOnTheConnectionReadWith, RuntimeControl } from "./tatolab_runtime_control_operation_call.js";

/** Each project's sync under way, and each that ended since the status last took them. */
export interface ProjectVenvSyncsUnderWayAndJustEnded {
  readonly underWay: ProjectVenvSyncOfAProjectAction[];
  readonly justEnded: ProjectVenvSyncOfAProjectAction[];
}

/** How long the project actions wait, after their connection could not open, could not subscribe, closed or broke, before they are followed again. */
export const PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER = Duration.millis(2_500);

function actionsUnderWayFromTheSubscribeResult(operationResult: unknown): Result<string[], string> {
  const subscribeResult = jsonObject(operationResult, "the subscribe_project_action_changes answer");
  if (!subscribeResult.ok) return subscribeResult;
  const actionsUnderWay = requiredArray(subscribeResult.value, "actions_under_way");
  if (!actionsUnderWay.ok) return actionsUnderWay;
  return everyOneRead(actionsUnderWay.value, (action) => (typeof action === "string" ? succeeded(action) : failedWith("an entry of actions_under_way is not an action's id")));
}

function syncOfTheAction(description: ProjectActionDescription): ProjectVenvSyncOfAProjectAction | null {
  return description.venv_sync === null ? null : { action: description.action, project_directory: description.project_directory, venv_sync: description.venv_sync };
}

function isMakingTheVenv(description: ProjectActionDescription): boolean {
  return description.state === "in_progress" && description.step === PROJECT_ACTION_STEP_MAKING_THE_VENV;
}

function hasEnded(description: ProjectActionDescription): boolean {
  return description.state !== "queued" && description.state !== "in_progress";
}

/** The action kinds after which the runtime no longer holds their project open: a close, a removal and a deletion, whichever client asked for it. */
const KINDS_THAT_LET_GO_OF_THE_PROJECT: ReadonlySet<string> = new Set(["close", "remove", "delete"]);

function letGoOfItsProject(description: ProjectActionDescription): boolean {
  return description.state === "done" && KINDS_THAT_LET_GO_OF_THE_PROJECT.has(description.kind);
}

/** Whether a description's sync that is no longer under way is handed over as just ended: not for an action already past its sync as the subscription began. */
type EndedSyncOfTheDescription = "hand_it_over" | "count_it_handed_over";

/** What the followed project actions have noticed over the connection open now: each sync under way or just ended, and each project whose latest action failed. */
export class ProjectActionsNoticed {
  private actionsFollowedUntilTheyEnd = new Set<string>();
  private actionsMakingTheVenv = new Map<string, ProjectActionDescription>();
  private actionsWhoseSyncWasHandedOver = new Set<string>();
  private syncsJustEnded: ProjectVenvSyncOfAProjectAction[] = [];
  private latestFailedActionOfEachProject = new Map<string, FailedProjectAction>();

  private actionsEverNoticed = new Set<string>();
  private latestActionNoticedOfEachProject = new Map<string, string>();
  private actionsThatToldOfTheirProjectLetGo = new Set<string>();

  /**
   * `whenTheRuntimeLetGoOfAProject` is told, once, the folder of each project a close, removal or deletion described as done let go of, unless an action of
   * the project first noticed after it, such as an open queued behind it as the project is opened again, has since taken the project up.
   */
  constructor(private readonly whenTheRuntimeLetGoOfAProject: (projectDirectory: string) => void) {}

  /** The syncs under way as last described, and each that ended since the last take, which this take empties. */
  takeTheProjectVenvSyncs(): ProjectVenvSyncsUnderWayAndJustEnded {
    const justEnded = this.syncsJustEnded;
    this.syncsJustEnded = [];
    const underWay = [...this.actionsMakingTheVenv.values()].flatMap((description) => syncOfTheAction(description) ?? []);
    return { underWay, justEnded };
  }

  /** Each project whose latest followed comp action failed, until another action of the project is described or the connection is lost. */
  projectActionFailuresNow(): FailedProjectAction[] {
    return [...this.latestFailedActionOfEachProject.values()];
  }

  /** Each action followed until it ends. */
  actionsFollowedNow(): string[] {
    return [...this.actionsFollowedUntilTheyEnd];
  }

  /** Notice `description`, telling of a project it let go of: whether a sync or a project's failure changed, so the status is read again. */
  noticeTheDescription(description: ProjectActionDescription, endedSyncOfTheDescription: EndedSyncOfTheDescription): boolean {
    const action = description.action;
    this.noticeWhetherTheActionLetGoOfItsProject(description);
    if (hasEnded(description)) this.actionsFollowedUntilTheyEnd.delete(action);
    else this.actionsFollowedUntilTheyEnd.add(action);
    const wasMakingTheVenv = this.actionsMakingTheVenv.has(action);
    let didTheSyncsChange = false;
    if (isMakingTheVenv(description)) {
      this.actionsMakingTheVenv.set(action, description);
      didTheSyncsChange = true;
    } else {
      this.actionsMakingTheVenv.delete(action);
      didTheSyncsChange = wasMakingTheVenv;
      const endedSync = syncOfTheAction(description);
      if (endedSync !== null && !this.actionsWhoseSyncWasHandedOver.has(action)) {
        this.actionsWhoseSyncWasHandedOver.add(action);
        if (endedSyncOfTheDescription === "hand_it_over" || wasMakingTheVenv) {
          this.syncsJustEnded.push(endedSync);
          didTheSyncsChange = true;
        }
      }
    }
    if (hasEnded(description)) this.actionsWhoseSyncWasHandedOver.delete(action);
    const didTheProjectsFailureChange = this.noticeWhetherTheActionFailed(description);
    return didTheSyncsChange || didTheProjectsFailureChange;
  }

  /** Stop following `action`, which the runtime no longer describes: whether a sync under way ended, so the status is read again. */
  noticeTheActionWasNotDescribed(action: string): boolean {
    this.actionsFollowedUntilTheyEnd.delete(action);
    return this.actionsMakingTheVenv.delete(action);
  }

  private noticeWhetherTheActionLetGoOfItsProject(description: ProjectActionDescription): void {
    const { action, project_directory: projectDirectory } = description;
    if (!this.actionsEverNoticed.has(action)) {
      this.actionsEverNoticed.add(action);
      this.latestActionNoticedOfEachProject.set(projectDirectory, action);
    }
    if (!letGoOfItsProject(description) || this.actionsThatToldOfTheirProjectLetGo.has(action)) return;
    if (this.latestActionNoticedOfEachProject.get(projectDirectory) !== action) return;
    this.actionsThatToldOfTheirProjectLetGo.add(action);
    this.whenTheRuntimeLetGoOfAProject(projectDirectory);
  }

  /** Forget everything noticed, as the connection is lost: whether a sync was under way, so the status is read again. */
  forget(): boolean {
    const hadAnySyncUnderWay = this.actionsMakingTheVenv.size > 0;
    this.actionsFollowedUntilTheyEnd = new Set();
    this.actionsMakingTheVenv = new Map();
    this.actionsWhoseSyncWasHandedOver = new Set();
    this.latestFailedActionOfEachProject = new Map();
    return hadAnySyncUnderWay;
  }

  private noticeWhetherTheActionFailed(description: ProjectActionDescription): boolean {
    const failureHeld = this.latestFailedActionOfEachProject.get(description.project_directory);
    if (description.state === "failed" && description.failed_because !== null) {
      if (failureHeld?.action === description.action) return false;
      this.latestFailedActionOfEachProject.set(description.project_directory, {
        action: description.action,
        project_directory: description.project_directory,
        kind: description.kind,
        failed_because: description.failed_because,
      });
      return true;
    }
    if (failureHeld === undefined || failureHeld.action === description.action) return false;
    this.latestFailedActionOfEachProject.delete(description.project_directory);
    return true;
  }
}

/** The project actions followed for the status. */
export interface ProjectActionsFollowedForTheStatus {
  /** Start following the project actions, as the app has opened; a second follow starts nothing. */
  readonly follow: Effect.Effect<void>;
}

/**
 * The project actions followed into `noticed` from `follow` for as long as the scope is open, the status read again with
 * `readTheStatusAgain` as each one moves on.
 */
export function projectActionsFollowedForTheStatus(
  noticed: ProjectActionsNoticed,
  readTheStatusAgain: () => void,
): Effect.Effect<ProjectActionsFollowedForTheStatus, never, RuntimeControl | Scope.Scope> {
  return Effect.gen(function* () {
    const runtimeControl = yield* RuntimeControl;
    const followingStarted = yield* Latch.make(false);
    const readTheStatusAgainWhen = (didItChange: boolean) =>
      Effect.sync(() => {
        if (didItChange) readTheStatusAgain();
      });

    /** The actions under way, followed over one connection until the runtime closes it: why it ended. */
    const followedOverOneConnection = Effect.gen(function* () {
      const connection = yield* runtimeControl.connect;
      yield* Effect.addFinalizer(() => readTheStatusAgainWhen(noticed.forget()));
      const describing = yield* FiberSet.make<void, never>();
      /** Each action described and noticed, one describe of an action at a time; an ended sync is handed over when any describe asked for since would. */
      const describes = runsOneAtATime<EndedSyncOfTheDescription>(
        describing,
        Effect.fnUntraced(function* (action: string, endedSyncOfTheDescription: EndedSyncOfTheDescription): Effect.fn.Return<AfterTheRun> {
          const description = yield* Effect.result(
            controlOperationOnTheConnectionReadWith(connection, "describe_project_action", { action }, projectActionDescriptionFromTheDescribeProjectActionToolResult),
          );
          if (EffectResult.isFailure(description)) {
            yield* Effect.logWarning("a project action could not be described, so the Activity panel shows no sync for it").pipe(Effect.annotateLogs({ action, because: description.failure.words }));
            yield* readTheStatusAgainWhen(noticed.noticeTheActionWasNotDescribed(action));
            return "stop";
          }
          yield* readTheStatusAgainWhen(noticed.noticeTheDescription(description.success, endedSyncOfTheDescription));
          return "run_what_was_asked_since";
        }),
        (askedBefore, askedSince) => (askedSince === "hand_it_over" ? askedSince : askedBefore),
      );

      const changesNoticed = yield* connection.notifications("project_action_changed").pipe(
        Stream.runForEach((change) =>
          Effect.suspend(() => {
            readTheStatusAgain();
            const actionsToDescribe = change.change === "changed" && typeof change.action === "string" ? [change.action] : noticed.actionsFollowedNow();
            return Effect.forEach(actionsToDescribe, (action) => describes.ask(action, "hand_it_over"), { discard: true });
          }),
        ),
        Effect.forkScoped({ startImmediately: true }),
      );
      const actionsUnderWay = yield* controlOperationOnTheConnectionReadWith(connection, "subscribe_project_action_changes", {}, actionsUnderWayFromTheSubscribeResult);
      readTheStatusAgain();
      yield* Effect.forEach(actionsUnderWay, (action) => describes.ask(action, "count_it_handed_over"), { discard: true });
      return yield* Effect.raceAllFirst([
        connection.closedByTheRuntime,
        Fiber.join(changesNoticed).pipe(Effect.as("the runtime's project action changes on the /control/ws connection ended")),
        FiberSet.join(describing).pipe(Effect.andThen(Effect.never)),
      ]);
    });

    yield* Effect.gen(function* () {
      yield* followingStarted.await;
      return yield* Effect.forever(
        Effect.gen(function* () {
          const whyItEnded = yield* followedUntilTheConnectionEnds(followedOverOneConnection, (why) => why, "following the project actions");
          yield* Effect.logInfo("will follow the project actions again").pipe(Effect.annotateLogs({ because: whyItEnded }));
          yield* Effect.sleep(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
        }),
      );
    }).pipe(Effect.forkScoped);

    return { follow: followingStarted.open.pipe(Effect.asVoid) } satisfies ProjectActionsFollowedForTheStatus;
  });
}
