import { mkdtemp, readdir, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { replaceFileWhole } from "./file_replaced_whole.js";
import { succeeded } from "./result.js";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fileSystem = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fileSystem, rename: vi.fn(fileSystem.rename) };
});

const temporaryFolders: string[] = [];

afterEach(async () => {
  vi.mocked(rename).mockClear();
  await Promise.all(temporaryFolders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })));
});

async function aTemporaryFolder(): Promise<string> {
  const folder = await mkdtemp(path.join(os.tmpdir(), "tl-app-replaced-whole-"));
  temporaryFolders.push(folder);
  return folder;
}

test("two writes of one file at once both succeed, the file holds one of them whole, and no partial file is left", async () => {
  const folder = await aTemporaryFolder();
  const recentProjects = path.join(folder, "recent-projects.json");

  const writes = await Promise.all([replaceFileWhole(recentProjects, '{"opened":"lobby"}'), replaceFileWhole(recentProjects, '{"opened":"night-show"}')]);

  expect(writes).toEqual([succeeded(undefined), succeeded(undefined)]);
  expect(['{"opened":"lobby"}', '{"opened":"night-show"}']).toContain(await readFile(recentProjects, "utf8"));
  expect(await readdir(folder)).toEqual(["recent-projects.json"]);
});

test("a write that fails leaves no partial file behind", async () => {
  const folder = await aTemporaryFolder();
  const aFolderInTheFilesPlace = path.join(folder, "settings.json");
  await replaceFileWhole(path.join(aFolderInTheFilesPlace, "inside.json"), "{}");

  const refused = await replaceFileWhole(aFolderInTheFilesPlace, "{}");

  expect(refused.ok).toBe(false);
  expect(await readdir(folder)).toEqual(["settings.json"]);
});

const renameRefusedWith = (code: string) => Object.assign(new Error(`${code}: rename refused`), { code });

test("a rename refused while another program holds the file open is tried again until it succeeds", async () => {
  const settings = path.join(await aTemporaryFolder(), "settings.json");
  vi.mocked(rename).mockRejectedValueOnce(renameRefusedWith("EPERM")).mockRejectedValueOnce(renameRefusedWith("EBUSY"));

  expect(await replaceFileWhole(settings, "{}")).toEqual(succeeded(undefined));

  expect(vi.mocked(rename)).toHaveBeenCalledTimes(3);
  expect(await readFile(settings, "utf8")).toBe("{}");
});

test("a rename refused for good is tried once", async () => {
  const settings = path.join(await aTemporaryFolder(), "settings.json");
  vi.mocked(rename).mockRejectedValueOnce(renameRefusedWith("ENOSPC"));

  expect((await replaceFileWhole(settings, "{}")).ok).toBe(false);

  expect(vi.mocked(rename)).toHaveBeenCalledTimes(1);
});
