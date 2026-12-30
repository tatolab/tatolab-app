const MOCK_PERFORMANCE_RECORDINGS_SCENARIOS = ["saved", "none", "under_way", "reaches_its_limit", "disk_nearly_full", "too_old"] as const;

/** Which performance recordings the mock's runtime holds, and whether it records more. */
export type MockPerformanceRecordingsScenario = (typeof MOCK_PERFORMANCE_RECORDINGS_SCENARIOS)[number];

/** The scenario `?recordings=` names, `saved` when it names none this mock knows. */
export function mockPerformanceRecordingsScenarioNamed(named: string | null): MockPerformanceRecordingsScenario {
  return MOCK_PERFORMANCE_RECORDINGS_SCENARIOS.find((scenario) => scenario === named) ?? "saved";
}
