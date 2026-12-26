import { describe, expect, it } from "vitest";
import type { ListedComp, TatolabStatus } from "./tatolab_backend_contract.js";
import { loadedProjectsWhoseTimeIsNot, projectAsListed, compsOfTheProjectIn, statusListingTheProjectFirst, theCompsListTheProjectOpen } from "./project_as_listed.js";

const PROJECT_FOLDER = "/Users/someone/Tato Studio/camera_to_screen";

function listedCompOf(projectDirectory: string, state: string, compName = "main"): ListedComp {
  return {
    comp: `camera_to_screen-${compName}-${state}`,
    project_id: `camera_to_screen-project-${state}`,
    display_name: compName,
    location: { project_directory: projectDirectory, project: "4be1ae19-0c7f-4cff-a959-d596c611e05b", comp_asset: `asset-${compName}` },
    state,
    node_count: null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action: null,
    step: null,
  };
}

describe("a project as the runtime lists its comps", () => {
  it("reads a project loading while a comp of it prepares and none runs yet, and running once it is open otherwise", () => {
    const runningOf = (...states: string[]) => projectAsListed(states.map((state, compIndex) => listedCompOf(PROJECT_FOLDER, state, `comp_${compIndex}`)), PROJECT_FOLDER).running;
    expect(runningOf()).toBe("closed");
    expect(runningOf("closed", "closed")).toBe("closed");
    expect(runningOf("preparing", "preparing")).toBe("loading");
    expect(runningOf("preparing", "failed")).toBe("loading");
    expect(runningOf("running", "preparing")).toBe("running");
    expect(runningOf("running", "failed")).toBe("running");
    expect(runningOf("running", "closing")).toBe("running");
  });

  it("reads a project open by how the runtime holds its streams: loading under an open while they still list closed, and closed as they unload", () => {
    const withLoad = (state: string, load: "loading" | "loaded" | "unloading" | "not_loaded"): ListedComp => ({
      ...listedCompOf(PROJECT_FOLDER, state),
      condition: { load, health: "healthy", diagnostics: [] },
    });
    expect(projectAsListed([withLoad("closed", "loading")], PROJECT_FOLDER).running).toBe("loading");
    expect(projectAsListed([withLoad("closing", "unloading")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("closed", "not_loaded")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("running", "loaded")], PROJECT_FOLDER)).toEqual({ running: "running", a_project_has_failed: false, time_held: "not_held" });
  });

  it("reads only the comps of the project in the folder, and says when one of them failed", () => {
    const listedComps = [listedCompOf("/elsewhere", "running"), listedCompOf(PROJECT_FOLDER, "running"), listedCompOf(PROJECT_FOLDER, "failed", "broken")];
    expect(projectAsListed(listedComps, PROJECT_FOLDER)).toEqual({ running: "running", a_project_has_failed: true, time_held: "not_held" });
  });

  it("lists a project open while any comp of it is listed running, preparing or failed, and closed while each is closed or none is listed", () => {
    const openAsListed = (...listedComps: ListedComp[]) => theCompsListTheProjectOpen(compsOfTheProjectIn(listedComps, PROJECT_FOLDER));
    expect(openAsListed(listedCompOf(PROJECT_FOLDER, "running"), listedCompOf(PROJECT_FOLDER, "failed", "lobby"))).toBe(true);
    expect(openAsListed(listedCompOf(PROJECT_FOLDER, "preparing"))).toBe(true);
    expect(openAsListed(listedCompOf(PROJECT_FOLDER, "failed"))).toBe(true);
    expect(openAsListed(listedCompOf(PROJECT_FOLDER, "closed"))).toBe(false);
    expect(openAsListed(listedCompOf("/elsewhere", "failed"))).toBe(false);
  });

  it("reads a project's time held while the runtime holds the time of every comp of it it holds loaded, partly held while it holds only some, and as neither while it holds none loaded, its running unchanged", () => {
    const withTime = (compName: string, load: "loading" | "loaded", timeHeld: boolean): ListedComp => ({
      ...listedCompOf(PROJECT_FOLDER, load === "loaded" ? "running" : "preparing", compName),
      condition: { load, health: "healthy", diagnostics: [] },
      time_held: timeHeld,
    });
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loaded", true)], PROJECT_FOLDER)).toEqual({ running: "running", a_project_has_failed: false, time_held: "held" });
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loaded", false)], PROJECT_FOLDER).time_held).toBe("partly_held");
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loading", false)], PROJECT_FOLDER).time_held).toBe("held");
    expect(projectAsListed([withTime("main", "loaded", false), withTime("lobby", "loaded", false)], PROJECT_FOLDER).time_held).toBe("not_held");
    expect(projectAsListed([withTime("main", "loading", true)], PROJECT_FOLDER).time_held).toBeNull();
    expect(projectAsListed([], PROJECT_FOLDER).time_held).toBeNull();
    expect(projectAsListed([{ ...listedCompOf(PROJECT_FOLDER, "running"), time_held: true }], PROJECT_FOLDER).time_held).toBe("held");
  });

  it("names the loaded comps whose time holding or releasing their project's time changes, never one that is not loaded", () => {
    const loaded = (compName: string, timeHeld: boolean): ListedComp => ({ ...listedCompOf(PROJECT_FOLDER, "running", compName), condition: { load: "loaded", health: "healthy", diagnostics: [] }, time_held: timeHeld });
    const loading: ListedComp = { ...listedCompOf(PROJECT_FOLDER, "preparing", "camera"), condition: { load: "loading", health: "healthy", diagnostics: [] } };
    const comps = [loaded("main", false), loaded("lobby", true), loading];
    expect(loadedProjectsWhoseTimeIsNot(comps, true).map((listedComp) => listedComp.display_name)).toEqual(["main"]);
    expect(loadedProjectsWhoseTimeIsNot(comps, false).map((listedComp) => listedComp.display_name)).toEqual(["lobby"]);
  });
});

describe("the status a window of one project is sent", () => {
  it("lists that project's comps first and every other after them in the runtime's order, and changes nothing for a window of no project", () => {
    const [aCopy, own, another, ownToo] = [listedCompOf("/copy", "running"), listedCompOf(PROJECT_FOLDER, "closed"), listedCompOf("/another", "running"), listedCompOf(PROJECT_FOLDER, "closed", "lobby")];
    const statusListing = (projects: ListedComp[] | null) => ({ projects }) as TatolabStatus;
    expect(statusListingTheProjectFirst(statusListing([aCopy, own, another, ownToo]), PROJECT_FOLDER).projects).toEqual([own, ownToo, aCopy, another]);
    expect(statusListingTheProjectFirst(statusListing([aCopy, own]), null).projects).toEqual([aCopy, own]);
    expect(statusListingTheProjectFirst(statusListing(null), PROJECT_FOLDER).projects).toBeNull();
  });
});
