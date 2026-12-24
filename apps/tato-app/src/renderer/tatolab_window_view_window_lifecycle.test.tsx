// @vitest-environment happy-dom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ProjectClosing } from "../shared/tatolab_electron_bridge_contract";
import { PROJECT_CLOSING_SHOWN_AFTER_MS } from "./studio_shell/project_closing_view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTatolabBackend } from "../../mock/mock_tatolab_backend";
import { readMockTatolabOptions } from "../../mock/mock_tatolab_options";
import { mountedWindowOverTheMock, PULSE_STAGE_MAIN_COMP, textOf, cleanUpTheWindowsOfEarlierTests } from "./tatolab_window_view_test_support";
import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";

// Monaco left in the page listens on the document's body and rejects on events of every later test, so
// Code's editor here says Monaco didn't load; the code pane's text and saves are tested beside it.
vi.mock("@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_monaco", () => {
  throw new Error("Monaco is not loaded in the window's tests.");
});

afterEach(cleanUpTheWindowsOfEarlierTests);

describe("the window's first status", () => {
  it("is announced once, when the first contentful paint is presented after it is in the page, and never again for a later status", async () => {
    let presentTheFirstContentfulPaint: () => void = () => expect.unreachable("nothing observed the paints");
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        constructor(paintCallback: (paintEntries: { getEntriesByName(paintName: string): unknown[] }) => void) {
          presentTheFirstContentfulPaint = () => paintCallback({ getEntriesByName: (paintName) => (paintName === "first-contentful-paint" ? [{}] : []) });
        }
        observe() {}
        disconnect() {
          presentTheFirstContentfulPaint = () => undefined;
        }
      },
    );
    const studioShownAtEachAnnouncement: boolean[] = [];
    const { showStatusAsTheBackendWould, backend } = await mountedWindowOverTheMock("state=running", {}, () =>
      studioShownAtEachAnnouncement.push(document.querySelector("[data-studio-window]") !== null),
    );

    expect(studioShownAtEachAnnouncement).toEqual([]);
    presentTheFirstContentfulPaint();
    expect(studioShownAtEachAnnouncement).toEqual([true]);
    await showStatusAsTheBackendWould(await backend.getTatolabStatus());
    presentTheFirstContentfulPaint();

    expect(studioShownAtEachAnnouncement).toEqual([true]);
  });
});

describe("opening the window", () => {
  it("opens on the Projects window, with no setup screen, while the runtime runs, starts or is not running", async () => {
    for (const pageQuery of ["state=running&project=none", "state=starting&project=none", "state=not-running&project=none", "platform=linux&state=starting&project=none"]) {
      await mountedWindowOverTheMock(pageQuery);
      await waitFor(() => expect(document.querySelector("[data-projects]")).not.toBeNull());
      expect(document.body.textContent).not.toContain("Getting set up");
      expect(document.body.textContent).not.toContain("Install the Tatolab runtime");
      document.body.replaceChildren();
    }
  });
});

describe("the update dialog", () => {
  it("says a downloaded version is ready over the Projects window, holds focus on Cancel, and Install Update answers it and opens Settings › About", async () => {
    const answersGiven: string[] = [];
    const mockBackend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("state=running&project=none&update=ready")));
    await mountedWindowOverTheMock("state=running&project=none&update=ready", {
      answerTheAppUpdateAnnouncement: (kind, version, answer) => {
        answersGiven.push(`${kind} ${version} ${answer}`);
        return mockBackend.answerTheAppUpdateAnnouncement(kind, version, answer);
      },
    });

    const updateDialog = await screen.findByRole("dialog", { name: "Tato Studio 0.46.0 is ready to install" });
    expect(within(updateDialog).getByText("Installing it restarts Tato Studio, which stops every project it runs until you run it again.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Cancel"));
    fireEvent.click(within(updateDialog).getByRole("button", { name: "Install Update" }));

    expect(answersGiven).toEqual(["update_ready 0.46.0 take_its_action"]);
    await waitFor(() => expect(document.querySelector("[data-settings-about]")).not.toBeNull());
  });

  it("says which version the app is now after an update, and OK closes it at once, before the next status", async () => {
    const answersGiven: string[] = [];
    await mountedWindowOverTheMock("state=running&project=none&update=landed", {
      answerTheAppUpdateAnnouncement: async (kind, version, answer) => {
        answersGiven.push(`${kind} ${version} ${answer}`);
      },
    });

    const updateDialog = await screen.findByRole("dialog", { name: "Tato Studio is now version 0.45.0" });
    expect(within(updateDialog).getByText("Each project's dependencies are brought up to date automatically the next time it runs.")).toBeTruthy();
    expect(within(updateDialog).getByRole("button", { name: "Release Notes" })).toBeTruthy();
    fireEvent.click(within(updateDialog).getByRole("button", { name: "OK" }));

    expect(answersGiven).toEqual(["update_landed 0.45.0 dismiss"]);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tato Studio is now version 0.45.0" })).toBeNull());
  });

  it("shows the window's refusal of an answer in its own words", async () => {
    await mountedWindowOverTheMock("state=running&project=none&update=landed", {
      answerTheAppUpdateAnnouncement: () => Promise.reject("The release notes did not open: no browser"),
    });

    fireEvent.click(await screen.findByRole("button", { name: "Release Notes" }));

    await waitFor(() => expect(textOf("[data-app-update-choice-refusal]")).toContain("The release notes did not open: no browser"));
  });
});

