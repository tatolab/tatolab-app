// @vitest-environment happy-dom
import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTatolabBackend } from "../../mock/mock_tatolab_backend";
import { readMockTatolabOptions } from "../../mock/mock_tatolab_options";
import type { ModuleManagerSectionAsked } from "../shared/tatolab_electron_bridge_contract";
import { cleanUpTheWindowsOfEarlierTests, mountedWindowOverTheMock, PULSE_STAGE_MAIN_STREAM, textOf } from "./tatolab_window_view_test_support";

vi.mock("@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_monaco", () => {
  throw new Error("Monaco is not loaded in the window's tests.");
});

afterEach(cleanUpTheWindowsOfEarlierTests);

/** The Activity phrase in the status bar, once it shows. */
async function theActivityPhrase(): Promise<HTMLElement> {
  return waitFor(() => document.querySelector<HTMLElement>("[data-studio-status-bar-activity]") ?? expect.unreachable("no Activity in the status bar"));
}

describe("the studio's Activity", () => {
  it("says the open project imports a Marketplace module with a newer release, opens its Marketplace page from What's new, and updates it in place", async () => {
    const pageQuery = "state=running&imports=marketplace_newer";
    const backendOverTheMock = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams(pageQuery)));
    const moduleManagerOpened: ModuleManagerSectionAsked[] = [];
    await mountedWindowOverTheMock(pageQuery, {
      listWorkspaceDependencies: (checkForNewer) => backendOverTheMock.listWorkspaceDependencies(checkForNewer),
      updateWorkspaceDependency: (project, overwriteEditedFiles) => backendOverTheMock.updateWorkspaceDependency(project, overwriteEditedFiles),
      openModuleManagerWindow: async (asked) => {
        moduleManagerOpened.push(asked);
      },
    });

    const activityPhrase = await theActivityPhrase();
    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
    fireEvent.click(activityPhrase);
    await waitFor(() => expect(document.querySelector('[data-module-update-notice="tatolab-camera"]')).not.toBeNull());
    expect(document.querySelector("[data-studio-activity-empty]")).toBeNull();
    expect(textOf('[data-module-update-notice="tatolab-camera"]')).toContain("Camera 0.68.29 is out");
    expect(textOf('[data-module-update-notice="tatolab-camera"]')).toContain("This project imports 0.68.12.");

    fireEvent.click(document.querySelector<HTMLElement>("[data-module-update-notice-whats-new]") ?? expect.unreachable("no What's new"));
    await waitFor(() => expect(moduleManagerOpened).toEqual([{ shows: "marketplace", page: "tatolab-camera" }]));

    fireEvent.click(document.querySelector<HTMLElement>("[data-module-update-notice-update]") ?? expect.unreachable("no Update"));
    await waitFor(() => expect(document.querySelector('[data-module-update-notice="tatolab-camera"]')).toBeNull());
    expect((await backendOverTheMock.listWorkspaceDependencies(true)).find((dependency) => dependency.folder === "camera")?.source).toMatch(/tatolab-camera-0\.68\.29\.zip$/);
  });

  it("says What's new was refused in a line of its own, not as a refused Update", async () => {
    const pageQuery = "state=running&imports=marketplace_newer";
    const backendOverTheMock = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams(pageQuery)));
    await mountedWindowOverTheMock(pageQuery, {
      listWorkspaceDependencies: (checkForNewer) => backendOverTheMock.listWorkspaceDependencies(checkForNewer),
      openModuleManagerWindow: async () => {
        throw "the Marketplace window could not be made";
      },
    });

    fireEvent.click(await theActivityPhrase());
    fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>("[data-module-update-notice-whats-new]") ?? expect.unreachable("no What's new")));

    await waitFor(() => expect(textOf('[data-module-update-notice-refusal="whats_new"]')).toContain("The Marketplace page did not open:"));
    expect(textOf('[data-module-update-notice-refusal="whats_new"]')).toContain("the Marketplace window could not be made");
    expect(document.querySelector('[data-module-update-notice-refusal="update"]')).toBeNull();
  });

  it("says a refused listing in the panel, and reads the notices again once the runtime is running again", async () => {
    const pageQuery = "state=running&imports=marketplace_newer";
    const backendOverTheMock = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams(pageQuery)));
    let isTheListingRefused = true;
    let listingsRefused = 0;
    const { backend, showStatusAsTheBackendWould } = await mountedWindowOverTheMock(pageQuery, {
      listWorkspaceDependencies: async (checkForNewer) => {
        if (isTheListingRefused) {
          listingsRefused += 1;
          throw "list_dependencies failed: no runtime answers";
        }
        return backendOverTheMock.listWorkspaceDependencies(checkForNewer);
      },
    });
    const activityPhrase = await theActivityPhrase();
    await waitFor(() => expect(listingsRefused).toBeGreaterThan(0));
    await new Promise((settled) => setTimeout(settled, 300));
    expect(activityPhrase.textContent).toBe("Activity");
    fireEvent.click(activityPhrase);
    await waitFor(() => expect(textOf("[data-module-update-check-refusal]")).toContain("Module updates were not checked:"));
    expect(textOf("[data-module-update-check-refusal]")).toContain("list_dependencies failed: no runtime answers");
    expect(document.querySelector("[data-studio-activity-empty]")).toBeNull();

    isTheListingRefused = false;
    const runningStatus = await backend.getTatolabStatus();
    await showStatusAsTheBackendWould({ ...runningStatus, runtime_state: "not_running" });
    await showStatusAsTheBackendWould(runningStatus);

    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
    expect(document.querySelector("[data-module-update-check-refusal]")).toBeNull();
  });

  it("clears a notice once the import is updated outside the panel, as the project's history moves on", async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&imports=marketplace_newer");
    const activityPhrase = await theActivityPhrase();
    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
    const camera = (await backend.listWorkspaceDependencies(false)).find((dependency) => dependency.folder === "camera") ?? expect.unreachable("no Camera import");

    await act(async () => {
      await backend.updateWorkspaceDependency(camera.project, false);
    });

    await waitFor(() => expect(activityPhrase.textContent).toBe("Activity"));
    fireEvent.click(activityPhrase);
    await waitFor(() => expect(textOf("[data-studio-activity-empty]")).toBe("Nothing is under way."));
    expect(document.querySelector("[data-module-update-notice]")).toBeNull();
  });

  it("reads the imports no second time for a graph edit, which changes none of them", async () => {
    const pageQuery = "state=running&imports=marketplace_newer";
    const backendOverTheMock = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams(pageQuery)));
    let listingsAsked = 0;
    const { backend } = await mountedWindowOverTheMock(pageQuery, {
      ...backendOverTheMock,
      listWorkspaceDependencies: (checkForNewer) => {
        if (checkForNewer) listingsAsked += 1;
        return backendOverTheMock.listWorkspaceDependencies(checkForNewer);
      },
    });
    const activityPhrase = await theActivityPhrase();
    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
    await new Promise((settled) => setTimeout(settled, 300));
    const listingsAskedBeforeTheEdit = listingsAsked;
    const transactionsBefore = await backend.readOpenProjectTransactions();

    const graph = await backend.describeStreamGraph(PULSE_STAGE_MAIN_STREAM);
    const kaleidoscope = graph.nodes.find((node) => node.name === "kaleidoscope") ?? expect.unreachable("no Kaleidoscope");
    await act(async () => {
      await backend.transactInTheOpenProject([{ operation: "set_node_input_value", stream: graph.asset ?? expect.unreachable("the main stream has no asset"), node: kaleidoscope.id, input: "spin", value: 1.5 }], "commit", null);
    });
    const transactionsAfter = await backend.readOpenProjectTransactions();
    expect(transactionsAfter.kind === "read" && transactionsBefore.kind === "read" && transactionsAfter.project_transactions.transactions.length).toBe(transactionsBefore.kind === "read" ? transactionsBefore.project_transactions.transactions.length + 1 : -1);
    await new Promise((settled) => setTimeout(settled, 300));

    expect(listingsAsked).toBe(listingsAskedBeforeTheEdit);
    expect(activityPhrase.textContent).toBe("Module update available");
  });

  it("asks before an Update overwrites an import edited since its copy: Keep my edits leaves it as it was, and Overwrite brings it to the catalog's release", async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&imports=marketplace_newer_edited");
    const cameraImport = async () => (await backend.listWorkspaceDependencies(false)).find((dependency) => dependency.folder === "camera") ?? expect.unreachable("no Camera import");
    const activityPhrase = await theActivityPhrase();
    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
    fireEvent.click(activityPhrase);
    const updateButton = () => document.querySelector<HTMLElement>("[data-module-update-notice-update]") ?? expect.unreachable("no Update");
    const overwriteDialog = '[data-module-overwrite-dialog="module_update_notice"]';

    fireEvent.click(await waitFor(updateButton));
    await waitFor(() => expect(textOf(overwriteDialog)).toContain("nodes/camera_source.py"));
    fireEvent.click(document.querySelector<HTMLElement>("[data-module-overwrite-keep-my-edits]") ?? expect.unreachable("no Keep my edits"));
    await waitFor(() => expect(document.querySelector(overwriteDialog)).toBeNull());
    expect(await cameraImport()).toMatchObject({ source: expect.stringMatching(/tatolab-camera-0\.68\.12\.zip$/), edited_files: ["nodes/camera_source.py"] });
    expect(activityPhrase.textContent).toBe("Module update available");

    // The dialog takes the focus, which closes the panel behind it.
    if (document.querySelector("[data-module-update-notice-update]") === null) fireEvent.click(activityPhrase);
    await waitFor(() => expect(document.querySelector('[data-module-update-notice="tatolab-camera"]')).not.toBeNull());
    fireEvent.click(await waitFor(updateButton));
    fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>("[data-module-overwrite-confirm]") ?? expect.unreachable("no Overwrite")));

    await waitFor(() => expect(activityPhrase.textContent).toBe("Activity"));
    expect(await cameraImport()).toMatchObject({ source: expect.stringMatching(/tatolab-camera-0\.68\.29\.zip$/), edited_files: [] });
    if (document.querySelector("[data-studio-activity-panel]") === null) fireEvent.click(activityPhrase);
    await waitFor(() => expect(textOf("[data-studio-activity-empty]")).toBe("Nothing is under way."));
    expect(document.querySelector('[data-module-update-notice="tatolab-camera"]')).toBeNull();
  });

  it("says nothing of a project whose imports are all current, its Activity saying only that nothing is under way", async () => {
    await mountedWindowOverTheMock("state=running");
    const activityPhrase = await theActivityPhrase();
    await new Promise((settled) => setTimeout(settled, 300));
    expect(activityPhrase.textContent).toBe("Activity");
    fireEvent.click(activityPhrase);
    await waitFor(() => expect(textOf("[data-studio-activity-empty]")).toBe("Nothing is under way."));
    expect(document.querySelector("[data-module-update-notice]")).toBeNull();
  });
});
