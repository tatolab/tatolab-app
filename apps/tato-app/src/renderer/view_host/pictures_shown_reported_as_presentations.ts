// The window's part of a project's beat driven by the display it is shown on: while the window has the focus and shows the
// picture of a running node, each refresh of its display is reported to the runtime, which ticks the project on it when the
// project's clock names a presenter as its beat's source.

import type { BeatAsAPresenterFindsIt, PortViewerPresentation } from "../../shared/tatolab_backend_contract";

/** The refreshes of the display the window is on, and whether the window has the focus. */
export interface RefreshesOfTheWindowsDisplay {
  /** Calls `whenRefreshed` once the display next refreshes, with when it did on `nowMs`'s clock. */
  requestTheNextRefresh(whenRefreshed: (refreshedAtMs: number) => void): number;
  cancelTheNextRefresh(requested: number): void;
  /** Now, in milliseconds on a clock that never runs backwards. */
  nowMs(): number;
  hasTheFocus(): boolean;
}

/** The refreshes of the display this document is shown on. */
export const REFRESHES_OF_THIS_DOCUMENTS_DISPLAY: RefreshesOfTheWindowsDisplay = {
  requestTheNextRefresh: (whenRefreshed) => requestAnimationFrame(whenRefreshed),
  cancelTheNextRefresh: (requested) => cancelAnimationFrame(requested),
  nowMs: () => performance.now(),
  hasTheFocus: () => document.hasFocus(),
};

const NANOSECONDS_PER_MILLISECOND = 1_000_000;

/** How many of the latest refreshes say how long the display takes between two of them. */
const REFRESHES_THE_DISPLAYS_RATE_IS_READ_FROM = 32;

/** The most reports of one comp left unanswered at once, past which a refresh is not reported and its tick is skipped, so a runtime slow to answer is not sent more than it takes. */
const MOST_REPORTS_UNANSWERED = 8;

/** A comp the window shows pictures of. */
interface CompShown {
  /** The port viewers whose picture of it the window shows, the one that has longest first. */
  readonly portViewers: Set<string>;
  /** False once the runtime answered that no presenter drives its project's beat, or refused a report, until a port viewer of it shows its first picture again, as it does after the project loads again. */
  areReportsWanted: boolean;
  reportsUnanswered: number;
}

/** Reports each refresh of the window's display for each comp the window shows a picture of, through the port viewer that has shown one longest, until the runtime answers that no presenter drives its project's beat. */
export class PicturesShownReportedAsPresentations {
  private readonly compsShown = new Map<string, CompShown>();
  private refreshRequested: number | null = null;
  /** The window's count of refreshes, one for every comp, as the runtime hears of one presenter. */
  private sequence = 0;
  /** When the display refreshed last, `null` before the first refresh and once the window lost the focus. */
  private refreshedLastAtMs: number | null = null;
  private latestIntervalsMs: number[] = [];

  constructor(
    private readonly reportPresentation: (presentation: PortViewerPresentation) => Promise<BeatAsAPresenterFindsIt>,
    private readonly display: RefreshesOfTheWindowsDisplay,
  ) {}

  /** `portViewer` handed the window a picture of `comp`, which it shows from now on. */
  aPictureCame(portViewer: string, comp: string): void {
    const compShown = this.compsShown.get(comp) ?? { portViewers: new Set<string>(), areReportsWanted: true, reportsUnanswered: 0 };
    if (compShown.portViewers.has(portViewer)) return;
    this.compsShown.set(comp, compShown);
    compShown.portViewers.add(portViewer);
    compShown.areReportsWanted = true;
    this.refreshRequested ??= this.requestTheNextRefresh();
  }

  /** The window shows no picture of `portViewer` any more: it closed, ended, is reopening, or read a message that is no picture. */
  noPictureIsShown(portViewer: string, comp: string): void {
    const compShown = this.compsShown.get(comp);
    if (compShown === undefined) return;
    compShown.portViewers.delete(portViewer);
    if (compShown.portViewers.size === 0) this.compsShown.delete(comp);
    if (this.compsShown.size === 0) this.stop();
  }

  private requestTheNextRefresh(): number {
    return this.display.requestTheNextRefresh((refreshedAtMs) => this.refreshed(refreshedAtMs));
  }

  private stop(): void {
    if (this.refreshRequested !== null) this.display.cancelTheNextRefresh(this.refreshRequested);
    this.refreshRequested = null;
    this.forgetTheDisplaysRate();
  }

  private forgetTheDisplaysRate(): void {
    this.refreshedLastAtMs = null;
    this.latestIntervalsMs = [];
  }

  private refreshed(refreshedAtMs: number): void {
    this.refreshRequested = null;
    const compsToReport = [...this.compsShown.values()].filter((compShown) => compShown.areReportsWanted);
    if (compsToReport.length === 0) {
      this.forgetTheDisplaysRate();
      return;
    }
    this.refreshRequested = this.requestTheNextRefresh();
    if (!this.display.hasTheFocus()) {
      this.forgetTheDisplaysRate();
      return;
    }
    this.sequence += this.refreshesSinceTheLast(refreshedAtMs);
    for (const compShown of compsToReport) if (compShown.reportsUnanswered < MOST_REPORTS_UNANSWERED) this.report(compShown, refreshedAtMs);
  }

  /** How many times the display refreshed since the last refresh this heard of, the ones the window missed counted by the shortest time it has lately taken between two. */
  private refreshesSinceTheLast(refreshedAtMs: number): number {
    const intervalMs = this.refreshedLastAtMs === null ? 0 : refreshedAtMs - this.refreshedLastAtMs;
    this.refreshedLastAtMs = refreshedAtMs;
    if (intervalMs <= 0) return 1;
    this.latestIntervalsMs = [...this.latestIntervalsMs, intervalMs].slice(-REFRESHES_THE_DISPLAYS_RATE_IS_READ_FROM);
    return Math.max(1, Math.round(intervalMs / Math.min(...this.latestIntervalsMs)));
  }

  private report(compShown: CompShown, refreshedAtMs: number): void {
    const [portViewer] = compShown.portViewers;
    if (portViewer === undefined) return;
    const sentAtMs = this.display.nowMs();
    compShown.reportsUnanswered += 1;
    this.reportPresentation({
      port_viewer: portViewer,
      sequence: this.sequence,
      presented_at_ns: Math.round(Math.min(refreshedAtMs, sentAtMs) * NANOSECONDS_PER_MILLISECOND),
      sent_at_ns: Math.round(sentAtMs * NANOSECONDS_PER_MILLISECOND),
    })
      .then(
        (beat) => beat !== "not_driven_by_presenters",
        // A port viewer closed or reopening as its report arrived is no answer about the project; any other refusal is one, as from a runtime that takes no reports.
        () => !compShown.portViewers.has(portViewer),
      )
      .then((isWanted) => {
        compShown.reportsUnanswered -= 1;
        if (!isWanted) compShown.areReportsWanted = false;
      });
  }
}