describe("the status bar's Activity button", () => {
  it("stays in the status bar with nothing under way, and its panel says so", async () => {
    await mountedWindowOverTheMock("state=running");
    const activityButton = await waitFor(() => document.querySelector<HTMLElement>("[data-studio-status-bar] [data-studio-status-bar-activity]") ?? expect.unreachable("no Activity button"));
    expect(activityButton.textContent).toBe("Activity");

    fireEvent.click(activityButton);
    await waitFor(() => expect(textOf("[data-studio-activity-empty]")).toBe("Nothing is under way."));
  });

  it("follows the background work a node of a loaded comp reports, from under way to failed with the node's reason, without opening its panel", async () => {
    let backgroundWork: NonNullable<CompGraph["nodes"][number]["components"]["background_work"]> = [{ name: "Compiling the model", state: "under_way", share_done: 0.5 }];
    let tellTheWindow: (comp: string, inputValueChange: null) => void = () => expect.unreachable("the window did not listen for graph changes");
    const mockBackend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("state=running")));
    const reportingNodeName = (await mockBackend.describeCompGraph(PULSE_STAGE_MAIN_COMP)).nodes[0]?.name ?? expect.unreachable("no node");
    await mountedWindowOverTheMock("state=running", {
      describeCompGraph: async (comp) => {
        const graph = await mockBackend.describeCompGraph(comp);
        if (comp !== PULSE_STAGE_MAIN_COMP) return graph;
        return { ...graph, nodes: graph.nodes.map((node, index) => (index === 0 ? { ...node, components: { ...node.components, background_work: backgroundWork } } : node)) };
      },
      onCompGraphChanged: (listener) => {
        tellTheWindow = listener;
        return () => undefined;
      },
    });
    await waitFor(() => expect(textOf("[data-studio-status-bar-activity]")).toBe(`Compiling the model · ${reportingNodeName} · 50%`));
    expect(document.querySelector("[data-studio-activity-panel]")).toBeNull();

    backgroundWork = [{ name: "Compiling the model", state: "failed", failed_because: "the GPU has no memory left" }];
    act(() => tellTheWindow(PULSE_STAGE_MAIN_COMP, null));
    await waitFor(() => expect(textOf("[data-studio-status-bar-activity]")).toBe("Activity · 1 failed"));
    fireEvent.click(document.querySelector("[data-studio-status-bar-activity]") ?? expect.unreachable("no Activity button"));
    await waitFor(() => expect(textOf("[data-studio-activity-panel]")).toContain(`${reportingNodeName}: the GPU has no memory left`));
  });
});

describe("a project closing as its window closes", () => {
  it("shows nothing for a close that ends quickly, then an app-styled meter once it runs on, with no question asked", async () => {
    let tellTheWindow: (closing: ProjectClosing) => void = () => expect.unreachable("the window did not listen for its project closing");
    await mountedWindowOverTheMock("state=running", {
      onProjectClosing: (listener) => {
        tellTheWindow = listener;
        return () => undefined;
      },
    });
    await waitFor(() => expect(document.querySelector("[data-studio-window]")).not.toBeNull());

    act(() => tellTheWindow({ kind: "closing" }));
    expect(document.querySelector("[data-project-closing]")).toBeNull();
    const closingMeter = await waitFor(() => document.querySelector<HTMLElement>("[data-project-closing]") ?? expect.unreachable("no closing meter"), { timeout: PROJECT_CLOSING_SHOWN_AFTER_MS * 4 });
    expect(within(closingMeter).getByRole("progressbar", { name: "Closing Pulse Stage" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /close project|cancel/i })).toBeNull();
  });

  it("shows the runtime's refusal in its own words and keeps the window", async () => {
    let tellTheWindow: (closing: ProjectClosing) => void = () => expect.unreachable("the window did not listen for its project closing");
    await mountedWindowOverTheMock("state=running", {
      onProjectClosing: (listener) => {
        tellTheWindow = listener;
        return () => undefined;
      },
    });
    await waitFor(() => expect(document.querySelector("[data-studio-window]")).not.toBeNull());

    act(() => tellTheWindow({ kind: "closing" }));
    act(() => tellTheWindow({ kind: "refused", because: "Runtime error: the project's removal is queued ahead of this close." }));

    await waitFor(() => expect(textOf("[data-project-close-refusal]")).toContain("Pulse Stage didn't close"));
    expect(textOf("[data-project-close-refusal]")).toContain("the project's removal is queued ahead of this close");
    await new Promise((settled) => setTimeout(settled, PROJECT_CLOSING_SHOWN_AFTER_MS * 2));
    expect(document.querySelector("[data-project-closing]")).toBeNull();
  });
});
