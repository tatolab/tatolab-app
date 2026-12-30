// Which window a command that follows the runtime's pushes, or stops following them, came from: a
// studio window or a view popped out of one, the only windows told of a push.

import { Effect } from "effect";
import { StudioWindows, type WindowFollowingTheRuntime } from "./studio_runtime.js";
import type { TatolabCommandFromWindow } from "./tatolab_command_answers.js";
import { CommandRefused } from "./window_command.js";

/** The window a command came from when it follows the runtime's pushes, a studio window or a view popped out of one; `null` for any other. */
function windowFollowingTheRuntimeOf(commandFromWindow: TatolabCommandFromWindow) {
  return StudioWindows.use((studioWindows) => Effect.succeed(studioWindows.windowFollowingTheRuntimeOf(commandFromWindow)));
}

/** The window a command came from as one that follows the runtime's pushes; refused with `refusal` from any other. */
export function windowFollowingTheRuntime(commandFromWindow: TatolabCommandFromWindow, refusal: string) {
  return windowFollowingTheRuntimeOf(commandFromWindow).pipe(
    Effect.flatMap((windowFollowing) => (windowFollowing === null ? Effect.fail(new CommandRefused({ words: refusal })) : Effect.succeed(windowFollowing))),
  );
}

/** `stop` of the window a command came from, when it is one that follows the runtime's pushes; nothing from any other. */
export function whenAWindowFollowsTheRuntime<Services>(commandFromWindow: TatolabCommandFromWindow, stop: (windowFollowing: WindowFollowingTheRuntime) => Effect.Effect<void, never, Services>) {
  return windowFollowingTheRuntimeOf(commandFromWindow).pipe(
    Effect.flatMap((windowFollowing) => (windowFollowing === null ? Effect.void : stop(windowFollowing))),
    Effect.as(null),
  );
}
