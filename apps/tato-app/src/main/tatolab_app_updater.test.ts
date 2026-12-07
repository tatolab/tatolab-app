import { expect, test, vi } from "vitest";
import { FakeSystemNotifications } from "./fake_system_notifications.js";
import type { TatolabAppUpdateChannel, TatolabAppUpdateState } from "../shared/tatolab_backend_contract.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";
import {
  APP_UPDATE_CHECK_INTERVAL_MS,
  TatolabAppUpdater,
  type TatolabAppUpdateFeedForThisBuild,
  type TatolabAppUpdateFeedInstallingInPlace,
  type TatolabAppUpdateFeedOpeningTheDownload,
  type TatolabAppUpdateNotifier,
  tatolabAppUpdateNotifierOver,
} from "./tatolab_app_updater.js";

/** A feed installing in place, offering what the test sets and recording each download and install. */
class FakeTatolabAppUpdateFeedInstallingInPlace implements TatolabAppUpdateFeedInstallingInPlace {
  readonly delivery = "install_and_relaunch";
  channelsFollowed: TatolabAppUpdateChannel[] = [];
  newerVersion: Result<string | null, string> = succeeded(null);
  downloading: Result<void, string> = succeeded(undefined);
  installing: Result<void, string> = succeeded(undefined);
  downloadProgressPercents: number[] = [];
  downloadCount = 0;
  installCount = 0;

  followTheChannel(channel: TatolabAppUpdateChannel): void {
    this.channelsFollowed.push(channel);
  }

  async findANewerVersion(): Promise<Result<string | null, string>> {
    return this.newerVersion;
  }

  async downloadTheNewerVersion(onDownloadProgress: (percent: number) => void): Promise<Result<void, string>> {
    this.downloadCount += 1;
    for (const percent of this.downloadProgressPercents) onDownloadProgress(percent);
    return this.downloading;
  }

  async installTheDownloadedVersionAndRelaunch(): Promise<Result<void, string>> {
    this.installCount += 1;
    return this.installing;
  }
}

/** A `.deb`'s feed, offering what the test sets and recording each download it opened. */
class FakeTatolabAppUpdateFeedOpeningTheDownload implements TatolabAppUpdateFeedOpeningTheDownload {
  readonly delivery = "open_the_download";
  newerVersion: Result<string | null, string> = succeeded(null);
  openCount = 0;
  readonly versionsOpened: string[] = [];
  private versionFound: string | null = null;

  followTheChannel(): void {}

  async findANewerVersion(): Promise<Result<string | null, string>> {
    if (this.newerVersion.ok) this.versionFound = this.newerVersion.value;
    return this.newerVersion;
  }

  async openTheNewerVersionsDownload(): Promise<Result<void, string>> {
    this.openCount += 1;
    if (this.versionFound !== null) this.versionsOpened.push(this.versionFound);
    return succeeded(undefined);
  }
}

/** The update channel as the updater holds it, starting on `channel`, remembering each choice unless `remembering` refuses. */
class FakeHeldUpdateChannel {
  remembering: Result<void, string> = succeeded(undefined);
  channelsRemembered: TatolabAppUpdateChannel[] = [];

  constructor(private channel: TatolabAppUpdateChannel) {}

  valueNow(): TatolabAppUpdateChannel {
    return this.channel;
  }

  async setAndRemember(channel: TatolabAppUpdateChannel): Promise<Result<void, string>> {
    this.channel = channel;
    this.channelsRemembered.push(channel);
    return this.remembering;
  }
}

function updaterOver(feedForThisBuild: TatolabAppUpdateFeedForThisBuild, updateChannel = new FakeHeldUpdateChannel("stable")) {
  const notifications: string[] = [];
  const versionsAnnouncedReady: string[] = [];
  const statesSeen: TatolabAppUpdateState[] = [];
  const notifier: TatolabAppUpdateNotifier = {
    notifyANewerVersionIsAvailable: (version) => notifications.push(`available ${version}`),
    notifyTheAppIsUpToDate: () => notifications.push("up to date"),
    notifyTheUpdateFailed: () => notifications.push("failed"),
  };
  const updater: TatolabAppUpdater = new TatolabAppUpdater(
    feedForThisBuild,
    updateChannel,
    notifier,
    (version) => versionsAnnouncedReady.push(version),
    () => statesSeen.push(updater.state()),
    createTatolabAppLog("error", () => {}),
  );
  return { updater, updateChannel, notifications, statesSeen, versionsAnnouncedReady };
}

