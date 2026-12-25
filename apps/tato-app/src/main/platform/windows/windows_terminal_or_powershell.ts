import { win32 as path } from "node:path";
import { failedWith, succeeded, type Result } from "../../result.js";
import { startADetachedProgram, type DetachedProgramStart } from "../start_a_detached_program.js";
import type { TerminalOpenedInAFolder } from "../terminal_opened_in_a_folder.js";

/** Where Windows keeps its own programs and this person's app aliases. */
export interface WindowsProgramFolders {
  /** `%SystemRoot%`, as `C:\Windows`. */
  systemRoot: string;
  /** `%LOCALAPPDATA%`. */
  localApplicationData: string;
}

/** The environment variable that hands PowerShell its folder, which no command line then has to quote. */
const FOLDER_POWERSHELL_OPENS_IN = "TATO_STUDIO_FOLDER_TO_OPEN";

/**
 * Windows Terminal where the person has it, else a PowerShell window. Each program is named by its
 * full path: Windows looks for a bare name in the folder a program is started in first, which here
 * is a project's own.
 */
export class WindowsTerminalOrPowershell implements TerminalOpenedInAFolder {
  private readonly windowsTerminal: string;
  private readonly commandPrompt: string;
  private readonly powershell: string;
  private readonly systemRoot: string;

  constructor(
    { systemRoot, localApplicationData }: WindowsProgramFolders,
    private readonly startDetachedProgram: DetachedProgramStart = startADetachedProgram,
  ) {
    this.systemRoot = systemRoot;
    this.windowsTerminal = path.join(localApplicationData, "Microsoft", "WindowsApps", "wt.exe");
    this.commandPrompt = path.join(systemRoot, "System32", "cmd.exe");
    this.powershell = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  }

  async openTerminalIn(folder: string): Promise<Result<void, string>> {
    // The folder is never written on a command line, where Windows Terminal ends a command at a `;`.
    const windowsTerminalStarted = await this.startDetachedProgram(this.windowsTerminal, folder, ["-d", "."]);
    if (windowsTerminalStarted.ok) return succeeded(undefined);
    // `start` gives PowerShell a console window of its own; started detached itself, it would have none.
    // The command prompt takes no share as its working folder, so PowerShell goes to the folder itself.
    const powershellStarted = await this.startDetachedProgram(
      this.commandPrompt,
      this.systemRoot,
      ["/d", "/c", "start", "", this.powershell, "-NoLogo", "-NoExit", "-Command", `Set-Location -LiteralPath $env:${FOLDER_POWERSHELL_OPENS_IN}`],
      { [FOLDER_POWERSHELL_OPENS_IN]: folder },
    );
    return powershellStarted.ok ? succeeded(undefined) : failedWith(`No terminal opened on ${folder}: ${powershellStarted.failure.description}`);
  }
}
