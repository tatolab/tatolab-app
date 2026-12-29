// The package and sample catalog the module manager's Marketplace lists, one JSON file for each
// of streamlib's releases on get.tatolab.com, and one for the newest. An entry the app cannot read is left out and counted, so one bad entry never
// hides the rest; a catalog of another version is refused whole.

import type { PackageCatalogDownload, PackageCatalogEntry, PackageCatalogMachine, PackageCatalogMember, PackageCatalogReading } from "../shared/tatolab_backend_contract.js";
import {
  arrayOrEmpty,
  everyOneRead,
  isAJsonObject,
  jsonObject,
  optionalText,
  parseJsonOnTheWire,
  requiredText,
  type JsonObjectOnTheWire,
} from "./json_on_the_wire.js";
import { failedWith, succeeded, type Result } from "./result.js";

/** Where the newest release's catalog is served. */
export const PACKAGE_CATALOG_URL = "https://get.tatolab.com/catalog/v1.json";

/** Where the catalog of the modules released with runtime `runtimeRelease` is served. */
export function packageCatalogUrlOfTheRuntimeRelease(runtimeRelease: string): string {
  return `https://get.tatolab.com/catalog/releases/${runtimeRelease}.json`;
}

/** The catalog version this app reads. */
const PACKAGE_CATALOG_VERSION_READ = 1;

/** Fetches `url` over HTTPS and answers its body, refused in words for a failed request or a status other than 200. */
export type FetchTextOverHttps = (url: string) => Promise<Result<string, string>>;

/** What a download of bytes tells as it reads them, and watches to stop: the bytes read so far each time more arrive, with the length the server announced (`null` where it announced none). */
export interface BytesDownloadFollowing {
  readonly bytesRead: (bytesReadSoFar: number, bytesTotal: number | null) => void;
  /** Stops the download once aborted, which then answers refused. */
  readonly stopped: AbortSignal;
}

/**
 * Fetches `url` over HTTPS and answers its body's bytes, refused in words for a failed request, a status other than 200, a body over
 * `largestByteCount`, or a download `following` stopped; `following`, where given, is told the bytes as they are read.
 */
export type FetchBytesOverHttps = (url: string, largestByteCount: number, following: BytesDownloadFollowing | null) => Promise<Result<Buffer, string>>;

function packageCatalogMemberFrom(value: unknown): Result<PackageCatalogMember, string> {
  const member = jsonObject(value, "a catalog entry's node or comp");
  if (!member.ok) return member;
  const name = requiredText(member.value, "name");
  if (!name.ok) return name;
  const importPath = requiredText(member.value, "import_path");
  if (!importPath.ok) return importPath;
  const summary = optionalText(member.value, "summary");
  if (!summary.ok) return summary;
  return succeeded({ name: name.value, import_path: importPath.value, summary: summary.value ?? "" });
}

function membersFrom(entry: JsonObjectOnTheWire, key: "nodes" | "streams"): Result<PackageCatalogMember[], string> {
  const members = arrayOrEmpty(entry, key);
  return members.ok ? everyOneRead(members.value, packageCatalogMemberFrom) : members;
}

/** `download_url`, an `https:` URL of a `.zip`, and `download_sha256` together, `null` where the entry names neither, or why they do not read. */
function packageCatalogDownloadFrom(entry: JsonObjectOnTheWire): Result<PackageCatalogDownload | null, string> {
  const url = optionalText(entry, "download_url");
  if (!url.ok) return url;
  const sha256 = optionalText(entry, "download_sha256");
  if (!sha256.ok) return sha256;
  if (url.value === null && sha256.value === null) return succeeded(null);
  if (url.value === null || sha256.value === null) return failedWith("a catalog entry names one of `download_url` and `download_sha256` without the other");
  if (!url.value.startsWith("https://")) return failedWith(`a catalog entry's download_url ${url.value} is not an https: URL`);
  if (!/^[0-9a-f]{64}$/.test(sha256.value)) return failedWith(`a catalog entry's download_sha256 ${sha256.value} is not a SHA-256 in lowercase hex`);
  return succeeded({ url: url.value, sha256: sha256.value });
}