function updaterOverAFeedInstallingInPlace() {
  const feed = new FakeTatolabAppUpdateFeedInstallingInPlace();
  return { feed, ...updaterOver({ kind: "offered", feed }) };
}

function updaterOverADebFeed() {
  const feed = new FakeTatolabAppUpdateFeedOpeningTheDownload();
  return { feed, ...updaterOver({ kind: "offered", feed }) };
}

test("an app that cannot update itself says why and checks nothing", async () => {
  const { updater, statesSeen } = updaterOver({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." });
  const repeatedIntervals: number[] = [];
  updater.startCheckingOnItsOwn((intervalMs) => repeatedIntervals.push(intervalMs));
  await updater.checkForUpdatesOnRequest("window");
  await updater.takeTheNewerVersion("window");
  expect(updater.state()).toEqual({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." });
  expect(repeatedIntervals).toEqual([]);
  expect(statesSeen).toEqual([]);
});

test("the app checks at launch and then once a day", () => {
  const { updater, statesSeen } = updaterOverAFeedInstallingInPlace();
  const repeatedIntervals: number[] = [];
  updater.startCheckingOnItsOwn((intervalMs) => repeatedIntervals.push(intervalMs));
  expect(statesSeen[0]).toEqual({ kind: "checking" });
  expect(repeatedIntervals).toEqual([APP_UPDATE_CHECK_INTERVAL_MS]);
});

test("a check on its own downloads a newer version in the background, and announces it ready once per version", async () => {
  const { updater, feed, notifications, statesSeen, versionsAnnouncedReady } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  feed.downloadProgressPercents = [0, 42, 42, 100];
  await updater.checkOnItsOwn();
  expect(statesSeen).toEqual([
    { kind: "checking" },
    { kind: "downloading", version: "0.47.0", percent: 0 },
    { kind: "downloading", version: "0.47.0", percent: 42 },
    { kind: "downloading", version: "0.47.0", percent: 100 },
    { kind: "ready_to_restart", version: "0.47.0" },
  ]);
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(feed.downloadCount).toBe(1);
  expect(feed.installCount).toBe(0);
  expect(versionsAnnouncedReady).toEqual(["0.47.0"]);
  feed.newerVersion = succeeded("0.48.0");
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.48.0" });
  expect(versionsAnnouncedReady).toEqual(["0.47.0", "0.48.0"]);
  expect(feed.installCount).toBe(0);
  expect(notifications).toEqual([]);
});

test("a background download that fails leaves the newer version available to download on request", async () => {
  const { updater, feed, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  feed.downloading = failedWith("net::ERR_CONNECTION_RESET");
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "available", version: "0.47.0", delivery: "install_and_relaunch" });
  expect(notifications).toEqual(["available 0.47.0"]);
  feed.downloading = succeeded(undefined);
  await updater.takeTheNewerVersion("window");
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(feed.downloadCount).toBe(2);
});

test("a check on its own with nothing newer reads up to date and notifies nobody", async () => {
  const { updater, notifications } = updaterOverAFeedInstallingInPlace();
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "up_to_date" });
  expect(notifications).toEqual([]);
});

test("a failed check on its own keeps a version already staged, and otherwise shows the updater's words", async () => {
  const { updater, feed, versionsAnnouncedReady } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = failedWith("net::ERR_INTERNET_DISCONNECTED");
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "failed", refusal: "net::ERR_INTERNET_DISCONNECTED" });
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = failedWith("net::ERR_INTERNET_DISCONNECTED");
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(versionsAnnouncedReady).toEqual(["0.47.0"]);
});

test("choosing Check for Updates… downloads a newer version and waits for Restart to Update, which installs it and relaunches", async () => {
  const { updater, feed, statesSeen, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(feed.installCount).toBe(0);
  expect(notifications).toEqual([]);
  await updater.takeTheNewerVersion("window");
  expect(feed.installCount).toBe(1);
  expect(statesSeen.at(-1)).toEqual({ kind: "installing", version: "0.47.0" });
});

test("the tray's updates item checks, then restarts into the version it staged", async () => {
  const { updater, feed, versionsAnnouncedReady } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.respondToTheTrayUpdatesItem();
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(versionsAnnouncedReady).toEqual(["0.47.0"]);
  await updater.respondToTheTrayUpdatesItem();
  expect(feed.installCount).toBe(1);
  expect(updater.state()).toEqual({ kind: "installing", version: "0.47.0" });
});

test("choosing Check for Updates… with nothing newer says Tato Studio is up to date, by notification only from the tray", async () => {
  const { updater, notifications } = updaterOverAFeedInstallingInPlace();
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "up_to_date" });
  expect(notifications).toEqual([]);
  await updater.checkForUpdatesOnRequest("tray");
  expect(notifications).toEqual(["up to date"]);
});

