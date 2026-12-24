import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

const EXCLUDED_FROM_EVERY_PROJECT = [...configDefaults.exclude, "out/**", "build/**"];

/** The tests that run the macOS and Linux packaging scripts, which are bash, or start a stand-in program written for /bin/sh. */
const RUNS_ONLY_ON_MACOS_AND_LINUX = [
  "scripts/tests/assemble_refuses_a_runtime_unit_it_cannot_place_whole.test.ts",
  "scripts/tests/extension_sdk_kit_is_placed_as_data_beside_the_lend.test.ts",
  "scripts/tests/lend_python_versions_follow_the_lends_requires_python.test.ts",
  "scripts/tests/linux_launchers_open_the_app_without_chromiums_sandbox.test.ts",
  "scripts/tests/runtime_unit_names_only_the_commit_it_was_built_from.test.ts",
  "scripts/tests/signing_scripts_refuse_anything_but_the_developer_id.test.ts",
  "scripts/tests/streamlib_for_the_app_build_is_fetched_at_the_resolved_commit.test.ts",
  "src/main/platform/carried_runtime_child_process.test.ts",
  "src/main/platform/login_shell_started.test.ts",
];

const EXCLUDED_ON_THIS_MACHINE = process.platform === "win32" ? RUNS_ONLY_ON_MACOS_AND_LINUX : [];

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}", "src/main/test-fixtures/**"],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "coverage",
      reportOnFailure: true,
    },
    projects: [
      {
        test: {
          name: "main-preload-shared-and-scripts",
          environment: "node",
          include: ["src/{main,preload,shared}/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: [...EXCLUDED_FROM_EVERY_PROJECT, ...EXCLUDED_ON_THIS_MACHINE],
        },
      },
      {
        resolve: { alias: { "@": path.resolve(import.meta.dirname, "src/renderer") } },
        test: {
          name: "renderer",
          environment: "happy-dom",
          include: ["src/renderer/**/*.test.{ts,tsx}", "mock/**/*.test.{ts,tsx}"],
          exclude: EXCLUDED_FROM_EVERY_PROJECT,
        },
      },
    ],
  },
});
