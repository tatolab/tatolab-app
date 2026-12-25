import os from "node:os";

/** The real uid of this process, which the machine paths and macOS's launchd domain are built for. */
export function currentProcessUid(): number {
  // Node defines `getuid` on every POSIX platform, so on the macOS and Linux that this is read for.
  return process.getuid?.() ?? os.userInfo().uid;
}