test("a failed update says why in the updater's own words, by notification only from the tray", async () => {
  const { updater, feed, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkForUpdatesOnRequest("window");
  feed.installing = failedWith("Could not get code signature for running application");
  await updater.takeTheNewerVersion("window");
  expect(updater.state()).toEqual({ kind: "failed", refusal: "Could not get code signature for running application" });
  expect(notifications).toEqual([]);
  feed.newerVersion = failedWith("HttpError: 404");
  await updater.checkForUpdatesOnRequest("tray");
  expect(notifications).toEqual(["failed"]);
});

test("Install Update in the update dialog installs the downloaded version and relaunches, as Restart to Update does", async () => {
  const { updater, feed, statesSeen } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  await updater.installTheVersionTheUpdateDialogNamed("0.47.0");
  expect(feed.installCount).toBe(1);
  expect(statesSeen.at(-1)).toEqual({ kind: "installing", version: "0.47.0" });
});

test("a dismissed update dialog installs nothing, and the next launch's updater announces the version again", async () => {
  const thisLaunch = updaterOverAFeedInstallingInPlace();
  thisLaunch.feed.newerVersion = succeeded("0.47.0");
  await thisLaunch.updater.checkOnItsOwn();
  await thisLaunch.updater.checkForUpdatesOnRequest("window");
  expect(thisLaunch.feed.installCount).toBe(0);
  expect(thisLaunch.updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(thisLaunch.versionsAnnouncedReady).toEqual(["0.47.0"]);
  const nextLaunch = updaterOverAFeedInstallingInPlace();
  nextLaunch.feed.newerVersion = succeeded("0.47.0");
  await nextLaunch.updater.checkOnItsOwn();
  expect(nextLaunch.versionsAnnouncedReady).toEqual(["0.47.0"]);
});

test("an install chosen in the update dialog that fails shows the updater's words in the window and notifies nobody", async () => {
  const { updater, feed, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  feed.installing = failedWith("Could not get code signature for running application");
  await updater.checkForUpdatesOnRequest("window");
  await updater.installTheVersionTheUpdateDialogNamed("0.47.0");
  expect(updater.state()).toEqual({ kind: "failed", refusal: "Could not get code signature for running application" });
  expect(notifications).toEqual([]);
});

test("Install Update chosen after Restart to Update already started installs once", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  await updater.takeTheNewerVersion("window");
  await updater.installTheVersionTheUpdateDialogNamed("0.47.0");
  expect(feed.installCount).toBe(1);
});

test("a .deb finds the newer version, and opens its download only when the person takes it", async () => {
  const { updater, feed, statesSeen, notifications } = updaterOverADebFeed();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  expect(statesSeen).toEqual([{ kind: "checking" }, { kind: "available", version: "0.47.0", delivery: "open_the_download" }]);
  expect(notifications).toEqual(["available 0.47.0"]);
  expect(feed.openCount).toBe(0);
  await updater.respondToTheTrayUpdatesItem();
  expect(feed.openCount).toBe(1);
  expect(updater.state()).toEqual({ kind: "available", version: "0.47.0", delivery: "open_the_download" });
});

test("a second choice while an update is under way does nothing", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  const firstChoice = updater.checkForUpdatesOnRequest("window");
  const secondChoice = updater.checkForUpdatesOnRequest("tray");
  const checkOnItsOwn = updater.checkOnItsOwn();
  await Promise.all([firstChoice, secondChoice, checkOnItsOwn]);
  expect(feed.downloadCount).toBe(1);
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
});

test("each update notification reads as plain sentences, and the update's own words stay out of it", () => {
  const systemNotifications = new FakeSystemNotifications();
  const notifier = tatolabAppUpdateNotifierOver(systemNotifications, () => {});

  notifier.notifyANewerVersionIsAvailable("0.56.0");
  notifier.notifyTheAppIsUpToDate();
  notifier.notifyTheUpdateFailed();

  expect(systemNotifications.notificationsShown).toEqual([
    { title: "Tato Studio 0.56.0 is available", body: "Click to open Settings and get it." },
    { title: "Tato Studio is up to date", body: "You have the newest version." },
    { title: "Tato Studio couldn't update", body: "Something went wrong while updating. Open Settings to see what happened and try again." },
  ]);
});

test("Install Update in a dialog for a version a newer download has since replaced installs nothing", async () => {
  const { updater, feed, versionsAnnouncedReady } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = succeeded("0.48.0");
  await updater.checkOnItsOwn();
  await updater.installTheVersionTheUpdateDialogNamed("0.47.0");
  expect(versionsAnnouncedReady).toEqual(["0.47.0", "0.48.0"]);
  expect(feed.installCount).toBe(0);
});

test("the feed reads the remembered channel from the start", () => {
  const feed = new FakeTatolabAppUpdateFeedInstallingInPlace();
  const { updater } = updaterOver({ kind: "offered", feed }, new FakeHeldUpdateChannel("nightly"));
  expect(feed.channelsFollowed).toEqual(["nightly"]);
  expect(updater.channelNow()).toBe("nightly");
});

test("choosing a channel remembers it, has the feed read it, and checks it at once, dropping a version staged from the channel before", async () => {
  const { updater, feed, updateChannel } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });

  feed.newerVersion = succeeded(null);
  expect(await updater.chooseTheChannel("dev")).toEqual(succeeded(undefined));
  expect(updateChannel.channelsRemembered).toEqual(["dev"]);
  expect(feed.channelsFollowed).toEqual(["stable", "dev"]);
  expect(updater.channelNow()).toBe("dev");
  await vi.waitFor(() => expect(updater.state()).toEqual({ kind: "up_to_date" }));
});

