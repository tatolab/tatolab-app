// Where a socket that only this machine's programs reach is listened on: a Unix socket file on
// macOS and Linux, a named pipe on Windows, whose Node cannot listen on a socket file.

import os from "node:os";
import path from "node:path";

/** The local socket called `socketName` on this machine, for `net.Server.listen` and `net.connect`. */
export function localSocketAddress(socketName: string): string {
  return localSocketAddressFor(process.platform, os.tmpdir(), socketName);
}

/** The local socket called `socketName` on Node's name of an OS. macOS caps a socket's path at 104 bytes and its temporary folder takes about 50, so the name stays short. */
export function localSocketAddressFor(nodePlatformName: string, temporaryDirectory: string, socketName: string): string {
  return nodePlatformName === "win32" ? `\\\\.\\pipe\\${socketName}` : path.posix.join(temporaryDirectory, `${socketName}.sock`);
}