function packageCatalogMachineFrom(value: unknown): Result<PackageCatalogMachine, string> {
  const machine = jsonObject(value, "a catalog entry's platform");
  if (!machine.ok) return machine;
  const sysPlatform = requiredText(machine.value, "sys_platform");
  if (!sysPlatform.ok) return sysPlatform;
  const platformMachine = requiredText(machine.value, "platform_machine");
  if (!platformMachine.ok) return platformMachine;
  return succeeded({ sys_platform: sysPlatform.value, platform_machine: platformMachine.value });
}

/** `platforms`, each machine the entry's wheels install on, `null` where the entry names none, or why it does not read. */
function packageCatalogPlatformsFrom(entry: JsonObjectOnTheWire): Result<PackageCatalogMachine[] | null, string> {
  if (entry["platforms"] === undefined || entry["platforms"] === null) return succeeded(null);
  const platforms = arrayOrEmpty(entry, "platforms");
  return platforms.ok ? everyOneRead(platforms.value, packageCatalogMachineFrom) : platforms;
}

/** Whether a module whose wheels install on `platforms` brings anything on `thisMachine`. */
export function catalogPlatformsNameTheMachine(platforms: readonly PackageCatalogMachine[] | null, thisMachine: PackageCatalogMachine): boolean {
  return platforms === null || platforms.some((machine) => machine.sys_platform === thisMachine.sys_platform && machine.platform_machine === thisMachine.platform_machine);
}

/** One catalog entry as version 1 serves it, read on `thisMachine`, or why it does not read. */
export function packageCatalogEntryFrom(value: unknown, thisMachine: PackageCatalogMachine): Result<PackageCatalogEntry, string> {
  const entry = jsonObject(value, "a catalog entry");
  if (!entry.ok) return entry;
  const kind = requiredText(entry.value, "kind");
  if (!kind.ok) return kind;
  if (kind.value !== "package" && kind.value !== "sample") return failedWith(`a catalog entry's kind is "${kind.value}", neither "package" nor "sample"`);
  const texts: Record<"name" | "title" | "summary" | "version", string> = { name: "", title: "", summary: "", version: "" };
  for (const key of ["name", "title", "summary", "version"] as const) {
    const text = requiredText(entry.value, key);
    if (!text.ok) return text;
    texts[key] = text.value;
  }
  const nodes = membersFrom(entry.value, "nodes");
  if (!nodes.ok) return nodes;
  const comps = membersFrom(entry.value, "streams");
  if (!comps.ok) return comps;
  const homepageUrl = optionalText(entry.value, "homepage_url");
  if (!homepageUrl.ok) return homepageUrl;
  const download = packageCatalogDownloadFrom(entry.value);
  if (!download.ok) return download;
  const platforms = packageCatalogPlatformsFrom(entry.value);
  if (!platforms.ok) return platforms;
  const lowestRuntimeVersion = optionalText(entry.value, "lowest_runtime_version");
  if (!lowestRuntimeVersion.ok) return lowestRuntimeVersion;
  return succeeded({
    kind: kind.value,
    ...texts,
    download: download.value,
    nodes: nodes.value,
    streams: comps.value,
    homepage_url: homepageUrl.value,
    platforms: platforms.value,
    runs_on_this_machine: catalogPlatformsNameTheMachine(platforms.value, thisMachine),
    lowest_runtime_version: lowestRuntimeVersion.value,
    newer_runtime_it_needs: null,
  });
}

/** The release numbers of `version`, as `0.69.44` reads [0, 69, 44]; `null` for a version that is not dot-separated whole numbers. */
function releaseNumbersOf(version: string): number[] | null {
  return /^\d+(\.\d+)*$/.test(version) ? version.split(".").map(Number) : null;
}

