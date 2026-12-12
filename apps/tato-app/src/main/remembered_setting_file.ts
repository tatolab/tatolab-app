// A setting the app remembers between launches: one JSON file in the app's config directory with
// one key, read as the setting's default when the file is absent or unreadable. The project-failure
// notifications, Developer mode, the X11 warning's dialog having been shown and the update channel
// are four.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { replaceFileWhole } from "./file_replaced_whole.js";
import { isAMissingFileFailure } from "./file_system_entries_on_this_machine.js";
import { isAJsonObject, requiredText, requiredTrueOrFalse, type JsonObjectOnTheWire } from "./json_on_the_wire.js";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "./result.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";
import { TATOLAB_APP_UPDATE_CHANNELS, type TatolabAppUpdateChannel } from "../shared/tatolab_backend_contract.js";

/** The file the project-failure notifications switch is remembered in, inside the app's config directory. */
export const COMP_FAILURE_NOTIFICATIONS_PREFERENCE_FILE_NAME = "project-failure-notifications.json";

/** The file Developer mode is remembered in, inside the app's config directory. */
export const DEVELOPER_MODE_PREFERENCE_FILE_NAME = "developer-mode.json";

/** The file that remembers the X11 warning's dialog was shown, inside the app's config directory. */
export const X11_WARNING_DIALOG_SHOWN_FILE_NAME = "x11-warning-dialog-shown.json";

/** The file the update channel is remembered in, inside the app's config directory. */
export const APP_UPDATE_CHANNEL_PREFERENCE_FILE_NAME = "app-update-channel.json";

/** One remembered setting: its file, its key, how its value reads from the file, what it reads when nothing was remembered, and its name in the app's log. */
interface RememberedSettingSpecification<Value> {
  fileName: string;
  key: string;
  readValue: (jsonObject: JsonObjectOnTheWire, key: string) => Result<Value, string>;
  valueWhenNotRemembered: Value;
  settingNameInTheLog: string;
}

const PROJECT_FAILURE_NOTIFICATIONS_SWITCH: RememberedSettingSpecification<boolean> = {
  readValue: requiredTrueOrFalse,
  fileName: COMP_FAILURE_NOTIFICATIONS_PREFERENCE_FILE_NAME,
  key: "notify_when_a_comp_fails",
  valueWhenNotRemembered: true,
  settingNameInTheLog: "the project-failure notifications preference",
};

const DEVELOPER_MODE_SWITCH: RememberedSettingSpecification<boolean> = {
  readValue: requiredTrueOrFalse,
  fileName: DEVELOPER_MODE_PREFERENCE_FILE_NAME,
  key: "developer_mode",
  valueWhenNotRemembered: false,
  settingNameInTheLog: "the Developer mode preference",
};

const X11_WARNING_DIALOG_SHOWN_SWITCH: RememberedSettingSpecification<boolean> = {
  readValue: requiredTrueOrFalse,
  fileName: X11_WARNING_DIALOG_SHOWN_FILE_NAME,
  key: "x11_warning_dialog_shown",
  valueWhenNotRemembered: false,
  settingNameInTheLog: "whether the X11 warning's dialog was shown",
};

const APP_UPDATE_CHANNEL_SETTING: RememberedSettingSpecification<TatolabAppUpdateChannel> = {
  fileName: APP_UPDATE_CHANNEL_PREFERENCE_FILE_NAME,
  key: "update_channel",
  readValue: requiredUpdateChannel,
  valueWhenNotRemembered: "stable",
  settingNameInTheLog: "the update channel",
};

/** Reads and writes one remembered setting at one path. */
export class RememberedSettingFile<Value> {
  private constructor(
    private readonly preferenceFilePath: string,
    private readonly rememberedSetting: RememberedSettingSpecification<Value>,
    private readonly tatolabAppLog: TatolabAppLog,
  ) {}

  /** Whether a project failing shows a notification, remembered inside `appConfigDirectory`; on when nothing was remembered. */
  static projectFailureNotificationsInAppConfigDirectory(appConfigDirectory: string, tatolabAppLog: TatolabAppLog): RememberedSettingFile<boolean> {
    return RememberedSettingFile.inAppConfigDirectory(PROJECT_FAILURE_NOTIFICATIONS_SWITCH, appConfigDirectory, tatolabAppLog);
  }

  /** Whether Developer mode is on, remembered inside `appConfigDirectory`; off when nothing was remembered. */
  static developerModeInAppConfigDirectory(appConfigDirectory: string, tatolabAppLog: TatolabAppLog): RememberedSettingFile<boolean> {
    return RememberedSettingFile.inAppConfigDirectory(DEVELOPER_MODE_SWITCH, appConfigDirectory, tatolabAppLog);
  }

  /** Whether the X11 warning's dialog was shown on this machine, remembered inside `appConfigDirectory`; not shown when nothing was remembered. */
  static x11WarningDialogShownInAppConfigDirectory(appConfigDirectory: string, tatolabAppLog: TatolabAppLog): RememberedSettingFile<boolean> {
    return RememberedSettingFile.inAppConfigDirectory(X11_WARNING_DIALOG_SHOWN_SWITCH, appConfigDirectory, tatolabAppLog);
  }

