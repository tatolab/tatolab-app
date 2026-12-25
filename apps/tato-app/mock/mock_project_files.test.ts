import { pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { describe, expect, it } from "vitest";
import { MOCK_MACHINES } from "./mock_machines";
import { MockProjectFiles } from "./mock_project_files";

describe("the mock's project files", () => {
  it.each(["macos", "linux", "windows"] as const)("on %s, opens each file it lists by the path a view joins", (platform) => {
    const files = new MockProjectFiles(pathInsideTheFolder(MOCK_MACHINES[platform].homeDirectory, "projects"));
    const listed = files.list(files.openProjectFolder).files;
    expect(listed).toContain("nodes/looks.py");
    for (const file of listed) expect(files.read(pathInsideTheFolder(files.openProjectFolder, file)).project_folder).toBe(files.openProjectFolder);
    expect(files.createNodeFile(pathInsideTheFolder(files.openProjectFolder, "nodes/invert.py"), "python_node").node_type).toBe("nodes.invert:Invert");
  });
});
