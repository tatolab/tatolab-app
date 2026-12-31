// What the runtime pushes of many subjects, as the host serves it to its views: each followed once
// however many views watch it, only while one does and the window is shown. All that was pushed of it
// is held for a view that starts watching after the others.

import { describeBackendRejection } from "../backend/tatolab_backend";
import type { StopWatching } from "./studio_view_contract";

/** How the subjects of one kind are followed, and what is held of one. */
export interface FollowingOfOneKind<Subject, Reading, Held> {
  readonly follow: (subject: Subject) => Promise<void>;
  readonly stopFollowing: (subject: Subject) => Promise<void>;
  /** What the views are told of a subject the backend would not follow. */
  readonly readingWhenRefused: (because: string) => Reading;
  /** What is held once `reading` came after `held`, `null` where nothing is; `null` for one to pass over, sent to who followed before. */
  readonly heldWith: (held: Held | null, reading: Reading) => Held | null;
  /** All that is held, as one reading. */
  readonly readingOfAllHeld: (held: Held) => Reading;
}

/** One subject, and what is held of it. */
class OneSubjectFollowed<Subject, Reading, Held> {
  private readonly listeners = new Set<(reading: Reading) => void>();
  /** `null` before the runtime pushed anything. */
  private held: Held | null = null;
  private isFollowed = false;

  constructor(
    private readonly subject: Subject,
    private readonly kind: FollowingOfOneKind<Subject, Reading, Held>,
  ) {}

  get isWatched(): boolean {
    return this.listeners.size > 0;
  }

  watch(listener: (reading: Reading) => void): StopWatching {
    const listenerOfThisWatch = (reading: Reading) => listener(reading);
    this.listeners.add(listenerOfThisWatch);
    if (this.held !== null) listenerOfThisWatch(this.kind.readingOfAllHeld(this.held));
    return () => void this.listeners.delete(listenerOfThisWatch);
  }

  /** Follow it while `isToBeFollowed`, letting go of what is held once it is not. */
  setFollowed(isToBeFollowed: boolean): void {
    if (isToBeFollowed === this.isFollowed) return;
    this.isFollowed = isToBeFollowed;
    if (isToBeFollowed) {
      void this.kind.follow(this.subject).catch((rejection: unknown) => this.take(this.kind.readingWhenRefused(describeBackendRejection(rejection))));
      return;
    }
    this.held = null;
    void this.kind.stopFollowing(this.subject).catch(() => undefined);
  }

  take(reading: Reading): void {
    if (!this.isFollowed) return;
    const held = this.kind.heldWith(this.held, reading);
    if (held === null) return;
    this.held = held;
    for (const listener of [...this.listeners]) listener(reading);
  }
}

/** Every watched subject of one kind, each named by the key `keyOf` makes of it. */
export class ReadingsFollowedWhileWatched<Subject, Reading, Held> {
  private readonly followedByKey = new Map<string, OneSubjectFollowed<Subject, Reading, Held>>();
  private isReadingAllowed = true;

  constructor(
    private readonly keyOf: (subject: Subject) => string,
    private readonly kind: FollowingOfOneKind<Subject, Reading, Held>,
  ) {}

  /** Follow them only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.isReadingAllowed = isAllowed;
    for (const followed of this.followedByKey.values()) this.updateWhetherItIsFollowed(followed);
  }

  take(subject: Subject, reading: Reading): void {
    this.followedByKey.get(this.keyOf(subject))?.take(reading);
  }

  watch(subject: Subject, listener: (reading: Reading) => void): StopWatching {
    const key = this.keyOf(subject);
    const followed = this.followedByKey.get(key) ?? new OneSubjectFollowed(subject, this.kind);
    this.followedByKey.set(key, followed);
    const stopTheListener = followed.watch(listener);
    this.updateWhetherItIsFollowed(followed);
    return () => {
      stopTheListener();
      this.updateWhetherItIsFollowed(followed);
      if (!followed.isWatched && this.followedByKey.get(key) === followed) this.followedByKey.delete(key);
    };
  }

  private updateWhetherItIsFollowed(followed: OneSubjectFollowed<Subject, Reading, Held>): void {
    followed.setFollowed(this.isReadingAllowed && followed.isWatched);
  }
}
