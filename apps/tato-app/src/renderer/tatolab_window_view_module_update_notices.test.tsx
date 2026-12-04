// @vitest-environment happy-dom
import { fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTatolabBackend } from "../../mock/mock_tatolab_backend";
import { readMockTatolabOptions } from "../../mock/mock_tatolab_options";
import type { ModuleManagerSectionAsked } from "../shared/tatolab_electron_bridge_contract";
import { cleanUpTheWindowsOfEarlierTests, mountedWindowOverTheMock, textOf } from "./tatolab_window_view_test_support";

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

  it("reads the notices again once the runtime is running again, after a listing that was refused", async () => {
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

    isTheListingRefused = false;
    const runningStatus = await backend.getTatolabStatus();
    await showStatusAsTheBackendWould({ ...runningStatus, runtime_state: "not_running" });
    await showStatusAsTheBackendWould(runningStatus);

    await waitFor(() => expect(activityPhrase.textContent).toBe("Module update available"));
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
