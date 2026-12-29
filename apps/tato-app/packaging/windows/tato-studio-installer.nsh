; What the installer and its uninstaller do beside electron-builder's own steps: close a running Tato
; Studio with its runtime, and put the `tatolab` command on the person's Path and Tato Studio Camera among their cameras.

!include "FileFunc.nsh"
!include "LogicLib.nsh"

; Outside the install folder: an update ends every program running from that folder, and an agent's
; `tatolab mcp` runs for as long as the agent does.
!define COMMAND_LINE_TOOL_FOLDER "$LOCALAPPDATA\tato-studio\bin"
!define POWERSHELL "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe"

!macro SetEnvironmentVariableForThePrograms NAME VALUE
  System::Call 'kernel32::SetEnvironmentVariable(t "${NAME}", t "${VALUE}")'
!macroend

; Sets ANSWER to "yes" while a program of the installed app runs: Windows opens no running program for writing.
!macro IsTatoStudioRunning ANSWER
  StrCpy ${ANSWER} "no"
  ClearErrors
  ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    FileOpen $R9 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" a
    ${If} ${Errors}
      StrCpy ${ANSWER} "yes"
    ${Else}
      FileClose $R9
    ${EndIf}
  ${EndIf}
  FindFirst $R8 $R7 "$INSTDIR\resources\tatolab-runtime\bin\*.exe"
  ${DoWhile} $R7 != ""
    ClearErrors
    FileOpen $R9 "$INSTDIR\resources\tatolab-runtime\bin\$R7" a
    ${If} ${Errors}
      StrCpy ${ANSWER} "yes"
    ${Else}
      FileClose $R9
    ${EndIf}
    FindNext $R8 $R7
  ${Loop}
  FindClose $R8
  ClearErrors
!macroend

; Waits up to SECONDS for the installed app's programs to end, and sets ANSWER as IsTatoStudioRunning does.
!macro WaitForTatoStudioToEnd SECONDS ANSWER
  StrCpy $R6 0
  ${Do}
    !insertmacro IsTatoStudioRunning ${ANSWER}
    ${If} ${ANSWER} == "no"
    ${OrIf} $R6 >= ${SECONDS}
      ${ExitDo}
    ${EndIf}
    Sleep 1000
    IntOp $R6 $R6 + 1
  ${Loop}
!macroend

!macro customCheckAppRunning
  !insertmacro IsTatoStudioRunning $R5
  ${If} $R5 == "yes"
    ${IfNot} ${isUpdated}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "Tato Studio is running. Choose OK to quit it, which stops its runtime and your projects, and continue." /SD IDOK IDOK +2
      Quit
    ${EndIf}
    ; The app quits as it does from its tray, its runtime stopping each project first.
    Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --quit-the-running-app'
    !insertmacro WaitForTatoStudioToEnd 60 $R5
    ${If} $R5 == "yes"
      ; This installer is a 32-bit program, and so is the PowerShell it starts, whose Get-Process reads no 64-bit program's path.
      !insertmacro SetEnvironmentVariableForThePrograms "TATO_STUDIO_INSTALL_FOLDER" "$INSTDIR\"
      nsExec::Exec `"${POWERSHELL}" -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$env:TATO_STUDIO_INSTALL_FOLDER, 'OrdinalIgnoreCase') } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force }"`
      Pop $R4
      !insertmacro WaitForTatoStudioToEnd 10 $R5
    ${EndIf}
    ${If} $R5 == "yes"
      MessageBox MB_OK|MB_ICONSTOP "Tato Studio is still running. Quit it from its tray icon, then run this again." /SD IDOK
      SetErrorLevel 1
      Quit
    ${EndIf}
  ${EndIf}
!macroend

; Runs CHANGE, which works out $changed from $path, the person's own Path with each %NAME% as it is written, and
; $folders, its entries but the command's; writes $changed where it differs, and sets ANSWER to 0 once that is done.
!macro ChangeThePersonsPath CHANGE ANSWER
  !insertmacro SetEnvironmentVariableForThePrograms "TATOLAB_COMMAND_FOLDER" "${COMMAND_LINE_TOOL_FOLDER}"
  nsExec::Exec `"${POWERSHELL}" -NoProfile -NonInteractive -Command "$$ErrorActionPreference = 'Stop'; $$command = $$env:TATOLAB_COMMAND_FOLDER; $$key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment'); $$path = [string]$$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames'); $$kind = 'ExpandString'; if ($$key.GetValueNames() -contains 'Path') { $$kind = $$key.GetValueKind('Path') }; $$all = @($$path.Split(';')); $$folders = @($$all | Where-Object { $$_.TrimEnd('\') -ne $$command }); ${CHANGE}; if ($$changed -ne $$path) { $$key.SetValue('Path', $$changed, $$kind) }"`
  Pop ${ANSWER}
  ; Tells Explorer, so a terminal opened from here on has the new Path.
  SendMessage ${HWND_BROADCAST} ${WM_SETTINGCHANGE} 0 "STR:Environment" /TIMEOUT=5000
