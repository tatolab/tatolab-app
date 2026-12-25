// Reading and joining this computer's own paths in a window, which has no `node:path`. A path is a
// Windows one, separated by `\`, when it starts with a drive (`C:\`) or a share (`\\server\`);
// every other path is separated by `/`, and may hold a `\` in a name.

const WINDOWS_PATH_START = /^(?:[A-Za-z]:[\\/]|\\\\)/;

/** Whether `path` is absolute as Windows writes one, from a drive or a share. */
export function isAWindowsPath(path: string): boolean {
  return WINDOWS_PATH_START.test(path);
}

/** The names `path` goes through, its drive first on Windows, with no separators. */
export function namesInThePath(path: string): string[] {
  return path.split(isAWindowsPath(path) ? /[\\/]/ : "/").filter((name) => name !== "");
}

/** The last name of `path`: a file's own, or a folder's; `path` itself when it holds none, as `/`. */
export function lastNameOfThePath(path: string): string {
  return namesInThePath(path).at(-1) ?? path;
}

/** The absolute path of `pathInTheFolder`, separated by `/` as the runtime names a project's files, inside the absolute `folder`. */
export function pathInsideTheFolder(folder: string, pathInTheFolder: string): string {
  const pathWithNoSeparatorBefore = pathInTheFolder.replace(/^\/+/, "");
  if (!isAWindowsPath(folder)) return `${folder.replace(/\/+$/, "")}/${pathWithNoSeparatorBefore}`;
  return `${folder.replace(/[\\/]+$/, "")}\\${pathWithNoSeparatorBefore.replaceAll("/", "\\")}`;
}

/** The interpreter of the virtual environment the runtime keeps in `projectFolder`. */
export function projectVenvPythonOf(projectFolder: string): string {
  return pathInsideTheFolder(projectFolder, isAWindowsPath(projectFolder) ? ".venv/Scripts/python.exe" : ".venv/bin/python");
}

/** The absolute path `file` as a `file:` URI. */
export function fileUriOf(file: string): string {
  if (!isAWindowsPath(file)) return `file://${file.split("/").map(encodeURIComponent).join("/")}`;
  const nameParts = namesInThePath(file).map(encodeURIComponent).join("/");
  // A share's server is the URI's authority; a drive follows an empty one.
  return file.startsWith("\\\\") ? `file://${nameParts}` : `file:///${nameParts}`;
}

/** The absolute path a `file:` URI names, a Windows drive in upper case as Windows itself names it; `null` for any other URI. */
export function fileOfUri(uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  let afterTheScheme: string;
  try {
    afterTheScheme = decodeURIComponent(uri.slice("file://".length));
  } catch {
    return null;
  }
  const pathOnADrive = /^\/([A-Za-z]):(\/.*)?$/s.exec(afterTheScheme);
  if (pathOnADrive !== null) return `${(pathOnADrive[1] ?? "").toUpperCase()}:${(pathOnADrive[2] ?? "/").replaceAll("/", "\\")}`;
  return afterTheScheme.startsWith("/") ? afterTheScheme : `\\\\${afterTheScheme.replaceAll("/", "\\")}`;
}