test("choosing the channel already chosen remembers nothing and checks nothing", async () => {
  const { updater, feed, updateChannel, statesSeen } = updaterOverAFeedInstallingInPlace();
  expect(await updater.chooseTheChannel("stable")).toEqual(succeeded(undefined));
  expect(updateChannel.channelsRemembered).toEqual([]);
  expect(feed.channelsFollowed).toEqual(["stable"]);
  expect(statesSeen).toEqual([]);
});

test("a channel chosen while the channel before is downloading drops that download and checks the chosen channel when it ends", async () => {
  const { updater, feed, versionsAnnouncedReady } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  let finishTheDownload: () => void = () => {};
  feed.downloadTheNewerVersion = () => new Promise((answer) => (finishTheDownload = () => answer(succeeded(undefined))));
  const checkOnItsOwn = updater.checkOnItsOwn();
  await vi.waitFor(() => expect(updater.state()).toEqual({ kind: "downloading", version: "0.47.0", percent: 0 }));

  feed.newerVersion = succeeded(null);
  await updater.chooseTheChannel("dev");
  expect(feed.channelsFollowed).toEqual(["stable", "dev"]);
  finishTheDownload();
  await checkOnItsOwn;
  expect(updater.state()).toEqual({ kind: "up_to_date" });
  expect(versionsAnnouncedReady).toEqual([]);
});

test("a channel chosen while the channel before is being checked checks the chosen channel instead", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  let answerTheCheck: (newerVersion: Result<string | null, string>) => void = () => {};
  feed.findANewerVersion = () => new Promise((answer) => (answerTheCheck = answer));
  const checkOnItsOwn = updater.checkOnItsOwn();
  await vi.waitFor(() => expect(updater.state()).toEqual({ kind: "checking" }));

  await updater.chooseTheChannel("nightly");
  feed.findANewerVersion = async () => succeeded(null);
  answerTheCheck(succeeded("0.47.0"));
  await checkOnItsOwn;
  expect(updater.state()).toEqual({ kind: "up_to_date" });
  expect(feed.downloadCount).toBe(0);
});

test("a channel that cannot be remembered still holds until the app quits and says why", async () => {
  const { updater, updateChannel } = updaterOverAFeedInstallingInPlace();
  updateChannel.remembering = failedWith("Tato Studio couldn't remember this, so it holds only until Tato Studio quits: disk full");
  expect(await updater.chooseTheChannel("dev")).toEqual(failedWith("Tato Studio couldn't remember this, so it holds only until Tato Studio quits: disk full"));
  expect(updater.channelNow()).toBe("dev");
});

