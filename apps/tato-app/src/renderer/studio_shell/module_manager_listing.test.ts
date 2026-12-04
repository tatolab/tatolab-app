import { describe, expect, it } from "vitest";
import { projectCoverNumberOfTheName } from "../presentation/projects_presentation";
import type { PackageCatalogReading, ViewOfAWorkspaceDependency, WorkspaceDependency } from "../../shared/tatolab_backend_contract";
import {
  everyModuleCardRowOf,
  marketplaceRowsShownOf,
  moduleCardContentsWordsOf,
  cardOffersAdd,
  moduleCardMarkOf,
  moduleNotOnThisMachineMarkOf,
  whyTheRowBringsNothingOnThisMachine,
  whyTheRowNeedsANewerTatoStudio,
  moduleCountsWordsOf,
  moduleContentsWordsOf,
  type ModuleCardRow,
  moduleCopyStateOf,
  moduleCoverNumberOf,
  moduleRowAndItsNeighboursOf,
  workByIdWithoutTheAddsNowListed,
  workByIdWithTheRowsMade,
  whyTheModuleHasNoUpdateToTake,
  workKeptForTheRow,
  moduleRowCountsOf,
  moduleSourceWordsOf,
  moduleUpdateWordsOf,
  moduleViewsShownOf,
  projectModuleRowsShownOf,
  updatesCountWordsOf,
  workInProgressWordsOf,
} from "./module_manager_listing";

const DOWNLOAD = { url: "https://get.tatolab.com/modules/x.zip", sha256: "4f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f70" };

const CATALOG: PackageCatalogReading = {
  kind: "read",
  unreadable_entry_count: 0,
  entries: [
    { kind: "sample", name: "camera-halftone", title: "Camera halftone", summary: "A halftone camera.", version: "0.68.29", download: DOWNLOAD, nodes: [], streams: [{ name: "main", import_path: "camera_halftone.stream:main", summary: "" }], homepage_url: "https://x", platforms: null, runs_on_this_machine: true, lowest_runtime_version: null, newer_runtime_it_needs: null },
    { kind: "package", name: "tatolab-camera", title: "Camera", summary: "Captures frames.", version: "0.68.29", download: DOWNLOAD, nodes: [{ name: "CameraSource", import_path: "tatolab.camera:CameraSource", summary: "" }], streams: [], homepage_url: null, platforms: null, runs_on_this_machine: true, lowest_runtime_version: null, newer_runtime_it_needs: null },
    { kind: "package", name: "tatolab-opus", title: "Opus", summary: "Encodes audio.", version: "0.68.29", download: null, nodes: [{ name: "OpusEncoder", import_path: "tatolab.opus:OpusEncoder", summary: "" }], streams: [], homepage_url: null, platforms: null, runs_on_this_machine: true, lowest_runtime_version: null, newer_runtime_it_needs: null },
  ],
};

function aModule(folder: string, name: string | null): WorkspaceDependency {
  return {
    project: `uuid-of-${folder}`,
    folder,
    source: `/shows/${folder}`,
    version: "9f2c4e1a7b3d5f60c8e2a4b6d8f0a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5",
    folder_path: `/shows/night/imports/${folder}`,
    name,
    edited_files: [],
    newer_version_exists: null,
    check_refused_because: null,
    views: { kind: "listed", views: [] },
  };
}

const MODULES = [aModule("tatolab-camera", "Tatolab_Camera"), aModule("lobby-wall", null)];

