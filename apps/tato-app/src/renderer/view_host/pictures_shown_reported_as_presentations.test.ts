import { expect, test } from "vitest";
import type { BeatAsAPresenterFindsIt, PortViewerPresentation } from "../../shared/tatolab_backend_contract";
import { PicturesShownReportedAsPresentations } from "./pictures_shown_reported_as_presentations";

/** A display refreshed by hand and a runtime that answers each report with `answers`, or never while it is `null`. */
function windowOnADisplay() {
  const reports: PortViewerPresentation[] = [];
  let refreshAskedFor: ((refreshedAtMs: number) => void) | null = null;
  const window = {
    hasTheFocus: true,
    nowMs: 0,
    answers: (): Promise<BeatAsAPresenterFindsIt> => Promise.resolve("driven_by_this_presenter"),
  };
  const pictures = new PicturesShownReportedAsPresentations(
    (presentation) => {
      reports.push(presentation);
      return window.answers();
    },
    {
      requestTheNextRefresh: (whenRefreshed) => {
        refreshAskedFor = whenRefreshed;
        return 1;
      },
      cancelTheNextRefresh: () => {
        refreshAskedFor = null;
      },
      nowMs: () => window.nowMs,
      hasTheFocus: () => window.hasTheFocus,
    },
  );
  return {
    pictures,
    window,
    reports,
    sequences: () => reports.map((report) => report.sequence),
    isWaitingForARefresh: () => refreshAskedFor !== null,
    /** Refresh the display at `refreshedAtMs`, the window hearing of it `heardAfterMs` later, and let the runtime answer. */
    refreshAt: async (refreshedAtMs: number, heardAfterMs = 0) => {
      window.nowMs = refreshedAtMs + heardAfterMs;
      const whenRefreshed = refreshAskedFor;
      refreshAskedFor = null;
      whenRefreshed?.(refreshedAtMs);
      await new Promise((settle) => setTimeout(settle, 0));
    },
  };
}

test("each refresh is reported in nanoseconds with when it was shown and sent, never shown after it was sent", async () => {
  const { pictures, reports, refreshAt } = windowOnADisplay();
  pictures.aPictureCame("viewer-1", "studio");

  await refreshAt(100, 2.5);
  await refreshAt(116, -1);

  expect(reports).toEqual([
    { port_viewer: "viewer-1", sequence: 1, presented_at_ns: 100_000_000, sent_at_ns: 102_500_000 },
    { port_viewer: "viewer-1", sequence: 2, presented_at_ns: 115_000_000, sent_at_ns: 115_000_000 },
  ]);
});

test("the refreshes the window missed are counted, and those of a pause without the focus are not", async () => {
  const { pictures, window, sequences, refreshAt } = windowOnADisplay();
  pictures.aPictureCame("viewer-1", "studio");
  for (const refreshedAtMs of [0, 10, 20, 50]) await refreshAt(refreshedAtMs);
  expect(sequences()).toEqual([1, 2, 3, 6]);

  window.hasTheFocus = false;
  await refreshAt(60);
  await refreshAt(5_000);
  expect(sequences()).toHaveLength(4);
  window.hasTheFocus = true;
  await refreshAt(9_000);

  expect(sequences()).toEqual([1, 2, 3, 6, 7]);
});

test("a comp is reported once a refresh through the port viewer that has shown it longest, and every comp shares the window's count", async () => {
  const { pictures, reports, refreshAt, isWaitingForARefresh } = windowOnADisplay();
  pictures.aPictureCame("viewer-1", "studio");
  pictures.aPictureCame("viewer-2", "studio");
  pictures.aPictureCame("viewer-3", "lobby");
  await refreshAt(10);
  pictures.noPictureIsShown("viewer-1", "studio");
  await refreshAt(20);

  expect(reports.map((report) => [report.port_viewer, report.sequence])).toEqual([
    ["viewer-1", 1],
    ["viewer-3", 1],
    ["viewer-2", 2],
    ["viewer-3", 2],
  ]);
  pictures.noPictureIsShown("viewer-2", "studio");
  pictures.noPictureIsShown("viewer-3", "lobby");
  expect(isWaitingForARefresh()).toBe(false);
});

test("a project no presenter drives, or whose runtime refuses the report, is not told again until a picture is newly shown", async () => {
  const answersThatEndTheReports: (() => Promise<BeatAsAPresenterFindsIt>)[] = [() => Promise.resolve("not_driven_by_presenters"), () => Promise.reject("no operation `report_presentation`")];
  for (const answers of answersThatEndTheReports) {
    const { pictures, window, reports, refreshAt, isWaitingForARefresh } = windowOnADisplay();
    window.answers = answers;
    pictures.aPictureCame("viewer-1", "studio");
    await refreshAt(10);
    await refreshAt(20);
    expect(reports).toHaveLength(1);
    expect(isWaitingForARefresh()).toBe(false);

    pictures.aPictureCame("viewer-1", "studio");
    expect(isWaitingForARefresh()).toBe(false);
    pictures.noPictureIsShown("viewer-1", "studio");
    pictures.aPictureCame("viewer-1", "studio");
    await refreshAt(30);
    expect(reports).toHaveLength(2);
  }
});

test("a project another presenter drives is still told, so this window takes over once the other stops", async () => {
  const { pictures, window, reports, refreshAt } = windowOnADisplay();
  window.answers = () => Promise.resolve("driven_by_another_presenter");
  pictures.aPictureCame("viewer-1", "studio");
  await refreshAt(10);
  await refreshAt(20);

  expect(reports).toHaveLength(2);
});

test("a report refused as its port viewer closed does not end the reports of the comp's other port viewer", async () => {
  const { pictures, window, reports, refreshAt } = windowOnADisplay();
  pictures.aPictureCame("viewer-1", "studio");
  pictures.aPictureCame("viewer-2", "studio");
  window.answers = () => {
    pictures.noPictureIsShown("viewer-1", "studio");
    return Promise.reject("the window holds no port viewer `viewer-1` open");
  };
  await refreshAt(10);
  window.answers = () => Promise.resolve("driven_by_this_presenter");
  await refreshAt(20);

  expect(reports.map((report) => report.port_viewer)).toEqual(["viewer-1", "viewer-2"]);
});

test("a runtime that does not answer is sent no more than eight reports, and the refreshes left out are counted", async () => {
  const { pictures, window, sequences, refreshAt } = windowOnADisplay();
  const answer: (() => void)[] = [];
  window.answers = () => new Promise((resolve) => answer.push(() => resolve("driven_by_this_presenter")));
  pictures.aPictureCame("viewer-1", "studio");
  for (let refresh = 1; refresh <= 12; refresh += 1) await refreshAt(refresh * 10);
  expect(sequences()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

  answer.forEach((resolve) => resolve());
  await refreshAt(130);
  await refreshAt(140);

  expect(sequences().at(-1)).toBeGreaterThanOrEqual(13);
});