!macroend

!macro customInstall
  ; electron-builder keeps a copy of the whole installer for updates that download only what changed, which Tato Studio's do not.
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}\.."

  CreateDirectory "${COMMAND_LINE_TOOL_FOLDER}"
  Delete "${COMMAND_LINE_TOOL_FOLDER}\tatolab-replaced-*.exe"
  ClearErrors
  ${If} ${FileExists} "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe"
    ; A running program's file cannot be written over or deleted, but it can be renamed.
    System::Call 'kernel32::GetTickCount()i.R4'
    Rename "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe" "${COMMAND_LINE_TOOL_FOLDER}\tatolab-replaced-$R4.exe"
    ClearErrors
  ${EndIf}
  CopyFiles /SILENT "$INSTDIR\resources\tatolab-runtime\bin\tatolab.exe" "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe"
  ${If} ${Errors}
    Rename "${COMMAND_LINE_TOOL_FOLDER}\tatolab-replaced-$R4.exe" "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe"
    MessageBox MB_OK|MB_ICONEXCLAMATION "Tato Studio is installed, but the tatolab command could not be put in ${COMMAND_LINE_TOOL_FOLDER}." /SD IDOK
  ${Else}
    Delete "${COMMAND_LINE_TOOL_FOLDER}\tatolab-replaced-$R4.exe"
    ; Tato Studio Camera, laid beside the command as in the runtime it carries, for the command to register.
    RMDir /r "$LOCALAPPDATA\tato-studio\lib"
    CreateDirectory "$LOCALAPPDATA\tato-studio\lib\tatolab"
    CopyFiles /SILENT "$INSTDIR\resources\tatolab-runtime\lib\tatolab\virtual-camera" "$LOCALAPPDATA\tato-studio\lib\tatolab"
    nsExec::Exec '"${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe" enable-virtual-camera'
    Pop $R4
    ${If} $R4 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "Tato Studio is installed, but Tato Studio Camera could not be. To try again, run this in a terminal: tatolab enable-virtual-camera" /SD IDOK
    ${EndIf}
    ; Left where the person has it when it is listed already.
    !insertmacro ChangeThePersonsPath "$$changed = $$path; if ($$all.Count -eq $$folders.Count) { $$changed = ($$path.TrimEnd(';') + ';' + $$command).TrimStart(';') }" $R4
    ${If} $R4 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "Tato Studio is installed, but the tatolab command could not be added to your Path. To type tatolab in any terminal, add this folder to it: ${COMMAND_LINE_TOOL_FOLDER}" /SD IDOK
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

; Takes Tato Studio Camera off the person's cameras. A program that has it open keeps its files in use, so the person
; is asked to close it, unless the uninstaller was started with /S: electron-builder runs every uninstall silently.
!macro RemoveTatoStudioCamera
  ${Do}
    nsExec::Exec '"${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe" enable-virtual-camera --remove'
    Pop $R4
    ${If} $R4 == 0
    ${AndIfNot} ${FileExists} "$LOCALAPPDATA\Tatolab\virtual-camera\*.*"
      ${ExitDo}
    ${EndIf}
    ${GetParameters} $R9
    ClearErrors
    ${GetOptions} $R9 "/S" $R8
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    ${If} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Tato Studio Camera could not be removed completely. Close every program that has used a camera, such as your browser or a call, then choose Retry. Cancel leaves it and uninstalls the rest." IDCANCEL`
      ${ExitDo}
    ${EndIf}
  ${Loop}
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    ; The one camera serves the runtime installed without Tato Studio as well, which keeps it where it can remove it.
    ${IfNot} ${FileExists} "$LOCALAPPDATA\Programs\Tatolab\current\lib\tatolab\virtual-camera\x64\*.dll"
    ${AndIf} ${FileExists} "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe"
      !insertmacro RemoveTatoStudioCamera
    ${EndIf}
    RMDir /r "$LOCALAPPDATA\tato-studio\lib"
    Delete "${COMMAND_LINE_TOOL_FOLDER}\tatolab-replaced-*.exe"
    Delete "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe"
    ; One an agent is still running cannot be deleted, but it can be moved out of the way.
    System::Call 'kernel32::GetTickCount()i.R4'
    Rename "${COMMAND_LINE_TOOL_FOLDER}\tatolab.exe" "$TEMP\tatolab-replaced-$R4.exe"
    RMDir "${COMMAND_LINE_TOOL_FOLDER}"
    RMDir "$LOCALAPPDATA\tato-studio"
    !insertmacro ChangeThePersonsPath "$$changed = $$folders -join ';'" $R4
    ; "Open Tato Studio at login", which Electron keeps under the app's identifier.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
    RMDir /r "$LOCALAPPDATA\tatolab-app-updater"
    ClearErrors
  ${EndIf}
!macroend
