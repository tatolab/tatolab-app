// The performance recordings as the host serves them to its views: one listing, however many views
// watch it, read while one does and the window is shown. It is listed again as the runtime says
// the recordings changed, twice a second while one is under way, so its time, size and events
// lost move on, and every few seconds while it cannot be listed, as before a runtime answers.

import { jsonTextOf, type WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PerformanceRecordingChange, PerformanceRecordingExported, PerformanceRecordingExporting, PerformanceRecordingsReading } from "../../shared/tatolab_backend_contract";
import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import type { PerformanceRecordingChanging, StopWatching } from "./studio_view_contract";

/** What the host lists, changes and follows the performance recordings through. */
type PerformanceRecordingsBackend = Pick<
  TatolabBackend,
  | "listPerformanceRecordings"
  | "startAPerformanceRecordingOfTheOpenProject"
  | "changeAPerformanceRecording"
  | "exportAPerformanceRecording"
  | "exportATableComparingPerformanceRecordings"
  | "followPerformanceRecordings"
  | "stopFollowingPerformanceRecordings"
  | "onPerformanceRecordingsChanged"
>;

/** How long after a listing holding a recording under way the next is read. */
export const LISTED_AGAIN_WHILE_RECORDING_MILLISECONDS = 500;

/** How long after the recordings could not be listed they are asked for again. */
export const LISTED_AGAIN_AFTER_A_REFUSAL_MILLISECONDS = 3_000;

function millisecondsUntilListedAgain(reading: PerformanceRecordingsReading): number | null {
  if (reading.kind === "not_listed") return LISTED_AGAIN_AFTER_A_REFUSAL_MILLISECONDS;
  return reading.listing.recordings.some((recording) => (recording.ended ?? null) === null) ? LISTED_AGAIN_WHILE_RECORDING_MILLISECONDS : null;
}

/** The performance recordings, read through `backend` while a view watches them. */
export class PerformanceRecordingsReadings {
  private readonly listeners = new Set<(reading: PerformanceRecordingsReading) => void>();
  private latestReading: PerformanceRecordingsReading | null = null;
  private latestReadingText: string | null = null;
  private isReadingAllowed = true;
  private isRead = false;
  private isFollowed = false;
  private isListingInFlight = false;
  private isAnotherListingWanted = false;
  private nextListingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly backend: PerformanceRecordingsBackend) {
    backend.onPerformanceRecordingsChanged(() => this.listThemAgain());
  }

  /** Read only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.isReadingAllowed = isAllowed;
    this.updateWhetherTheyAreRead();
  }

  readonly watchPerformanceRecordings = (listener: (reading: PerformanceRecordingsReading) => void): StopWatching => {
    const listenerOfThisWatch = (reading: PerformanceRecordingsReading) => listener(reading);
    this.listeners.add(listenerOfThisWatch);
    if (this.latestReading !== null) listenerOfThisWatch(this.latestReading);
    this.updateWhetherTheyAreRead();
    return () => {
      this.listeners.delete(listenerOfThisWatch);
      this.updateWhetherTheyAreRead();
    };
  };

  readonly startARecordingOfTheOpenProject = (counts: WhatARecordingCounts): Promise<PerformanceRecordingChanging> => this.changed(this.backend.startAPerformanceRecordingOfTheOpenProject(counts));

  readonly changeARecording = (recording: string, change: PerformanceRecordingChange): Promise<PerformanceRecordingChanging> => this.changed(this.backend.changeAPerformanceRecording(recording, change));

  readonly exportARecording = (recording: string, suggestedName: string): Promise<PerformanceRecordingExporting> => this.exported(this.backend.exportAPerformanceRecording(recording, suggestedName));

  readonly exportATableComparingRecordings = (table: string, suggestedName: string): Promise<PerformanceRecordingExporting> => this.exported(this.backend.exportATableComparingPerformanceRecordings(table, suggestedName));

  private exported(asked: Promise<PerformanceRecordingExported | null>): Promise<PerformanceRecordingExporting> {
    return asked.then(
      (exported): PerformanceRecordingExporting => (exported === null ? { kind: "nothing_chosen" } : { kind: "exported", exported }),
      (rejection: unknown): PerformanceRecordingExporting => ({ kind: "not_exported", because: describeBackendRejection(rejection) }),
    );
  }

  private changed(change: Promise<void>): Promise<PerformanceRecordingChanging> {
    return change.then(
      (): PerformanceRecordingChanging => {
        this.listThemAgain();
        return { kind: "changed" };
      },
      (rejection: unknown): PerformanceRecordingChanging => {
        this.listThemAgain();
        return { kind: "not_changed", because: describeBackendRejection(rejection) };
      },
    );
  }

  private updateWhetherTheyAreRead(): void {
    const isToBeRead = this.isReadingAllowed && this.listeners.size > 0;
    if (isToBeRead === this.isRead) return;
    this.isRead = isToBeRead;
    if (isToBeRead) {
      this.listThemAgain();
      return;
    }
    clearTimeout(this.nextListingTimer);
    this.isAnotherListingWanted = false;
    if (!this.isFollowed) return;
    this.isFollowed = false;
    void this.backend.stopFollowingPerformanceRecordings().catch(() => undefined);
  }

  /** List them now while they are read, or once more right after the listing in flight. */
  private listThemAgain(): void {
    if (!this.isRead) return;
    if (this.isListingInFlight) {
      this.isAnotherListingWanted = true;
      return;
    }
    clearTimeout(this.nextListingTimer);
    this.isListingInFlight = true;
    void this.backend
      .listPerformanceRecordings()
      .then(
        (listing): PerformanceRecordingsReading => ({ kind: "listed", listing }),
        (rejection: unknown): PerformanceRecordingsReading => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
      )
      .then((reading) => {
        this.isListingInFlight = false;
        this.publish(reading);
        this.followOnceListed(reading);
        const isAnotherListingWanted = this.isAnotherListingWanted;
        this.isAnotherListingWanted = false;
        if (isAnotherListingWanted) return this.listThemAgain();
        const milliseconds = this.isRead ? millisecondsUntilListedAgain(reading) : null;
        if (milliseconds !== null) this.nextListingTimer = setTimeout(() => this.listThemAgain(), milliseconds);
      });
  }

  /** Follow their changes once a runtime has listed them, so one too old to record is never asked to. */
  private followOnceListed(reading: PerformanceRecordingsReading): void {
    if (!this.isRead || this.isFollowed || reading.kind === "not_listed") return;
    this.isFollowed = true;
    // One that began between the listing and the following is told of to nobody, so they are listed once more.
    void this.backend.followPerformanceRecordings().then(
      () => this.listThemAgain(),
      () => {
        this.isFollowed = false;
      },
    );
  }

  private publish(reading: PerformanceRecordingsReading): void {
    const readingText = jsonTextOf(reading);
    if (readingText === this.latestReadingText) return;
    this.latestReadingText = readingText;
    this.latestReading = reading;
    for (const listener of [...this.listeners]) listener(reading);
  }
}
