import { expect, test } from "vitest";
import { failedWith, succeeded } from "../../result.js";
import { WindowsTerminalOrPowershell } from "./windows_terminal_or_powershell.js";

const WINDOWS_TERMINAL = "C:\\Users\\ada\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe";
const COMMAND_PROMPT = "C:\\Windows\\System32\\cmd.exe";
const PROJECT_FOLDER = "C:\\Users\\ada\\lights; left & right";

/** The terminal on a PC where only `programsThatStart` start, and each program it tried. */
function terminalWhere(programsThatStart: readonly string[]) {
  const starts: { programName: string; workingFolder: string; programArguments: readonly string[] | undefined }[] = [];
  const terminal = new WindowsTerminalOrPowershell({ systemRoot: "C:\\Windows", localApplicationData: "C:\\Users\\ada\\AppData\\Local" }, async (programName, workingFolder, programArguments) => {
    starts.push({ programName, workingFolder, programArguments });
    return programsThatStart.includes(programName) ? succeeded(undefined) : failedWith({ errorCode: "ENOENT", description: `spawn ${programName} ENOENT` });
  });
  return { terminal, starts };
}

test("windows_terminal_opens_in_the_folder_which_no_command_line_names", async () => {
  const { terminal, starts } = terminalWhere([WINDOWS_TERMINAL, COMMAND_PROMPT]);
  expect(await terminal.openTerminalIn(PROJECT_FOLDER)).toEqual(succeeded(undefined));
  expect(starts).toEqual([{ programName: WINDOWS_TERMINAL, workingFolder: PROJECT_FOLDER, programArguments: ["-d", "."] }]);
});

test("without_windows_terminal_powershell_opens_in_a_console_window_of_its_own", async () => {
  const { terminal, starts } = terminalWhere([COMMAND_PROMPT]);
  expect(await terminal.openTerminalIn(PROJECT_FOLDER)).toEqual(succeeded(undefined));
  expect(starts.at(-1)).toEqual({
    programName: COMMAND_PROMPT,
    workingFolder: PROJECT_FOLDER,
    programArguments: ["/d", "/c", "start", "", "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", "-NoLogo"],
  });
});

test("when_neither_opens_the_refusal_names_the_folder_and_why", async () => {
  expect(await terminalWhere([]).terminal.openTerminalIn("D:\\lens")).toEqual(failedWith(`No terminal opened on D:\\lens: spawn ${COMMAND_PROMPT} ENOENT`));
});