describe("what the Marketplace window lists", () => {
  const idsOf = (rows: readonly { row_id: string }[]) => rows.map((row) => row.row_id);

  it("lists the catalog's entries in its order, each package saying whether the project has it, then the project's modules the catalog does not list", () => {
    expect(everyModuleCardRowOf(CATALOG, MODULES).map((row) => [row.row_id, row.title, row.summary, row.module_of_the_project?.folder ?? null])).toEqual([
      ["catalog:camera-halftone", "Camera halftone", "A halftone camera.", null],
      ["catalog:tatolab-camera", "Camera", "Captures frames.", "tatolab-camera"],
      ["catalog:tatolab-opus", "Opus", "Encodes audio.", null],
      ["import:lobby-wall", "lobby-wall", "", "lobby-wall"],
    ]);
  });

  it("shows the catalog's entries by kind in the Marketplace, the project's modules in its tab, and counts each and the updates found", () => {
    const edited = { ...aModule("lobby-wall", null), edited_files: ["nodes/x.py"] };
    const withAnUpdate = { ...aModule("tatolab-camera", "Tatolab_Camera"), newer_version_exists: true };
    const everyRow = everyModuleCardRowOf(CATALOG, [withAnUpdate, edited]);
    expect(idsOf(marketplaceRowsShownOf(everyRow, "all", ""))).toEqual(["catalog:camera-halftone", "catalog:tatolab-camera", "catalog:tatolab-opus"]);
    expect(idsOf(marketplaceRowsShownOf(everyRow, "package", ""))).toEqual(["catalog:tatolab-camera", "catalog:tatolab-opus"]);
    expect(idsOf(marketplaceRowsShownOf(everyRow, "sample", ""))).toEqual(["catalog:camera-halftone"]);
    expect(idsOf(projectModuleRowsShownOf(everyRow, ""))).toEqual(["catalog:tatolab-camera", "import:lobby-wall"]);
    expect(moduleRowCountsOf(everyRow)).toEqual({ marketplace: { all: 3, package: 2, sample: 1 }, project: { all: 2, updates: 1 } });
  });

  it("narrows to a search by a node's or stream's name, or a module's folder or source", () => {
    expect(idsOf(marketplaceRowsShownOf(everyModuleCardRowOf(CATALOG, []), "all", "opusencoder"))).toEqual(["catalog:tatolab-opus"]);
    expect(idsOf(marketplaceRowsShownOf(everyModuleCardRowOf(CATALOG, []), "all", "main"))).toEqual(["catalog:camera-halftone"]);
    expect(idsOf(projectModuleRowsShownOf(everyModuleCardRowOf(CATALOG, MODULES), "LOBBY"))).toEqual(["import:lobby-wall"]);
  });

  it("gives each of the project's modules to one catalog entry only, the first that names its folder", () => {
    const entryNamingTheSameFolder = { ...CATALOG.entries[1], name: "tatolab_camera", title: "Camera (again)" };
    const catalogNamingAFolderTwice: PackageCatalogReading = { ...CATALOG, entries: [...CATALOG.entries, entryNamingTheSameFolder] };
    expect(idsOf(projectModuleRowsShownOf(everyModuleCardRowOf(catalogNamingAFolderTwice, MODULES), ""))).toEqual(["catalog:tatolab-camera", "import:lobby-wall"]);
  });

  it("lists the project's modules alone from a catalog not read", () => {
    expect(projectModuleRowsShownOf(everyModuleCardRowOf({ kind: "not_read", because: "HTTP 404" }, MODULES), "").map((row) => [row.row_id, row.title])).toEqual([
      ["import:tatolab-camera", "Tatolab_Camera"],
      ["import:lobby-wall", "lobby-wall"],
    ]);
    expect(marketplaceRowsShownOf(everyModuleCardRowOf(null, []), "all", "")).toEqual([]);
  });

  it("never gives a module of the project to a sample, which is cloned into a project of its own, and gives a module in a folder of the sample's name a row id of its own", () => {
    const downloadedFromTheSample = { ...aModule("camera-halftone", "Camera halftone"), source: "/home/jo/.config/Tato Studio/module-downloads/camera-halftone-0.68.29.zip" };
    const rows = everyModuleCardRowOf(CATALOG, [downloadedFromTheSample]);
    expect(rows.map((row) => [row.row_id, row.catalog_entry?.kind ?? null, row.module_of_the_project?.folder ?? null])).toEqual([
      ["catalog:camera-halftone", "sample", null],
      ["catalog:tatolab-camera", "package", null],
      ["catalog:tatolab-opus", "package", null],
      ["import:camera-halftone", null, "camera-halftone"],
    ]);
    expect(new Set(rows.map((row) => row.row_id)).size).toBe(rows.length);
  });

  it("finds a row among those shown with where it stands and the rows either side of it", () => {
    const rows = marketplaceRowsShownOf(everyModuleCardRowOf(CATALOG, []), "all", "");
    expect(moduleRowAndItsNeighboursOf(rows, "catalog:camera-halftone")).toMatchObject({ position: 1, previousRowId: null, nextRowId: "catalog:tatolab-camera" });
    expect(moduleRowAndItsNeighboursOf(rows, "catalog:tatolab-opus")).toMatchObject({ position: 3, previousRowId: "catalog:tatolab-camera", nextRowId: null });
    expect(moduleRowAndItsNeighboursOf(rows, "gone")).toBeNull();
  });

  it("keeps a module's work its own when the catalog is read after the project's modules, and a page open on it open", () => {
    const [cameraBeforeTheCatalog] = everyModuleCardRowOf(null, MODULES);
    const cameraOnceTheCatalogIsRead = everyModuleCardRowOf(CATALOG, MODULES).find((row) => row.row_id === "catalog:tatolab-camera");
    if (cameraBeforeTheCatalog === undefined || cameraOnceTheCatalogIsRead === undefined) return expect.unreachable("no camera row");
    expect(cameraBeforeTheCatalog.row_id).toBe("import:tatolab-camera");

    const workById = workByIdWithTheRowsMade({}, cameraBeforeTheCatalog, "remove", "refused");
    expect(workKeptForTheRow(workById, cameraOnceTheCatalogIsRead)).toBe("refused");
    expect(workKeptForTheRow(workByIdWithTheRowsMade({}, cameraOnceTheCatalogIsRead, "update", "under way"), cameraBeforeTheCatalog)).toBe("under way");
    expect(workByIdWithTheRowsMade<string>(workById, cameraOnceTheCatalogIsRead, "remove", null)).toEqual({});
    expect(moduleRowAndItsNeighboursOf(everyModuleCardRowOf(CATALOG, MODULES), "import:tatolab-camera")?.row.row_id).toBe("catalog:tatolab-camera");
  });

  it("keeps one work for a row at a time, and the work of a module in a folder of a sample's name apart from the sample's", () => {
    const rows = everyModuleCardRowOf(CATALOG, [aModule("camera-halftone", null), ...MODULES]);
    const sample = rows.find((row) => row.row_id === "catalog:camera-halftone");
    const moduleInAFolderOfItsName = rows.find((row) => row.row_id === "import:camera-halftone");
    const camera = rows.find((row) => row.row_id === "catalog:tatolab-camera");
    if (sample === undefined || moduleInAFolderOfItsName === undefined || camera === undefined) return expect.unreachable("a row is missing");

    const removing = workByIdWithTheRowsMade({}, moduleInAFolderOfItsName, "remove", "removing");
    expect(workKeptForTheRow(removing, sample)).toBeNull();
    expect(workKeptForTheRow(workByIdWithTheRowsMade(removing, sample, "clone", "cloning"), moduleInAFolderOfItsName)).toBe("removing");

    const addedThenUpdating = workByIdWithTheRowsMade(workByIdWithTheRowsMade({}, camera, "add", "just added"), camera, "update", "updating");
    expect(Object.values(addedThenUpdating)).toEqual(["updating"]);
    expect(workKeptForTheRow(workByIdWithTheRowsMade<string>(addedThenUpdating, camera, "update", null), camera)).toBeNull();
  });

  it("forgets that an add just ended for each row the project's modules now list, and keeps every other work", () => {
    const [sample, cameraNowListed, opusNotListedYet] = everyModuleCardRowOf(CATALOG, [aModule("tatolab-camera", "Tatolab_Camera")]);
    const workById = { [sample.row_id]: "cloned", [cameraNowListed.row_id]: "just added", [opusNotListedYet.row_id]: "just added", "import:lobby-wall": "updating" };

    expect(workByIdWithoutTheAddsNowListed(workById, [sample, cameraNowListed, opusNotListedYet], (work) => work === "just added")).toEqual({
      [sample.row_id]: "cloned",
      [opusNotListedYet.row_id]: "just added",
      "import:lobby-wall": "updating",
    });
  });

  it("gives a module the same plain cover every time, the one a project of its title wears, in the Marketplace and in the project alike", () => {
    const coverNumbersOf = (rows: ModuleCardRow[]) => Object.fromEntries(rows.map((row) => [row.title, moduleCoverNumberOf(row)]));
    const coversInTheMarketplace = coverNumbersOf(everyModuleCardRowOf(CATALOG, []));
    expect(coversInTheMarketplace).toEqual({ "Camera halftone": projectCoverNumberOfTheName("Camera halftone"), Camera: projectCoverNumberOfTheName("Camera"), Opus: projectCoverNumberOfTheName("Opus") });
    expect(new Set(Object.values(coversInTheMarketplace)).size).toBeGreaterThan(1);
    expect(coverNumbersOf(everyModuleCardRowOf(CATALOG, []))).toEqual(coversInTheMarketplace);
    expect(coverNumbersOf(everyModuleCardRowOf(CATALOG, MODULES)).Camera).toBe(coversInTheMarketplace.Camera);
    expect(moduleCoverNumberOf(everyModuleCardRowOf(null, [aModule("opus", "Opus")])[0])).toBe(coversInTheMarketplace.Opus);
  });

  it("marks a card whose module has an update as news, any other the project has as in the project, one it has not with nothing, and any card by the ask last refused of it", () => {
    const rowOf = (dependency: WorkspaceDependency) => everyModuleCardRowOf(null, [dependency])[0];
    const camera = aModule("tatolab-camera", null);
    const cardNotInTheProject = everyModuleCardRowOf(CATALOG, [])[0];
    expect(moduleCardMarkOf(rowOf({ ...camera, newer_version_exists: true }), null, false)).toEqual({ words: "Update available", tone: "news" });
    expect(moduleCardMarkOf(rowOf({ ...camera, edited_files: ["nodes/x.py"] }), null, false)).toEqual({ words: "In project", tone: "quiet" });
    expect(moduleCardMarkOf(cardNotInTheProject, null, false)).toBeNull();
    expect(moduleCardMarkOf(cardNotInTheProject, null, true)).toEqual({ words: "In project", tone: "quiet" });
    const [sampleCard, packageCard] = everyModuleCardRowOf(CATALOG, []);
    expect([cardOffersAdd(packageCard, false), cardOffersAdd(packageCard, true), cardOffersAdd(sampleCard, false), cardOffersAdd(rowOf(camera), false)]).toEqual([true, false, false, false]);
    expect(moduleCardMarkOf(cardNotInTheProject, "clone", false)).toEqual({ words: "Not cloned", tone: "refused" });
    expect(moduleCardMarkOf(rowOf({ ...camera, newer_version_exists: true }), "remove", false)).toEqual({ words: "Not uninstalled", tone: "refused" });
  });

  it("offers no Add for a package whose wheels leave this machine out, and marks it with the systems it runs on, in the Marketplace and in the project", () => {
    const linuxOnly = [{ sys_platform: "linux", platform_machine: "x86_64" }];
    const webPage = { ...CATALOG.entries[1], name: "tatolab-browser", title: "Web page", platforms: linuxOnly, runs_on_this_machine: false };
    const catalogWithTheWebPage: PackageCatalogReading = { ...CATALOG, entries: [webPage] };
    const [webPageCard] = everyModuleCardRowOf(catalogWithTheWebPage, []);
    expect(cardOffersAdd(webPageCard, false)).toBe(false);
    expect(moduleCardMarkOf(webPageCard, null, false)).toEqual({ words: "Linux only", tone: "refused" });
    expect(whyTheRowBringsNothingOnThisMachine(webPageCard)).toBe("Web page is built for Linux (x86-64) only, so it brings no node on this computer.");
    const [webPageInTheProject] = everyModuleCardRowOf(catalogWithTheWebPage, [{ ...aModule("web-page", "Web page"), source: "/config/module-downloads/tatolab-browser-0.69.1.zip" }]);
    expect(webPageInTheProject.module_of_the_project?.folder).toBe("web-page");
    expect(moduleNotOnThisMachineMarkOf(webPageInTheProject)).toEqual({ words: "Linux only", tone: "refused" });
    const [cameraCard] = everyModuleCardRowOf({ ...CATALOG, entries: [CATALOG.entries[1]] }, []);
    expect([moduleNotOnThisMachineMarkOf(cameraCard), whyTheRowBringsNothingOnThisMachine(cameraCard)]).toEqual([null, null]);
  });

  it("offers no Add for a package needing a newer runtime than the one answering, nor an Update of the project's download of an older version, and marks either as needing a newer Tato Studio", () => {
    const microphone = { ...CATALOG.entries[1], name: "tatolab-microphone", title: "Microphone", lowest_runtime_version: "0.69.44", newer_runtime_it_needs: "0.69.44" };
    const catalogWithTheMicrophone: PackageCatalogReading = { ...CATALOG, entries: [microphone] };
    const [microphoneCard] = everyModuleCardRowOf(catalogWithTheMicrophone, []);
    expect(cardOffersAdd(microphoneCard, false)).toBe(false);
    expect(moduleCardMarkOf(microphoneCard, null, false)).toEqual({ words: "Needs a newer Tato Studio", tone: "refused" });
    expect(moduleCardMarkOf(microphoneCard, "add", false)).toEqual({ words: "Not added", tone: "refused" });
    expect(whyTheRowNeedsANewerTatoStudio(microphoneCard)).toBe("Microphone runs on runtime 0.69.44 or later, which a newer Tato Studio carries. Update Tato Studio to add it.");
    const [microphoneInTheProject] = everyModuleCardRowOf(catalogWithTheMicrophone, [{ ...aModule("microphone", "Microphone"), source: "/config/module-downloads/tatolab-microphone-0.69.1.zip" }]);
    expect([whyTheRowNeedsANewerTatoStudio(microphoneInTheProject), moduleCardMarkOf(microphoneInTheProject, null, false)]).toEqual([
      "Microphone runs on runtime 0.69.44 or later, which a newer Tato Studio carries. Update Tato Studio to update it.",
      { words: "Needs a newer Tato Studio", tone: "refused" },
    ]);
    const [microphoneAtTheCatalogsVersion] = everyModuleCardRowOf(catalogWithTheMicrophone, [{ ...aModule("microphone", "Microphone"), source: `/config/module-downloads/tatolab-microphone-${microphone.version}.zip` }]);
    expect([whyTheRowNeedsANewerTatoStudio(microphoneAtTheCatalogsVersion), moduleCardMarkOf(microphoneAtTheCatalogsVersion, null, false)]).toEqual([null, { words: "In project", tone: "quiet" }]);
    const [cameraCard] = everyModuleCardRowOf({ ...CATALOG, entries: [{ ...CATALOG.entries[1], lowest_runtime_version: "0.69.37" }] }, []);
    expect([cardOffersAdd(cameraCard, false), whyTheRowNeedsANewerTatoStudio(cameraCard)]).toEqual([true, null]);
  });

  it("says what a Marketplace card holds, a sample's behind the words Sample project", () => {
    expect(everyModuleCardRowOf(CATALOG, []).map(moduleCardContentsWordsOf)).toEqual(["Sample project · 1 stream", "1 node", "1 node"]);
    const sampleHoldingNothing: PackageCatalogReading = { ...CATALOG, entries: [{ ...CATALOG.entries[0], streams: [] }] };
    expect(everyModuleCardRowOf(sampleHoldingNothing, []).map(moduleCardContentsWordsOf)).toEqual(["Sample project"]);
  });

  it("says in the footer how many modules the project and the Marketplace hold, the updates found, and what is in progress", () => {
    const withAnUpdate = { ...aModule("tatolab-camera", "Tatolab_Camera"), newer_version_exists: true };
    expect(moduleCountsWordsOf(moduleRowCountsOf(everyModuleCardRowOf(CATALOG, MODULES)))).toBe("2 installed · 3 in the Marketplace");
    expect(moduleCountsWordsOf(moduleRowCountsOf(everyModuleCardRowOf(CATALOG, [withAnUpdate])))).toBe("1 installed · 3 in the Marketplace · 1 update");
    expect([updatesCountWordsOf(1), updatesCountWordsOf(2)]).toEqual(["1 update", "2 updates"]);
    expect(workInProgressWordsOf([])).toBe("Nothing in progress");
    expect(workInProgressWordsOf(["Adding Opus to Night Show…"])).toBe("Adding Opus to Night Show…");
    expect(workInProgressWordsOf(["Adding Opus to Night Show…", "Updating lobby-wall…"])).toBe("2 in progress: Adding Opus to Night Show… Updating lobby-wall…");
  });

  it("says what a row holds in words, counting its views once the project has it", () => {
    const view: ViewOfAWorkspaceDependency = { view_type_id: "camera:preview", manifest_json: null, opens: true, not_opened_because: null };
    const camera = { ...aModule("tatolab-camera", null), views: { kind: "listed" as const, views: [view] } };
    const rows = everyModuleCardRowOf(CATALOG, [camera, aModule("lobby-wall", null)]);
    expect(rows.map(moduleContentsWordsOf)).toEqual(["1 stream", "1 node · 1 view", "1 node", ""]);
  });

  it("says where a module was copied from, and how its copy stands against it", () => {
    const fromTheMarketplace = { ...aModule("camera", "Camera"), source: "/home/jo/.config/Tato Studio/module-downloads/tatolab-camera-0.68.85.zip" };
    const fromAZip = { ...aModule("doorways", null), source: "/shows/Doorways.ZIP" };
    const rows = everyModuleCardRowOf(CATALOG, [fromTheMarketplace, fromAZip, aModule("lobby-wall", null)]);
    expect(rows.map(moduleSourceWordsOf)).toEqual(["", "From the Marketplace", "", "From a .zip", "From a folder"]);
    const cameraRow = rows[1] ?? expect.unreachable("no Camera row");
    expect(moduleUpdateWordsOf(cameraRow)).toEqual({ updateAvailable: `Version ${cameraRow.catalog_entry?.version} is in the Marketplace.`, checkRefusedLead: "It could not be checked for an update:" });
    expect(moduleUpdateWordsOf(rows[3] ?? expect.unreachable("no Doorways row"))).toEqual({ updateAvailable: "An update is available from where it was copied.", checkRefusedLead: "Where it was copied from could not be checked:" });
    const camera = aModule("tatolab-camera", null);
    expect(moduleCopyStateOf(camera)).toEqual({ kind: "not_checked" });
    expect(moduleCopyStateOf({ ...camera, newer_version_exists: false })).toEqual({ kind: "up_to_date" });
    expect(moduleCopyStateOf({ ...camera, newer_version_exists: true })).toEqual({ kind: "update_available" });
    expect(moduleCopyStateOf({ ...camera, check_refused_because: "No such file or directory (os error 2)" })).toEqual({ kind: "check_refused", because: "No such file or directory (os error 2)" });
    expect([
      whyTheModuleHasNoUpdateToTake(camera),
      whyTheModuleHasNoUpdateToTake({ ...camera, newer_version_exists: false }),
      whyTheModuleHasNoUpdateToTake({ ...camera, newer_version_exists: true }),
      whyTheModuleHasNoUpdateToTake({ ...camera, check_refused_because: "No such file or directory (os error 2)" }),
    ]).toEqual(["Check for updates first.", "It is up to date.", null, "Where it was copied from could not be checked."]);
    const goneFromTheCatalog = everyModuleCardRowOf(CATALOG, [{ ...aModule("lantern", null), source: "/home/jo/.config/Tato Studio/module-downloads/tatolab-lantern-1.0.zip" }]).find((row) => row.row_id === "import:lantern");
    expect(moduleUpdateWordsOf(goneFromTheCatalog ?? expect.unreachable("no Lantern row"))).toEqual({ updateAvailable: "A newer version is in the Marketplace.", checkRefusedLead: "It could not be checked for an update:" });
    expect(whyTheModuleHasNoUpdateToTake({ ...fromTheMarketplace, check_refused_because: "The Marketplace no longer lists it." })).toBe("It could not be checked for an update.");
  });

  it("gives a Marketplace download to its catalog entry, though its project names itself by its title", () => {
    const camera = { ...aModule("camera", "Camera"), source: "/home/jo/.config/Tato Studio/module-downloads/tatolab-camera-0.68.85.zip" };
    const rows = everyModuleCardRowOf(CATALOG, [camera]);
    expect(rows.map((row) => [row.row_id, row.module_of_the_project?.folder ?? null])).toEqual([
      ["catalog:camera-halftone", null],
      ["catalog:tatolab-camera", "camera"],
      ["catalog:tatolab-opus", null],
    ]);
  });

  it("gives a Marketplace download to the entry it was downloaded for before one its project's name matches", () => {
    const cameraNamedOpus = { ...aModule("tatolab-opus", "tatolab-opus"), source: "/home/jo/.config/Tato Studio/module-downloads/tatolab-camera-0.68.29.zip" };
    const rows = everyModuleCardRowOf(CATALOG, [cameraNamedOpus]);
    expect(rows.map((row) => [row.row_id, row.module_of_the_project?.folder ?? null])).toEqual([
      ["catalog:camera-halftone", null],
      ["catalog:tatolab-camera", "tatolab-opus"],
      ["catalog:tatolab-opus", null],
    ]);
  });

  it("counts a package the project's pyproject.toml installs as in the project, with no Add, though it has no copy under imports/", () => {
    const installed = [
      { distribution: "Tatolab_Camera", distribution_version: "0.72.13" },
      { distribution: "tatolab-core-nodes", distribution_version: "0.72.13" },
      { distribution: "camera-halftone", distribution_version: "0.1.0" },
    ];
    const everyRow = everyModuleCardRowOf(CATALOG, [], installed);
    expect(everyRow.map((row) => [row.row_id, row.installed_distribution?.distribution ?? null])).toEqual([
      ["catalog:camera-halftone", null],
      ["catalog:tatolab-camera", "Tatolab_Camera"],
      ["catalog:tatolab-opus", null],
    ]);
    const camera = everyRow[1];
    if (camera === undefined || camera.catalog_entry === null) return expect.unreachable("no camera row");
    expect(projectModuleRowsShownOf(everyRow, "").map((row) => row.row_id)).toEqual(["catalog:tatolab-camera"]);
    expect(projectModuleRowsShownOf(everyRow, "Tatolab_Camera").map((row) => row.row_id)).toEqual(["catalog:tatolab-camera"]);
    expect(moduleCountsWordsOf(moduleRowCountsOf(everyRow))).toBe("1 installed · 3 in the Marketplace");
    expect(cardOffersAdd(camera, false)).toBe(false);
    expect(moduleCardMarkOf(camera, null, false)).toEqual({ words: "In project", tone: "quiet" });
    expect(moduleSourceWordsOf(camera)).toBe("Installed by pyproject.toml");
    const needingANewerRuntime = { ...camera, catalog_entry: { ...camera.catalog_entry, newer_runtime_it_needs: "0.80.0" } };
    expect(whyTheRowNeedsANewerTatoStudio(needingANewerRuntime)).toBeNull();
  });

  it("keeps a package with both a copy under imports/ and its wheel installed one row, its copy's", () => {
    const everyRow = everyModuleCardRowOf(CATALOG, [aModule("tatolab-camera", "Camera")], [{ distribution: "tatolab-camera", distribution_version: "0.72.13" }]);
    expect(projectModuleRowsShownOf(everyRow, "").map((row) => [row.row_id, row.module_of_the_project?.folder ?? null])).toEqual([["catalog:tatolab-camera", "tatolab-camera"]]);
    expect(moduleRowCountsOf(everyRow).project.all).toBe(1);
    const camera = everyRow[1];
    if (camera === undefined) return expect.unreachable("no camera row");
    expect(moduleSourceWordsOf(camera)).toBe("From a folder");
  });
});

