// The mock's files of the open project as the runtime lists them: streamlib's sample project Pulse Stage, mirrored under
// `mock_pulse_stage_project/` from `examples/pulse-stage` as its files are written there, with a second project's graph
// document and a view's files beside them, which the code pane reads and saves as it would on disk. A save at a version the
// mock no longer holds is refused as a change on disk.

import { lastNameOfThePath, namesInThePath, pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import type { NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { NodeFileCreated, ProjectFileRead, ProjectFileSaved, ProjectFiles } from "../src/shared/tatolab_backend_contract";
import pulseStageGitignore from "./mock_pulse_stage_project/.gitignore?raw";
import pulseStagePythonVersion from "./mock_pulse_stage_project/.python-version?raw";
import pulseStageBeatPy from "./mock_pulse_stage_project/nodes/beat.py?raw";
import pulseStageClickTrackPy from "./mock_pulse_stage_project/nodes/click_track.py?raw";
import pulseStageNodesInitPy from "./mock_pulse_stage_project/nodes/__init__.py?raw";
import pulseStageLooksPy from "./mock_pulse_stage_project/nodes/looks.py?raw";
import pulseStageStageShadersPy from "./mock_pulse_stage_project/nodes/stage_shaders.py?raw";
import pulseStagePyprojectToml from "./mock_pulse_stage_project/pyproject.toml?raw";
import pulseStageMainGraph from "./mock_pulse_stage_project/comps/main.comp.json?raw";
import pulseStageTitleCardGraph from "./mock_pulse_stage_project/comps/title_card.comp.json?raw";
import pulseStageTatolabProjectJson from "./mock_pulse_stage_project/tatolab-project.json?raw";
import { mockCompLocationOf } from "./mock_comp_fixtures";

/** Pulse Stage's files, by their `/`-separated path in the project, as `examples/pulse-stage` holds them. */
const PULSE_STAGE_FILES: readonly (readonly [string, string])[] = [
  [".gitignore", pulseStageGitignore],
  [".python-version", pulseStagePythonVersion],
  ["nodes/__init__.py", pulseStageNodesInitPy],
  ["nodes/beat.py", pulseStageBeatPy],
  ["nodes/click_track.py", pulseStageClickTrackPy],
  ["nodes/looks.py", pulseStageLooksPy],
  ["nodes/stage_shaders.py", pulseStageStageShadersPy],
  ["pyproject.toml", pulseStagePyprojectToml],
  ["comps/main.comp.json", pulseStageMainGraph],
  ["comps/title_card.comp.json", pulseStageTitleCardGraph],
  ["tatolab-project.json", pulseStageTatolabProjectJson],
];

/** The graph document of the mock's second project `rehearsal` in the project at `projectFolder`: the lights alone, in the Program view. */
function rehearsalGraphDocument(projectFolder: string): string {
  const asset = mockCompLocationOf({ project_directory: projectFolder, comp_name: "rehearsal" }).comp_asset;
  const nodes = [
    { name: "canvas", type: "imports/core-nodes/core_nodes.solid_color:SolidColor", input_values: { width: 1280, height: 720 } },
    { name: "orbits", type: "nodes.stage_shaders:OrbitLights" },
    { name: "program", type: "Core Nodes:program" },
  ];
  const links = [
    { source: { node: "canvas", port: "image" }, target: { node: "orbits", port: "size_from" } },
    { source: { node: "orbits", port: "result" }, target: { node: "program", port: "video" } },
  ];
  return `${JSON.stringify({ asset, links, nodes }, null, 2)}\n`;
}

const DECK_VIEW_JSON = `{
  "contract": "1.0",
  "title": "Deck",
  "entry": "index.html",
  "placement": "area"
}
`;

const DECK_VIEW_INDEX_HTML = `<!doctype html>
<html lang="en">
  <body>
    <div id="deck"></div>
  </body>
</html>
`;

const PYTHON_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The runtime's node template as `create_node_file` writes it, for a class named `className`. */
function nodeFileFromTheTemplate(className: string): string {
  return `from tatolab.sdk import Image, Input, Output, RuntimeContextLimitedAccess, node


@node.process(description="Hands on each frame it reads, unchanged.")
class ${className}:
    video_in = Input(Image, delivery="newest", description="The frames this node reads.")
    video_out = Output(Image, description="Each frame read from \`video_in\`, unchanged.")

    def process(self, ctx: RuntimeContextLimitedAccess) -> None:
        frame = ctx.inputs.read(self.video_in)
        if frame is None:
            return
        ctx.outputs.write(self.video_out, frame)
`;
}

/** `file`'s path inside `projectFolder`, separated by `/` as the runtime lists it. */
function mockPathInTheProject(projectFolder: string, file: string): string {
  return namesInThePath(file).slice(namesInThePath(projectFolder).length).join("/");
}

/** The runtime's picture effect template as `create_node_file` writes it, for a node function named `functionName`. */
function pictureEffectFileFromTheTemplate(functionName: string): string {
  return `from typing import Annotated

from tatolab.sdk import Description, NumberRange, Texture, node


@node.meta(category="Filters", description="Fade a picture toward black and white by \`amount\`.")
@node.shader(
    """
// Runs on the GPU for every pixel. \`image.pixel\` is the pixel at this place, and
// \`image.sample(image.uv + offset)\` reads another, with \`uv\` going from 0 to 1 across the picture.
float4 ${functionName}(ImageInput image, float amount)
{
    float brightness = dot(image.pixel.rgb, float3(0.2126, 0.7152, 0.0722));
    return float4(lerp(image.pixel.rgb, brightness.xxx, amount), image.pixel.a);
}
""",
)
def ${functionName}(
    image: Annotated[Texture, Description("The picture the effect is drawn on.")],
    amount: Annotated[
        float,
        NumberRange(minimum=0.0, maximum=1.0),
        Description("0 leaves the picture as it is, 1 takes all its color."),
    ] = 0.5,
) -> Annotated[Texture, Description("The picture with the effect.")]: ...
`;
}

interface MockProjectFile {
  text: string;
  version: number;
}

/** The mock open project's files in `compsFolder`, read and saved as the app does on disk. */
export class MockProjectFiles {
  private readonly filesByPath = new Map<string, MockProjectFile>();
  private versionCount = 0;
  readonly openProjectFolder: string;
  private readonly importFolders: string[];

  constructor(compsFolder: string) {
    this.openProjectFolder = pathInsideTheFolder(compsFolder, "pulse-stage");
    this.importFolders = [pathInsideTheFolder(compsFolder, "camera"), pathInsideTheFolder(compsFolder, "lobby-recorder")];
    const initialTexts: [string, string][] = [
      ...PULSE_STAGE_FILES.map(([pathInTheProject, text]): [string, string] => [pathInsideTheFolder(this.openProjectFolder, pathInTheProject), text]),
      [pathInsideTheFolder(this.openProjectFolder, "comps/rehearsal.comp.json"), rehearsalGraphDocument(this.openProjectFolder)],
      [pathInsideTheFolder(this.openProjectFolder, "views/deck/tatolab_view.json"), DECK_VIEW_JSON],
      [pathInsideTheFolder(this.openProjectFolder, "views/deck/index.html"), DECK_VIEW_INDEX_HTML],
      [pathInsideTheFolder(compsFolder, "camera/pyproject.toml"), '[project]\nname = "camera"\nversion = "0.1.0"\n'],
      [pathInsideTheFolder(compsFolder, "camera/nodes/camera_frames.py"), "from tatolab.sdk import node\n"],
      [pathInsideTheFolder(compsFolder, "lobby-recorder/pyproject.toml"), '[project]\nname = "lobby-recorder"\nversion = "0.1.0"\n'],
    ];
    for (const [file, text] of initialTexts) this.filesByPath.set(file, { text, version: this.nextVersion() });
  }

  read(file: string): ProjectFileRead {
    const projectFolder = this.projectFolderOf(file);
    const known = this.filesByPath.get(file);
    if (projectFolder === null) throw `${file} is not a file of the open project or its imports, so Tatolab does not open it.`;
    if (known === undefined) throw `ENOENT: no such file or directory, open '${file}'`;
    return { file, project_folder: projectFolder, text: known.text, version: String(known.version), is_editable: projectFolder === this.openProjectFolder };
  }

  save(file: string, text: string, basedOnVersion: string | null): ProjectFileSaved {
    this.refuseUnlessWrittenInTheOpenProject(file);
    const known = this.filesByPath.get(file);
    const versionOnDisk = known === undefined ? null : String(known.version);
    if (versionOnDisk !== basedOnVersion) throw `${lastNameOfThePath(file)} changed since it was opened, so it was not saved.`;
    const saved = { text, version: this.nextVersion() };
    this.filesByPath.set(file, saved);
    return { version: String(saved.version) };
  }

  /** A new node file at `file` from the runtime's node template for `startingPoint`, refused in the runtime's words as `create_node_file` refuses. */
  createNodeFile(file: string, startingPoint: NodeFileStartingPoint): NodeFileCreated {
    this.refuseUnlessWrittenInTheOpenProject(file);
    const pathInTheProject = this.pathInTheOpenProjectOf(file);
    if (this.filesByPath.has(file)) throw `create_node_file failed: the project already holds \`${pathInTheProject}\`, and a new file is never written over it`;
    if (!pathInTheProject.endsWith(".py")) throw `create_node_file failed: \`${pathInTheProject}\` is not a Python file; name it \`<name>.py\``;
    const moduleParts = pathInTheProject.slice(0, -".py".length).split("/");
    const notAnIdentifier = moduleParts.find((part) => !PYTHON_IDENTIFIER.test(part));
    if (notAnIdentifier !== undefined) {
      throw `create_node_file failed: \`${pathInTheProject}\` is not importable as a Python module: \`${notAnIdentifier}\` is not a Python identifier; use letters, digits and \`_\`, not starting with a digit`;
    }
    const className = (moduleParts.at(-1) ?? "").split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");
    this.filesByPath.set(file, { text: startingPoint === "picture_effect" ? pictureEffectFileFromTheTemplate(className) : nodeFileFromTheTemplate(className), version: this.nextVersion() });
    return { file, node_type: `${moduleParts.join(".")}:${className}` };
  }

  list(projectFolder: string): ProjectFiles {
    if (projectFolder !== this.openProjectFolder && !this.importFolders.includes(projectFolder)) {
      throw `${projectFolder} is not the folder of the open project or of one of its imports.`;
    }
    const files = [...this.filesByPath.keys()]
      .filter((file) => file.startsWith(pathInsideTheFolder(projectFolder, "")))
      .map((file) => mockPathInTheProject(projectFolder, file))
      .sort();
    return { project_folder: projectFolder, files };
  }

  /** `file`'s `/`-separated path inside the open project's folder. */
  pathInTheOpenProjectOf(file: string): string {
    return mockPathInTheProject(this.openProjectFolder, file);
  }

  private refuseUnlessWrittenInTheOpenProject(file: string): void {
    const projectFolder = this.projectFolderOf(file);
    if (projectFolder === null) throw `${file} is not a file of the open project or its imports, so Tatolab does not open it.`;
    if (projectFolder !== this.openProjectFolder) throw `${file} belongs to an imported project, which the studio opens read-only.`;
  }

  private projectFolderOf(file: string): string | null {
    return [this.openProjectFolder, ...this.importFolders].find((folder) => file.startsWith(pathInsideTheFolder(folder, ""))) ?? null;
  }

  private nextVersion(): number {
    this.versionCount += 1;
    return this.versionCount;
  }
}
