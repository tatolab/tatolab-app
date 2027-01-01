// What Studio serves a view a project brings: everything it serves its own views but reading, changing
// and exporting performance recordings, since the runtime holds those of every project, not only its own.

import type { StudioViewHostServices } from "./studio_view_contract";

const ONLY_STUDIOS_OWN_VIEWS = "Only Tato Studio's own views read, change or export performance recordings.";

/** `hostServices` as a view a project brings is served them. */
export function hostServicesForAProjectsView(hostServices: StudioViewHostServices): StudioViewHostServices {
  return {
    ...hostServices,
    changeAPerformanceRecording: async () => ({ kind: "not_changed", because: ONLY_STUDIOS_OWN_VIEWS }),
    exportAPerformanceRecording: async () => ({ kind: "not_exported", because: ONLY_STUDIOS_OWN_VIEWS }),
    readAStretchOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readThePicturesOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readABlockOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readTheTotalsOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readTheLogLinesOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readTheLatePicturesOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readTheMeshesOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    readTheShaderNumbersOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    findABlockOfAPerformanceRecording: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    compareTwoPerformanceRecordings: async () => ({ kind: "not_read", because: ONLY_STUDIOS_OWN_VIEWS }),
    exportATableComparingPerformanceRecordings: async () => ({ kind: "not_exported", because: ONLY_STUDIOS_OWN_VIEWS }),
  };
}
