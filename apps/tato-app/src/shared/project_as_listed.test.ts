import { describe, expect, it } from "vitest";
import type { ListedStream } from "./tatolab_backend_contract.js";
import { projectAsListed, streamsOfTheProjectIn, theStreamsListTheProjectOpen } from "./project_as_listed.js";

const PROJECT_FOLDER = "/Users/someone/Tato Studio/camera_to_screen";

function listedStreamOf(projectDirectory: string, state: string, streamName = "main"): ListedStream {
  return {
    stream: `camera_to_screen-${streamName}-${state}`,
    display_name: streamName,
    location: { project_directory: projectDirectory, project: "4be1ae19-0c7f-4cff-a959-d596c611e05b", stream_asset: `asset-${streamName}` },
    state,
    node_count: null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], condition: null,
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
    expect(runningOf("running", "stopping")).toBe("running");
  });

  it("reads a project open by how the runtime holds its streams: loading under an open while they still list closed, and closed as they unload", () => {
    const withLoad = (state: string, load: "loading" | "loaded" | "unloading" | "not_loaded"): ListedStream => ({
      ...listedStreamOf(PROJECT_FOLDER, state),
      condition: { load, playback: "stopped", health: "healthy", diagnostics: [] },
    });
    expect(projectAsListed([withLoad("closed", "loading")], PROJECT_FOLDER).running).toBe("loading");
    expect(projectAsListed([withLoad("stopping", "unloading")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("closed", "not_loaded")], PROJECT_FOLDER).running).toBe("closed");
    expect(projectAsListed([withLoad("stopped", "loaded")], PROJECT_FOLDER)).toEqual({ running: "running", a_stream_has_failed: false, a_stream_is_held_by_another_client: true });
  });

  it("reads only the streams of the project in the folder, and says when one of them failed", () => {
    const listedStreams = [listedStreamOf("/elsewhere", "stopped"), listedStreamOf(PROJECT_FOLDER, "running"), listedStreamOf(PROJECT_FOLDER, "failed", "broken")];
    expect(projectAsListed(listedStreams, PROJECT_FOLDER)).toEqual({ running: "running", a_stream_has_failed: true, a_stream_is_held_by_another_client: false });
  });

  it("says when a stream of it is held stopped or paused, as another client's stop or pause of contract 5 leaves it", () => {
    const heldOf = (...states: string[]) => projectAsListed(states.map((state, streamIndex) => listedStreamOf(PROJECT_FOLDER, state, `stream_${streamIndex}`)), PROJECT_FOLDER).a_stream_is_held_by_another_client;
    expect(heldOf("stopped")).toBe(true);
    expect(heldOf("running", "paused")).toBe(true);
    expect(heldOf("running", "preparing", "failed", "stopping")).toBe(false);
  });

  it("lists a project open while any stream of it is listed playing, stopped or failed, and closed while each is closed or none is listed", () => {
    const openAsListed = (...listedStreams: ListedStream[]) => theStreamsListTheProjectOpen(streamsOfTheProjectIn(listedStreams, PROJECT_FOLDER));
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "running"), listedStreamOf(PROJECT_FOLDER, "failed", "lobby"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "stopped"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "failed"))).toBe(true);
    expect(openAsListed(listedStreamOf(PROJECT_FOLDER, "closed"))).toBe(false);
    expect(openAsListed(listedStreamOf("/elsewhere", "failed"))).toBe(false);
  });
});
