// @vitest-environment happy-dom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS } from "../../mock/mock_open_project";
import type { RecentProject } from "../shared/tatolab_backend_contract";
import { chooseFromTheMenuBar, cleanUpTheWindowsOfEarlierTests, mountedWindowOverTheMock, PULSE_STAGE_FOLDER } from "./tatolab_window_view_test_support";

// Monaco left in the page listens on the document's body and rejects on events of every later test, so
// Code's editor here says Monaco didn't load; the code pane's text and saves are tested beside it.
vi.mock("@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_monaco", () => {
  throw new Error("Monaco is not loaded in the window's tests.");
});

afterEach(cleanUpTheWindowsOfEarlierTests);

const STREAMS_FOLDER = PULSE_STAGE_FOLDER.slice(0, PULSE_STAGE_FOLDER.lastIndexOf("/"));
const LOBBY_RECORDER_FOLDER = `${STREAMS_FOLDER}/lobby-recorder`;
const GALLERY_WALL_FOLDER = `${STREAMS_FOLDER}/${MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS}`;

/** The card of the recent project in `folder`, once the Projects window shows it. */
function projectCardOf(folder: string): Promise<HTMLElement> {
  return waitFor(() => document.querySelector<HTMLElement>(`[data-projects-project="${folder}"]`) ?? expect.unreachable(`no card for ${folder}`));
}

/** The Update and open question, once it shows. */
function theUpdateQuestion(): Promise<HTMLElement> {
  return waitFor(() => document.querySelector<HTMLElement>("[data-project-update-question]") ?? expect.unreachable("no Update and open question"));
}

/** Press the open button of `card`. */
function openTheProjectOf(card: HTMLElement): void {
  fireEvent.click(card.querySelector<HTMLElement>("[data-project-open]") ?? expect.unreachable("no open button"));
}