/** Whether release `version` comes before release `other`; `false` where either is not a plain release number, since then neither can be told older. */
export function isAnOlderRelease(version: string, other: string): boolean {
  const numbers = releaseNumbersOf(version);
  const otherNumbers = releaseNumbersOf(other);
  if (numbers === null || otherNumbers === null) return false;
  for (let index = 0; index < Math.max(numbers.length, otherNumbers.length); index += 1) {
    const difference = (numbers[index] ?? 0) - (otherNumbers[index] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/** `catalog` with each entry's `newer_runtime_it_needs` named for the runtime of release `runtimeVersion`; as read where no runtime answered (`null`). */
export function packageCatalogForTheRuntime(catalog: PackageCatalogReading, runtimeVersion: string | null): PackageCatalogReading {
  if (catalog.kind === "not_read" || runtimeVersion === null) return catalog;
  return {
    ...catalog,
    entries: catalog.entries.map((entry) => ({
      ...entry,
      newer_runtime_it_needs: entry.lowest_runtime_version !== null && isAnOlderRelease(runtimeVersion, entry.lowest_runtime_version) ? entry.lowest_runtime_version : null,
    })),
  };
}

/** The catalog `catalogText`, served at `catalogUrl`, holds, read on `thisMachine`, each entry that does not read left out and counted, or why the catalog as a whole does not read. */
export function packageCatalogReadingFromTheCatalogText(catalogText: string, catalogUrl: string, thisMachine: PackageCatalogMachine): PackageCatalogReading {
  const parsed = parseJsonOnTheWire(catalogText);
  if (!parsed.ok) return { kind: "not_read", because: `The catalog at ${catalogUrl} is not JSON: ${parsed.failure}` };
  if (!isAJsonObject(parsed.value)) return { kind: "not_read", because: `The catalog at ${catalogUrl} is not a JSON object.` };
  const catalogVersion = parsed.value["catalog_version"];
  if (catalogVersion !== PACKAGE_CATALOG_VERSION_READ) {
    return { kind: "not_read", because: `The catalog at ${catalogUrl} is version ${JSON.stringify(catalogVersion) ?? "none"}; this Tato Studio reads version ${PACKAGE_CATALOG_VERSION_READ}. A newer Tato Studio may read it.` };
  }
  const entries = arrayOrEmpty(parsed.value, "entries");
  if (!entries.ok) return { kind: "not_read", because: `The catalog at ${catalogUrl} does not read: ${entries.failure}` };
  const readEntries: PackageCatalogEntry[] = [];
  let unreadableEntryCount = 0;
  for (const entryValue of entries.value) {
    const entry = packageCatalogEntryFrom(entryValue, thisMachine);
    if (entry.ok) readEntries.push(entry.value);
    else unreadableEntryCount += 1;
  }
  return { kind: "read", entries: readEntries, unreadable_entry_count: unreadableEntryCount };
}

/**
 * The catalog get.tatolab.com serves for the runtime of release `runtimeVersion`, or the newest release's where that one can't be fetched, as
 * for a release that has none, or no runtime names a release (`null`), fetched afresh each time it is asked for and read on `thisMachine`, or why it was not read.
 */
export async function readThePackageCatalog(fetchTextOverHttps: FetchTextOverHttps, runtimeVersion: string | null, thisMachine: PackageCatalogMachine): Promise<PackageCatalogReading> {
  if (runtimeVersion !== null && releaseNumbersOf(runtimeVersion) !== null) {
    const catalogUrlOfTheRelease = packageCatalogUrlOfTheRuntimeRelease(runtimeVersion);
    const catalogTextOfTheRelease = await fetchTextOverHttps(catalogUrlOfTheRelease);
    if (catalogTextOfTheRelease.ok) return packageCatalogReadingFromTheCatalogText(catalogTextOfTheRelease.value, catalogUrlOfTheRelease, thisMachine);
  }
  const catalogText = await fetchTextOverHttps(PACKAGE_CATALOG_URL);
  if (!catalogText.ok) return { kind: "not_read", because: `The catalog at ${PACKAGE_CATALOG_URL} could not be fetched: ${catalogText.failure}` };
  return packageCatalogReadingFromTheCatalogText(catalogText.value, PACKAGE_CATALOG_URL, thisMachine);
}