describe("what a module's details say of the views it adds", () => {
  const wallCamera: ViewOfAWorkspaceDependency = {
    view_type_id: "lobby-wall:wall_camera",
    manifest_json: { contract: "1.1", title: "Wall camera", entry: "index.html", placement: "node", inputs: [{ name: "video", pin_type: { type: "texture" } }], outputs: [{ name: "pan", pin_type: { type: "tensor" } }, { name: "tilt", pin_type: { type: "tensor" } }], capabilities: ["camera"] },
    opens: true,
    not_opened_because: null,
  };
  const cueList: ViewOfAWorkspaceDependency = { view_type_id: "lobby-wall:cue_list", manifest_json: { contract: "1.0", title: "Cue list", entry: "index.html", placement: "area", capabilities: ["microphone", "read.selection"] }, opens: true, not_opened_because: null };
  const stageRig: ViewOfAWorkspaceDependency = { view_type_id: "lobby-wall:stage_rig", manifest_json: { contract: "2.0", title: "Stage rig", entry: "index.html", placement: "area" }, opens: false, not_opened_because: "`contract`: this runtime reads view contract 1.0." };

  it("names each view by its manifest's title with its ports, says why one doesn't open, and names the devices those that open declare", () => {
    expect(moduleViewsShownOf({ kind: "listed", views: [wallCamera, cueList, stageRig, { view_type_id: "lobby-wall:half_built", manifest_json: null, opens: true, not_opened_because: null }] })).toEqual({
      kind: "listed",
      rows: [
        { view_type_id: "lobby-wall:wall_camera", title: "Wall camera", opens: true, ports_words: "1 in · 2 out" },
        { view_type_id: "lobby-wall:cue_list", title: "Cue list", opens: true, ports_words: "Opens in any area" },
        { view_type_id: "lobby-wall:stage_rig", title: "Stage rig", opens: false, not_opened_because: "`contract`: this runtime reads view contract 1.0." },
        { view_type_id: "lobby-wall:half_built", title: "lobby-wall:half_built", opens: false, not_opened_because: expect.any(String) },
      ],
      reach_words: "Full access, like its nodes. They ask for the camera and the microphone.",
    });
  });

  it("says what its views reach only when one opens, naming no device none of them declares", () => {
    expect(moduleViewsShownOf({ kind: "listed", views: [wallCamera] })).toMatchObject({ reach_words: "Full access, like its nodes. They ask for the camera." });
    expect(moduleViewsShownOf({ kind: "listed", views: [{ ...cueList, manifest_json: { contract: "1.0", title: "Cue list", entry: "index.html", placement: "area" } }] })).toMatchObject({ reach_words: "Full access, like its nodes." });
    expect(moduleViewsShownOf({ kind: "listed", views: [stageRig] })).toMatchObject({ reach_words: null });
  });

  it("passes on the runtime's refusal to list them in its words", () => {
    expect(moduleViewsShownOf({ kind: "not_listed", because: "list_project_views failed: the runtime is stopping" })).toEqual({ kind: "not_listed", because: "list_project_views failed: the runtime is stopping" });
  });
});