  /** The release channel the app updates from, remembered inside `appConfigDirectory`; stable when nothing was remembered. */
  static appUpdateChannelInAppConfigDirectory(appConfigDirectory: string, tatolabAppLog: TatolabAppLog): RememberedSettingFile<TatolabAppUpdateChannel> {
    return RememberedSettingFile.inAppConfigDirectory(APP_UPDATE_CHANNEL_SETTING, appConfigDirectory, tatolabAppLog);
  }

  private static inAppConfigDirectory<Value>(
    rememberedSetting: RememberedSettingSpecification<Value>,
    appConfigDirectory: string,
    tatolabAppLog: TatolabAppLog,
  ): RememberedSettingFile<Value> {
    return new RememberedSettingFile(path.join(appConfigDirectory, rememberedSetting.fileName), rememberedSetting, tatolabAppLog);
  }

  /** The remembered setting; its default when nothing was remembered or the file cannot be read. */
  async loadRememberedSetting(): Promise<Value> {
    const { valueWhenNotRemembered, settingNameInTheLog } = this.rememberedSetting;
    const valueWhenNotRememberedWords = valueWhenNotRememberedInWords(valueWhenNotRemembered);
    let contents: string;
    try {
      contents = await readFile(this.preferenceFilePath, "utf8");
    } catch (readFailure) {
      if (isAMissingFileFailure(readFailure)) return valueWhenNotRemembered;
      this.tatolabAppLog.warn(`${settingNameInTheLog} could not be read; treating it as ${valueWhenNotRememberedWords}`, {
        path: this.preferenceFilePath,
        failure: describeCaughtFailure(readFailure),
      });
      return valueWhenNotRemembered;
    }
    const remembered = rememberedSettingFrom(contents, this.rememberedSetting);
    if (!remembered.ok) {
      this.tatolabAppLog.warn(`${settingNameInTheLog} is malformed; treating it as ${valueWhenNotRememberedWords}`, {
        path: this.preferenceFilePath,
        failure: remembered.failure,
      });
      return valueWhenNotRemembered;
    }
    return remembered.value;
  }

  /** Remember the setting, replacing the file whole so a crash never leaves half of it; a failure is logged and returned. */
  async saveRememberedSetting(value: Value): Promise<Result<void, string>> {
    const saved = await replaceFileWhole(this.preferenceFilePath, JSON.stringify({ [this.rememberedSetting.key]: value }, null, 2));
    if (!saved.ok) this.tatolabAppLog.warn(`${this.rememberedSetting.settingNameInTheLog} could not be remembered`, { path: this.preferenceFilePath, failure: saved.failure });
    return saved;
  }
}

/** A remembered setting as it holds now: a choice holds until the app quits even when it could not be remembered. */
export class HeldRememberedSetting<Value> {
  /** Saves run one after another, since every save replaces the file through the same partial path. */
  private latestSave: Promise<Result<void, string>> = Promise.resolve(succeeded(undefined));

  private constructor(
    private heldValue: Value,
    private readonly rememberedSettingFile: RememberedSettingFile<Value>,
  ) {}

  /** The setting as `rememberedSettingFile` remembers it. */
  static async load<Value>(rememberedSettingFile: RememberedSettingFile<Value>): Promise<HeldRememberedSetting<Value>> {
    return new HeldRememberedSetting(await rememberedSettingFile.loadRememberedSetting(), rememberedSettingFile);
  }

  /** The setting's value now. */
  valueNow(): Value {
    return this.heldValue;
  }

  /** Set the setting and remember it; refused in words when it could not be remembered, though it holds until the app quits. */
  async setAndRemember(value: Value): Promise<Result<void, string>> {
    this.heldValue = value;
    const remembered = this.latestSave.then(() => this.rememberedSettingFile.saveRememberedSetting(value));
    this.latestSave = remembered;
    const rememberedResult = await remembered;
    if (rememberedResult.ok) return rememberedResult;
    return failedWith(`Tato Studio couldn't remember this, so it holds only until Tato Studio quits: ${rememberedResult.failure}`);
  }
}

function rememberedSettingFrom<Value>(contents: string, rememberedSetting: RememberedSettingSpecification<Value>): Result<Value, string> {
  let parsedContents: unknown;
  try {
    parsedContents = JSON.parse(contents);
  } catch (parseFailure) {
    return failedWith(describeCaughtFailure(parseFailure));
  }
  return isAJsonObject(parsedContents) ? rememberedSetting.readValue(parsedContents, rememberedSetting.key) : failedWith(`missing field \`${rememberedSetting.key}\``);
}

function requiredUpdateChannel(jsonObject: JsonObjectOnTheWire, key: string): Result<TatolabAppUpdateChannel, string> {
  const channel = requiredText(jsonObject, key);
  if (!channel.ok) return channel;
  const knownChannel = TATOLAB_APP_UPDATE_CHANNELS.find((updateChannel) => updateChannel === channel.value);
  return knownChannel === undefined ? failedWith(`\`${key}\` names no update channel: \`${channel.value}\``) : succeeded(knownChannel);
}

function valueWhenNotRememberedInWords(value: unknown): string {
  if (value === true) return "on";
  if (value === false) return "off";
  return String(value);
}