test("an app that cannot update itself still remembers the channel chosen, and checks nothing", async () => {
  const { updater, updateChannel, statesSeen } = updaterOver({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." });
  expect(await updater.chooseTheChannel("nightly")).toEqual(succeeded(undefined));
  expect(updateChannel.channelsRemembered).toEqual(["nightly"]);
  expect(statesSeen).toEqual([]);
});

test("Restart to Update asks the feed first, and downloads and installs a version newer than the one staged in one choice", async () => {
  const { updater, feed, versionsAnnouncedReady, statesSeen } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = succeeded("0.48.0");
  await updater.takeTheNewerVersion("window");
  expect(feed.downloadCount).toBe(2);
  expect(feed.installCount).toBe(1);
  expect(statesSeen).toContainEqual({ kind: "downloading", version: "0.48.0", percent: 0 });
  expect(updater.state()).toEqual({ kind: "installing", version: "0.48.0" });
  expect(versionsAnnouncedReady).toEqual(["0.47.0"]);
});

test("Restart to Update installs the version staged when the feed still offers it, without downloading it again", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  await updater.takeTheNewerVersion("window");
  expect(feed.downloadCount).toBe(1);
  expect(feed.installCount).toBe(1);
  expect(updater.state()).toEqual({ kind: "installing", version: "0.47.0" });
});

test("Restart to Update installs the version staged when the check before it fails", async () => {
  const { updater, feed, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = failedWith("net::ERR_INTERNET_DISCONNECTED");
  await updater.respondToTheTrayUpdatesItem();
  expect(feed.installCount).toBe(1);
  expect(updater.state()).toEqual({ kind: "installing", version: "0.47.0" });
  expect(notifications).toEqual([]);
});

test("Restart to Update whose newer download fails installs nothing and says why", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = succeeded("0.48.0");
  feed.downloading = failedWith("HttpError: 503");
  await updater.takeTheNewerVersion("window");
  expect(feed.installCount).toBe(0);
  expect(updater.state()).toEqual({ kind: "failed", refusal: "HttpError: 503" });
});

test("a .deb taken after a newer version shipped asks the feed first and opens the newest download", async () => {
  const { updater, feed, notifications } = updaterOverADebFeed();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = succeeded("0.48.0");
  await updater.takeTheNewerVersion("tray");
  expect(feed.openCount).toBe(1);
  expect(feed.versionsOpened).toEqual(["0.48.0"]);
  expect(updater.state()).toEqual({ kind: "available", version: "0.48.0", delivery: "open_the_download" });
  expect(notifications).toEqual(["available 0.47.0"]);
});

test("a .deb taken while the feed cannot be read opens the download already found", async () => {
  const { updater, feed } = updaterOverADebFeed();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = failedWith("net::ERR_INTERNET_DISCONNECTED");
  await updater.takeTheNewerVersion("window");
  expect(feed.versionsOpened).toEqual(["0.47.0"]);
  expect(updater.state()).toEqual({ kind: "available", version: "0.47.0", delivery: "open_the_download" });
});

test("Check Again while a version is staged finds and stages a newer one", async () => {
  const { updater, feed } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = succeeded("0.48.0");
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.48.0" });
  expect(feed.installCount).toBe(0);
});

test("Check Again that fails keeps the version staged, says why, and the next check that succeeds drops the refusal", async () => {
  const { updater, feed, notifications } = updaterOverAFeedInstallingInPlace();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = failedWith("net::ERR_INTERNET_DISCONNECTED");
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0", last_check_refusal: "net::ERR_INTERNET_DISCONNECTED" });
  await updater.checkForUpdatesOnRequest("tray");
  expect(notifications).toEqual(["failed"]);
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "ready_to_restart", version: "0.47.0" });
  expect(feed.downloadCount).toBe(1);
});

test("Check Again that fails on a .deb keeps the download found", async () => {
  const { updater, feed } = updaterOverADebFeed();
  feed.newerVersion = succeeded("0.47.0");
  await updater.checkOnItsOwn();
  feed.newerVersion = failedWith("HttpError: 503");
  await updater.checkForUpdatesOnRequest("window");
  expect(updater.state()).toEqual({ kind: "available", version: "0.47.0", delivery: "open_the_download", last_check_refusal: "HttpError: 503" });
  await updater.takeTheNewerVersion("window");
  expect(feed.versionsOpened).toEqual(["0.47.0"]);
});
