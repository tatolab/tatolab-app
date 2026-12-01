// Decides what the release workflow ships: the streamlib release the app bundles, with its Linux
// runtime tarball on get.tatolab.com, and the app version it releases as. The app version is the
// bundled runtime's when that is newer than every app version shipped, and otherwise the last
// shipped app version's next patch, so every release is newer than the last and the updaters take it.
// It also says whether that release serves the control contract version of the streamlib commit the
// app's runtime client is pinned to; when it does not, the run builds and publishes nothing.
//
// Usage: node scripts/plan_tatolab_app_release.mjs [STREAMLIB_VERSION]
//   STREAMLIB_VERSION  the streamlib release to bundle; blank bundles the one get.tatolab.com
//                      serves as `latest`
//   GITHUB_OUTPUT      where the plan is written as step outputs; printed when unset
import { appendFile, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** The update feed's base, and the record the publish step writes there of the release it shipped. */
export const GET_TATOLAB_COM_URL = "https://get.tatolab.com";
export const PUBLISHED_RELEASE_RECORD_PATH = "app/tato-studio-release.json";

const STREAMLIB_CLIENT_CONTRACT_PATH = "sdk/tatolab-runtime-client/contract.json";
const STREAMLIB_RAW_FILES_URL = "https://raw.githubusercontent.com/tatolab/streamlib";
const RUNTIME_CLIENT_PIN_FILE_URL = new URL("../tatolab-runtime-client-pin.json", import.meta.url);

const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

/** `version` as [major, minor, patch], or `null` when it is not X.Y.Z. */
export function semverParts(version) {
  const match = SEMVER_PATTERN.exec(version);
  return match === null ? null : [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Negative, zero or positive as X.Y.Z `left` is older than, the same as, or newer than `right`. */
export function compareSemver(left, right) {
  const leftParts = semverParts(left);
  const rightParts = semverParts(right);
  if (leftParts === null || rightParts === null) throw new Error(`not X.Y.Z: ${leftParts === null ? left : right}`);
  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) return leftParts[index] - rightParts[index];
  }
  return 0;
}

/**
 * The plan for one run: `streamlibVersion` is the streamlib release to bundle, and `publishedAppVersion` the app
 * version the feed last shipped, or `null` when it has shipped nothing. The app always ships as the version of the
 * runtime it carries, so the two never read differently; a runtime the feed already shipped, or one older than it,
 * ships nothing, and a studio change merged since rides the next streamlib release.
 */
export function planTatolabAppRelease({ streamlibVersion, publishedAppVersion }) {
  if (semverParts(streamlibVersion) === null) throw new Error(`not X.Y.Z: ${streamlibVersion}`);
  if (publishedAppVersion === null || compareSemver(streamlibVersion, publishedAppVersion) > 0) {
    return { appVersion: streamlibVersion, shipsANewApp: true, notShippedBecause: null };
  }
  return {
    appVersion: streamlibVersion,
    shipsANewApp: false,
    notShippedBecause:
      `the feed already ships Tato Studio ${publishedAppVersion}, and an app ships only as the version of the runtime it carries, ` +
      `so one carrying streamlib ${streamlibVersion} would not be newer: this studio change ships with the next streamlib release`,
  };
}

/** A control contract's `info["x-contract-version"]`, refused when it names none. */
export function contractVersionOfTheContract(contract, source) {
  const contractVersion = contract?.info?.["x-contract-version"];
  if (!Number.isInteger(contractVersion)) throw new Error(`${source} names no x-contract-version under info`);
  return contractVersion;
}

function stepOutputLinesOf(outputs) {
  return Object.entries(outputs).map(([name, value]) => `${name}=${value}`);
}

function pinnedStreamlibCommitOf(pinFileText) {
  const pinnedStreamlibCommit = JSON.parse(pinFileText).streamlib_commit ?? "";
  if (!/^[0-9a-f]{40}$/.test(pinnedStreamlibCommit)) throw new Error(`the runtime client pin names no full streamlib commit: ${pinnedStreamlibCommit}`);
  return pinnedStreamlibCommit;
}

// A streamlib release from before the client package carried its contract answers 404.
async function contractVersionOfStreamlibAt(fetchContract, ref) {
  const contractUrl = `${STREAMLIB_RAW_FILES_URL}/${ref}/${STREAMLIB_CLIENT_CONTRACT_PATH}`;
  const contractResponse = await fetchContract(contractUrl, { cache: "no-store" });
  if (contractResponse.status === 404) return null;
  if (!contractResponse.ok) throw new Error(`${contractUrl} answered ${contractResponse.status}`);
  return contractVersionOfTheContract(await contractResponse.json(), contractUrl);
}

/**
 * The step output lines naming the pinned streamlib commit and whether streamlib `streamlibTag` serves its control
 * contract version, with the warning that skips the run when it does not.
 */
export async function planTheContractVersion({ fetchContract, pinFileText, streamlibTag }) {
  const pinnedStreamlibCommit = pinnedStreamlibCommitOf(pinFileText);
  const pinnedContractVersion = await contractVersionOfStreamlibAt(fetchContract, pinnedStreamlibCommit);
  if (pinnedContractVersion === null) {
    throw new Error(`streamlib ${pinnedStreamlibCommit}, which the app's runtime client is pinned to, carries no ${STREAMLIB_CLIENT_CONTRACT_PATH}`);
  }
  const releaseContractVersion = await contractVersionOfStreamlibAt(fetchContract, `refs/tags/${streamlibTag}`);
  const releaseServes =
    releaseContractVersion === null
      ? `streamlib ${streamlibTag} carries no ${STREAMLIB_CLIENT_CONTRACT_PATH}, so states no control contract version`
      : `streamlib ${streamlibTag} serves control contract version ${releaseContractVersion}`;
  const warning =
    releaseContractVersion === pinnedContractVersion
      ? null
      : `${releaseServes}; the app's runtime client is pinned to streamlib ${pinnedStreamlibCommit}, which serves version ` +
        `${pinnedContractVersion}: nothing is built or published until the pin and the streamlib release serve the same contract version`;
  return {
    outputLines: stepOutputLinesOf({
      pinned_streamlib_commit: pinnedStreamlibCommit,
      streamlib_release_serves_the_pinned_contract_version: warning === null,
    }),
    warning,
  };
}

/** The `version:` line of an electron-updater manifest, or `null`. */
export function versionOfTheUpdateManifest(manifestText) {
  const match = /^version: *(\S+)$/m.exec(manifestText);
  return match === null ? null : match[1];
}

async function fetchOrNull(url, init) {
  const response = await fetch(url, init);
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

async function streamlibVersionServedAsLatest() {
  const latestResponse = await fetch(`${GET_TATOLAB_COM_URL}/latest`, { cache: "no-store" });
  if (!latestResponse.ok) throw new Error(`${GET_TATOLAB_COM_URL}/latest answered ${latestResponse.status}`);
  return (await latestResponse.text()).trim();
}

async function streamlibReleaseWithItsLinuxRuntime(version) {
  if (semverParts(version) === null) throw new Error(`not an X.Y.Z streamlib version: ${version}`);
  const linuxRuntimeTarballUrl = `${GET_TATOLAB_COM_URL}/releases/${version}/tatolab-runtime-${version}-x86_64-linux.tar.gz`;
  const tarballResponse = await fetch(linuxRuntimeTarballUrl, { method: "HEAD" });
  if (!tarballResponse.ok) throw new Error(`${linuxRuntimeTarballUrl} answered ${tarballResponse.status}`);
  return { tag: `v${version}`, version, linuxRuntimeTarballUrl };
}

async function lastPublishedAppVersion() {
  const recordResponse = await fetchOrNull(`${GET_TATOLAB_COM_URL}/${PUBLISHED_RELEASE_RECORD_PATH}`, { cache: "no-store" });
  if (recordResponse !== null) return (await recordResponse.json()).app_version;
  const manifestResponse = await fetchOrNull(`${GET_TATOLAB_COM_URL}/app/latest-mac.yml`, { cache: "no-store" });
  return manifestResponse === null ? null : versionOfTheUpdateManifest(await manifestResponse.text());
}

async function main() {
  const requestedStreamlibVersion = (process.argv[2] ?? "").trim();
  const streamlibRelease = await streamlibReleaseWithItsLinuxRuntime(
    requestedStreamlibVersion === "" ? await streamlibVersionServedAsLatest() : requestedStreamlibVersion,
  );
  const plan = planTatolabAppRelease({ streamlibVersion: streamlibRelease.version, publishedAppVersion: await lastPublishedAppVersion() });
  const contractVersionPlan = await planTheContractVersion({
    fetchContract: fetch,
    pinFileText: await readFile(RUNTIME_CLIENT_PIN_FILE_URL, "utf8"),
    streamlibTag: streamlibRelease.tag,
  });
  if (contractVersionPlan.warning !== null) process.stdout.write(`::warning::${contractVersionPlan.warning}\n`);
  if (plan.notShippedBecause !== null) process.stdout.write(`::warning::${plan.notShippedBecause}\n`);
  const releaseOutputLines = stepOutputLinesOf({
    app_version: plan.appVersion,
    ships_a_new_app: plan.shipsANewApp,
    streamlib_tag: streamlibRelease.tag,
    streamlib_version: streamlibRelease.version,
    linux_runtime_tarball_url: streamlibRelease.linuxRuntimeTarballUrl,
  });
  const outputLines = `${[...releaseOutputLines, ...contractVersionPlan.outputLines].join("\n")}\n`;
  process.stdout.write(outputLines);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, outputLines);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
