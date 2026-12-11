// The mock's OpenColorIO setup of the open project: the colour spaces, displays, views and looks the
// runtime listed for a project naming no setup, which takes OCIO's ACES studio setup, and the setup
// the project names, which Settings changes. A setup named from a file lists the studio setup's names
// all the same, as a stand-in, since no recording holds another setup's listing.

import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import { MOCK_RECORDED_STUDIO_SETUP_COLOUR_SPACES } from "./mock_recordings";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";

/** The file the mock's open dialog answers when Settings asks for an OCIO config, by its path inside the project. */
export const MOCK_OCIO_FILE_THE_DIALOG_CHOOSES = "colour/studio.ocio";

/** The commands on the open project's OpenColorIO setup, answering from `simulation`'s runtime and open project. */
export function mockColourSpacesBackendOf(simulation: MockTatolabSimulation): Pick<TatolabBackend, "listColourSpacesOfTheOpenProject" | "chooseOcioFileOfTheOpenProject" | "setOcioOfTheOpenProject"> {
  const { noRuntimeAnswersRefusal } = simulation;
  let ocioTheProjectNames: string | null = null;
  const refuseUnlessTheRuntimeAnswersForAnOpenProject = (): void => {
    if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
    if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
  };
  return {
    listColourSpacesOfTheOpenProject: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      return { ...MOCK_RECORDED_STUDIO_SETUP_COLOUR_SPACES, ocio: ocioTheProjectNames ?? MOCK_RECORDED_STUDIO_SETUP_COLOUR_SPACES.ocio };
    },
    chooseOcioFileOfTheOpenProject: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      return MOCK_OCIO_FILE_THE_DIALOG_CHOOSES;
    },
    setOcioOfTheOpenProject: async (ocio) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeAnswersForAnOpenProject();
      ocioTheProjectNames = ocio === null || ocio.trim() === "" ? null : ocio;
    },
  };
}