describe("a project made with an older version", () => {
  it("says so in a quiet line on its card, with no warning, and a current project says nothing", async () => {
    await mountedWindowOverTheMock("state=running&project=none");

    const lobbyRecorderCard = await projectCardOf(LOBBY_RECORDER_FOLDER);
    expect(lobbyRecorderCard.querySelector("[data-project-note]")?.textContent).toBe("Made with an older version. Updates when you open it.");
    expect(within(lobbyRecorderCard).queryByLabelText("Doesn't read now")).toBeNull();
    expect((await projectCardOf(PULSE_STAGE_FOLDER)).querySelector("[data-project-note]")).toBeNull();
  });

  it("asks before it opens, naming both versions and the folder it moves to the Trash, and Cancel opens nothing", async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&project=none");
    const updateAndOpenRecentProject = vi.spyOn(backend, "updateAndOpenRecentProject");
    const openRecentProject = vi.spyOn(backend, "openRecentProject");

    openTheProjectOf(await projectCardOf(LOBBY_RECORDER_FOLDER));

    const question = within(await theUpdateQuestion());
    expect(question.getByText("Update “lobby-recorder” and open it?")).toBeTruthy();
    expect(question.getByText(/^This project was last updated with version \S+\. This is version \S+\. Updating turns each Tatolab package it installs into a module, reinstalls its packages for this version, copies its imports again, and brings each module to its current release when the Marketplace can be reached, unless you edited its files\. Your streams and files stay as they are\. It also moves imports\/halftone-lens to the Trash/)).toBeTruthy();
    fireEvent.click(question.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(document.querySelector("[data-project-update-question]")).toBeNull());
    expect(updateAndOpenRecentProject).not.toHaveBeenCalled();
    expect(openRecentProject).not.toHaveBeenCalled();
    expect(document.querySelector("[data-projects]")).not.toBeNull();
  });

  it("updates then opens once confirmed, the dialog saying it is updating meanwhile, its leftover import folders moved to the Trash", async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&project=none");
    const updateAndOpenRecentProject = vi.spyOn(backend, "updateAndOpenRecentProject");

    openTheProjectOf(await projectCardOf(LOBBY_RECORDER_FOLDER));
    fireEvent.click(await screen.findByRole("button", { name: "Update and open" }));

    await waitFor(() => expect(within(document.querySelector<HTMLElement>("[data-project-update-question]") ?? expect.unreachable("no question")).getByText("Updating…")).toBeTruthy());
    expect(document.querySelector('[data-project-update-action="confirm"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel: Updating…" }).getAttribute("aria-disabled")).toBe("true");
    await waitFor(() => expect(document.querySelector("[data-projects]")).toBeNull());
    expect(updateAndOpenRecentProject).toHaveBeenCalledExactlyOnceWith(LOBBY_RECORDER_FOLDER, true);
  });

  it("stays on the question with one short reason when the update fails, and Open anyway opens the project as it is", async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&project=none");
    const updateAndOpenRecentProject = vi.spyOn(backend, "updateAndOpenRecentProject");
    const openRecentProject = vi.spyOn(backend, "openRecentProject");

    openTheProjectOf(await projectCardOf(GALLERY_WALL_FOLDER));
    expect(await screen.findByText(/^This project was made with an earlier version\./)).toBeTruthy();
    expect(document.querySelector('[data-project-update-action="open-anyway"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Update and open" }));

    const refusal = await waitFor(() => document.querySelector<HTMLElement>("[data-confirmation-dialog-refusal]") ?? expect.unreachable("no refusal"));
    expect(refusal.textContent).toBe("The project wasn't updated: No solution found when resolving dependencies");
    expect(updateAndOpenRecentProject).toHaveBeenCalledExactlyOnceWith(GALLERY_WALL_FOLDER, false);
    expect(document.querySelector("[data-projects]")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open anyway" }));

    await waitFor(() => expect(document.querySelector("[data-projects]")).toBeNull());
    expect(openRecentProject).toHaveBeenCalledExactlyOnceWith(GALLERY_WALL_FOLDER);
  });
});

describe("Tato Studio Camera's warning while a project updates", () => {
  it("shows above the Update and open question when it starts holding during the update, and acknowledging it leaves the update going", async () => {
    const updateAndOpenRecentProject = vi.fn<() => Promise<void>>(() => new Promise<void>(() => {}));
    const { backend, showStatusAsTheBackendWould } = await mountedWindowOverTheMock("state=running&project=none", { updateAndOpenRecentProject });
    openTheProjectOf(await projectCardOf(LOBBY_RECORDER_FOLDER));
    fireEvent.click(await screen.findByRole("button", { name: "Update and open" }));
    const question = await theUpdateQuestion();
    await waitFor(() => expect(within(question).getByText("Updating…")).toBeTruthy());

    await showStatusAsTheBackendWould({ ...(await backend.getTatolabStatus()), studio_warnings: [{ kind: "tato_studio_camera_waiting_for_approval", first_open_dialog_due: true, detail: null }] });

    const warning = await waitFor(() => document.querySelector<HTMLElement>('[data-studio-warning-dialog="tato_studio_camera_waiting_for_approval"]') ?? expect.unreachable("no camera warning"));
    expect(question.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(warning.closest("[inert], [aria-hidden='true']")).toBeNull();
    expect(question.closest("[inert], [aria-hidden='true']")).not.toBeNull();

    fireEvent.click(within(warning).getByRole("button", { name: "Not Now" }));

    await waitFor(() => expect(document.querySelector("[data-studio-warning-dialog]")).toBeNull());
    expect(within(await theUpdateQuestion()).getByText("Updating…")).toBeTruthy();
  });
});

describe("a project no runtime has answered about yet", () => {
  it("shows as being read, with no warning, and reads again once the runtime answers", async () => {
    const beingRead: RecentProject = { folder: PULSE_STAGE_FOLDER, is_not_read_yet: true, update_on_open: null, project_name: null, project_description: null, last_edited_at_wall_clock_ms: null, has_a_chosen_cover: false, last_opened_at_wall_clock_ms: Date.now() };
    const readRecentProjects = vi.fn<() => Promise<RecentProject[]>>(() => Promise.resolve([beingRead]));
    const { backend, showStatusAsTheBackendWould } = await mountedWindowOverTheMock("state=starting&project=none", { readRecentProjects });

    const card = await projectCardOf(PULSE_STAGE_FOLDER);
    expect(within(card).getByText("Reading the project…")).toBeTruthy();
    expect(within(card).queryByLabelText("Doesn't read now")).toBeNull();

    const timesReadBeforeTheRuntimeAnswered = readRecentProjects.mock.calls.length;
    readRecentProjects.mockResolvedValue([{ ...beingRead, is_not_read_yet: false, project_name: "Pulse Stage", project_description: "Lights for the main stage." }]);
    await showStatusAsTheBackendWould({ ...(await backend.getTatolabStatus()), runtime_state: "running" });

    await waitFor(async () => expect(within(await projectCardOf(PULSE_STAGE_FOLDER)).getByText("Lights for the main stage.")).toBeTruthy());
    expect(readRecentProjects.mock.calls.length).toBeGreaterThan(timesReadBeforeTheRuntimeAnswered);
    expect(within(await projectCardOf(PULSE_STAGE_FOLDER)).queryByText("Reading the project…")).toBeNull();
  });
});

describe("File › Reload project", () => {
  it("has the runtime reload the open project from scratch, and says why in a notice when it is refused", async () => {
    const reloadProject = vi.fn<(projectDirectory: string, howMuch?: string) => Promise<{ action: string; project_directory: string }>>(() => Promise.resolve({ action: "a-1", project_directory: PULSE_STAGE_FOLDER }));
    await mountedWindowOverTheMock("state=running&platform=linux", { reloadProject });
    await waitFor(() => expect(document.querySelector("[data-studio-title-row]")).not.toBeNull());

    await chooseFromTheMenuBar("File", /^Reload project/);

    expect(reloadProject).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/streams\/pulse-stage$/), "from_scratch");
    expect(document.querySelector("[data-project-reload-refusal]")).toBeNull();

    reloadProject.mockRejectedValueOnce("the runtime unit carries no uv");
    await chooseFromTheMenuBar("File", /^Reload project/);

    const notice = await waitFor(() => document.querySelector<HTMLElement>("[data-project-reload-refusal]") ?? expect.unreachable("no notice"));
    expect(notice.textContent).toContain("the runtime unit carries no uv");
  });
});
