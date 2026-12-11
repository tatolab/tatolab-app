// Whether a path on this machine lies inside a folder, and a path inside one as the runtime takes it,
// `/`-separated whatever the platform's separator. The check is by the paths' text: a name that only
// starts with two dots, as `..luts/`, is inside, and `..` or a path leading out through it is not.

import path from "node:path";

/** `relativePath`, as `path.relative` gives it, with `/` between its parts. */
export function slashSeparated(relativePath: string): string {
  return relativePath.split(path.sep).join("/");
}

/** Whether `fileSystemPath` lies inside `folder`, the folder itself not counting. */
export function isInsideTheFolder(fileSystemPath: string, folder: string): boolean {
  const relativePath = path.relative(folder, fileSystemPath);
  return relativePath !== "" && relativePath !== ".." && !relativePath.startsWith(`..${path.sep}`) && !path.isAbsolute(relativePath);
}
