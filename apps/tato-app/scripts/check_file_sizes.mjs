// Runs the shared lint config's file-size check over the whole repository. The check is a Python
// program, which Windows installs as `python` where macOS and Linux have `python3`.

import { spawnSync } from "node:child_process";
import path from "node:path";

const MONOREPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const FILE_SIZE_CHECK = path.join("node_modules", "@tatolab", "lint-config", "file-size", "check_file_sizes.py");

// Running each asks it its version: Windows answers `python3` with a Store advertisement that exits non-zero.
const python = ["python3", "python"].find((pythonName) => spawnSync(pythonName, ["--version"], { stdio: "ignore" }).status === 0);
if (python === undefined) {
  console.error("the file-size check needs Python 3 on the PATH");
  process.exit(1);
}
process.exit(spawnSync(python, [FILE_SIZE_CHECK, "--exceptions", "file_size_exceptions.txt"], { cwd: MONOREPO_ROOT, stdio: "inherit" }).status ?? 1);
