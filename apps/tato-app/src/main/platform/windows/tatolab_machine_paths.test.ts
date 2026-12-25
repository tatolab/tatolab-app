import { expect, test } from "vitest";
import {
  carriedCommandLineToolInTheWindowsAppResources,
  carriedRuntimeExecutableInTheWindowsAppResources,
  localApiNamedPipeOfTheRuntimeDirectory,
  localApplicationDataFolder,
  localProofTestMachineOnWindows,
  streamlibCommitFileTheWindowsAppCarries,
  tatolabMachinePathsOnWindowsForTheRealMachine,
  tatolabMachinePathsOnWindowsUnderALocalProofTestRoot,
  viewerAddonTheWindowsAppCarriesBesideItsAsar,
} from "./tatolab_machine_paths.js";

const PIPE_STREAMLIB_NAMES_FOR_JONATHAN = "\\\\.\\pipe\\tatolab-local-api-bfb866834a5b9661";

test("the_local_api_is_the_named_pipe_streamlib_names_for_this_users_runtime_directory", () => {
  expect(tatolabMachinePathsOnWindowsForTheRealMachine("C:\\Users\\jonathan\\AppData\\Local")).toEqual({ localApiSocket: PIPE_STREAMLIB_NAMES_FOR_JONATHAN, localProofTestMachine: null });
  expect(tatolabMachinePathsOnWindowsForTheRealMachine("C:\\Users\\jonathan\\AppData\\Local\\").localApiSocket).toBe(PIPE_STREAMLIB_NAMES_FOR_JONATHAN);
});

test("the_pipe_is_named_for_the_folder_as_the_environment_spells_it", () => {
  const { localApiSocket } = tatolabMachinePathsOnWindowsForTheRealMachine("C:/Users/jonathan/AppData/Local");
  expect(localApiSocket).toBe(localApiNamedPipeOfTheRuntimeDirectory("C:/Users/jonathan/AppData/Local\\Tatolab\\run"));
  expect(localApiSocket).not.toBe(PIPE_STREAMLIB_NAMES_FOR_JONATHAN);
});

test("local_application_data_that_names_no_full_path_is_looked_for_in_the_home_folder", () => {
  for (const unusable of [undefined, "", "AppData\\Local", "\\AppData\\Local"]) expect(localApplicationDataFolder(unusable, "C:\\Users\\jonathan")).toBe("C:\\Users\\jonathan\\AppData\\Local");
  expect(localApplicationDataFolder("D:\\Data", "C:\\Users\\jonathan")).toBe("D:\\Data");
});

test("a_local_proof_build_keeps_its_runtime_under_its_test_root_with_a_pipe_of_its_own", () => {
  const named = localProofTestMachineOnWindows({ TATOLAB_TEST_MACHINE_ROOT: "D:\\proof", TATOLAB_TEST_LOOPBACK_HTTP_PORT: "15000" }, "C:\\Temp");
  expect(named).toEqual({ testMachineRoot: "D:\\proof", runtimeLoopbackHttpPort: 15000 });
  expect(tatolabMachinePathsOnWindowsUnderALocalProofTestRoot(named)).toEqual({ localApiSocket: localApiNamedPipeOfTheRuntimeDirectory("D:\\proof\\run"), localProofTestMachine: named });
  expect(localProofTestMachineOnWindows({ TATOLAB_TEST_MACHINE_ROOT: "proof" }, "C:\\Temp").testMachineRoot).toBe("C:\\Temp\\tatolab-proof");
});

test("the_app_carries_the_runtime_unit_and_the_viewer_addon_in_its_resources", () => {
  const resources = "C:\\Users\\jonathan\\AppData\\Local\\Programs\\Tato Studio\\resources";
  expect(carriedRuntimeExecutableInTheWindowsAppResources(resources)).toBe(`${resources}\\tatolab-runtime\\bin\\tatolabd.exe`);
  expect(carriedCommandLineToolInTheWindowsAppResources(resources)).toBe(`${resources}\\tatolab-runtime\\bin\\tatolab.exe`);
  expect(streamlibCommitFileTheWindowsAppCarries(resources)).toBe(`${resources}\\tatolab-runtime\\streamlib-commit`);
  expect(viewerAddonTheWindowsAppCarriesBesideItsAsar(resources)).toBe(`${resources}\\app.asar.unpacked\\out\\native\\tatolab_runtime_viewer_frame_import.node`);
});
