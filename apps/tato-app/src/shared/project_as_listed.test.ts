import { describe, expect, it } from "vitest";
import type { ListedStream } from "./tatolab_backend_contract.js";
import { loadedStreamsWhoseTimeIsNot, projectAsListed, streamsOfTheProjectIn, theStreamsListTheProjectOpen } from "./project_as_listed.js";

const PROJECT_FOLDER = "/Users/someone/Tato Studio/camera_to_screen";

function listedStreamOf(projectDirectory: string, state: string, streamName = "main"): ListedStream {
  return {
    stream: `camera_to_screen-${streamName}-${state}`,
    project_id: `camera_to_screen-project-${state}`,
    display_name: streamName,
    location: { project_directory: projectDirectory, project: "4be1ae19-0c7f-4cff-a959-d596c611e05b", stream_asset: `asset-${streamName}` },
    state,
    node_count: null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action: null,
    step: null,
  };
}

describe("a project as the runtime lists its streams", () => {
  it("reads a project loading while a stream of it prepares and none runs yet, and running once it is open otherwise", () => {
    const runningOf = (...states: string[]) => projectAsListed(states.map((state, streamIndex) => listedStreamOf(PROJECT_FOLDER, state, `stream_${streamIndex}`)), PROJECT_FOLDER).running;
    expect(runningOf()).toBe("closed");
    expect(runningOf("closed", "closed")).toBe("closed");
    expect(runningOf("preparing", "preparing")).toBe("loading");
    expect(runningOf("preparing", "failed")).toBe("loading");
    expect(runningOf("running", "preparing")).toBe("running");
    expect(runningOf("running", "failed")).toBe("running");
    expect(runningOf("running", "closing")).toBe("running");
  });

  it("reads a project open by how the runtime holds its streams: loading under an open while they still list closed, and closed as they unload", () => {
    const withLoad = (state: string, load: "loading" | "loaded" | "unloading" | "not_loaded"): ListedStream => ({
      ...listedStreamOf(PROJECT_FOLDER, state),
      condition: { load, health: "healthy", diagnostics: [] },
    });
    expect(projectAsListed([withLoad("closed", "loading")], PROJECT_FOLDER).running).toBe("loading");
    expect(projectAsListed([withLoad("closing", "unloading")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("closed", "not_loaded")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("running", "loaded")], PROJECT_FOLDER)).toEqual({ running: "running", a_stream_has_failed: false, time_held: "not_held" });
  });

  it("reads only the streams of the project in the folder, and says when one of them failed", () => {
    const listedStreams = [listedStreamOf("/elsewhere", "running"), listedStreamOf(PROJECT_FOLDER, "running"), listedStreamOf(PROJECT_FOLDER, "failed", "broken")];
    expect(projectAsListed(listedStreams, PROJECT_FOLDER)).toEqual({ running: "running", a_stream_has_failed: true, time_held: "not_held" });
  });

  it("lists a project open while any stream of it is listed running, preparing or failed, and closed while each is closed or none is listed", () => {
    const openAsListed = (...listedStreams: ListedStream[]) => theStreamsListTheProjectOpen(streamsOfTheProjectIn(listedStreams, PROJECT_FOLDER));
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "running"), listedStreamOf(PROJECT_FOLDER, "failed", "lobby"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "preparing"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "failed"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "closed"))).toBe(false);
    expect(openAsListed(listedStreamOf("/elsewhere", "failed"))).toBe(false);
  });

  it("reads a project's time held while the runtime holds the time of every stream of it it holds loaded, partly held while it holds only some, and as neither while it holds none loaded, its running unchanged", () => {
    const withTime = (streamName: string, load: "loading" | "loaded", timeHeld: boolean): ListedStream => ({
      ...listedStreamOf(PROJECT_FOLDER, load === "loaded" ? "running" : "preparing", streamName),
      condition: { load, health: "healthy", diagnostics: [] },
      time_held: timeHeld,
    });
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loaded", true)], PROJECT_FOLDER)).toEqual({ running: "running", a_stream_has_failed: false, time_held: "held" });
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loaded", false)], PROJECT_FOLDER).time_held).toBe("partly_held");
    expect(projectAsListed([withTime("main", "loaded", true), withTime("lobby", "loading", false)], PROJECT_FOLDER).time_held).toBe("held");
    expect(projectAsListed([withTime("main", "loaded", false), withTime("lobby", "loaded", false)], PROJECT_FOLDER).time_held).toBe("not_held");
    expect(projectAsListed([withTime("main", "loading", true)], PROJECT_FOLDER).time_held).toBeNull();
    expect(projectAsListed([], PROJECT_FOLDER).time_held).toBeNull();
    expect(projectAsListed([{ ...listedStreamOf(PROJECT_FOLDER, "running"), time_held: true }], PROJECT_FOLDER).time_held).toBe("held");
  });

  it("names the loaded streams whose time holding or releasing their project's time changes, never one that is not loaded", () => {
    const loaded = (streamName: string, timeHeld: boolean): ListedStream => ({ ...listedStreamOf(PROJECT_FOLDER, "running", streamName), condition: { load: "loaded", health: "healthy", diagnostics: [] }, time_held: timeHeld });
    const loading: ListedStream = { ...listedStreamOf(PROJECT_FOLDER, "preparing", "camera"), condition: { load: "loading", health: "healthy", diagnostics: [] } };
    const streams = [loaded("main", false), loaded("lobby", true), loading];
    expect(loadedStreamsWhoseTimeIsNot(streams, true).map((listedStream) => listedStream.display_name)).toEqual(["main"]);
    expect(loadedStreamsWhoseTimeIsNot(streams, false).map((listedStream) => listedStream.display_name)).toEqual(["lobby"]);
  });
});
