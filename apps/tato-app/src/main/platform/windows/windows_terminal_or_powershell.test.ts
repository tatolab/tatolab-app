import { expect, test } from "vitest";
import { failedWith, succeeded } from "../../result.js";
import { WindowsTerminalOrPowershell } from "./windows_terminal_or_powershell.js";

const WINDOWS_TERMINAL = "C:\\Users\\ada\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe";
const COMMAND_PROMPT = "C:\\Windows\\System32\\cmd.exe";
const PROJECT_FOLDER = "C:\\Users\\ada\\lights; left & right";

/** The terminal on a PC where only `programsThatStart` start, and each program it tried. */
function terminalWhere(programsThatStart: readonly string[]) {
  const starts: { programName: string; workingFolder: string; programArguments: readonly string[] | undefined; environmentAdded: Readonly<Record<string, string>> | undefined }[] = [];
  const terminal = new WindowsTerminalOrPowershell({ systemRoot: "C:\\Windows", localApplicationData: "C:\\Users\\ada\\AppData\\Local" }, async (programName, workingFolder, programArguments, environmentAdded) => {
    starts.push({ programName, workingFolder, programArguments, environmentAdded });
    return programsThatStart.includes(programName) ? succeeded(undefined) : failedWith({ errorCode: "ENOENT", description: `spawn ${programName} ENOENT` });
  });
  return { terminal, starts };
}

test("windows_terminal_opens_in_the_folder_which_no_command_line_names", async () => {
  const { terminal, starts } = terminalWhere([WINDOWS_TERMINAL, COMMAND_PROMPT]);
  expect(await terminal.openTerminalIn(PROJECT_FOLDER)).toEqual(succeeded(undefined));
  expect(starts).toEqual([{ programName: WINDOWS_TERMINAL, workingFolder: PROJECT_FOLDER, programArguments: ["-d", "."], environmentAdded: undefined }]);
});

test.each([PROJECT_FOLDER, "\\\\nas\\shows\\lens"])("without_windows_terminal_powershell_opens_in_a_console_window_of_its_own_and_goes_to_%s", async (folder) => {
  const { terminal, starts } = terminalWhere([COMMAND_PROMPT]);
  expect(await terminal.openTerminalIn(folder)).toEqual(succeeded(undefined));
  expect(starts.at(-1)).toEqual({
    programName: COMMAND_PROMPT,
    workingFolder: "C:\\Windows",
    programArguments: ["/d", "/c", "start", "", "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", "-NoLogo", "-NoExit", "-Command", "Set-Location -LiteralPath $env:TATO_STUDIO_FOLDER_TO_OPEN"],
    environmentAdded: { TATO_STUDIO_FOLDER_TO_OPEN: folder },
  });
});

test("when_neither_opens_the_refusal_names_the_folder_and_why", async () => {
  expect(await terminalWhere([]).terminal.openTerminalIn("D:\\lens")).toEqual(failedWith(`No terminal opened on D:\\lens: spawn ${COMMAND_PROMPT} ENOENT`));
});
