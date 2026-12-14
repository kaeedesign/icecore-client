; The small installer (ICECORE-Setup.exe). It shows the same window as the full one, downloads the newest
; full installer from the update feed, checks it and installs it quietly.
; It never changes between versions: Windows builds up trust (SmartScreen) for this exact file, so rebuild it
; only when it really has to change. What it downloads carries no "from the internet" mark, so SmartScreen
; does not stop the full installer either.
Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
Name "ICECORE Client"
OutFile "${WEB_OUT}"
Icon "..\icemedia-logo-256.ico"
!define MUI_ICON "..\icemedia-logo-256.ico"
!define APP_FILENAME "ICECORE Client"
!define MUI_CUSTOMFUNCTION_GUIINIT IceWindow
!define ICE_FEED "https://icecore-community.icecore-launcher.workers.dev/updates"
!define ICE_EXE "IceCore Client.exe"
!define ICE_LINK "ICECORE Client.lnk"
ManifestDPIAware true
InstProgressFlags smooth
AutoCloseWindow true
ShowInstDetails nevershow
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "ICECORE Client"
VIAddVersionKey "FileDescription" "ICECORE Client Setup"
VIAddVersionKey "CompanyName" "ICECORE"
VIAddVersionKey "LegalCopyright" "ICECORE"
VIAddVersionKey "FileVersion" "1.0.0"
!include MUI2.nsh
!include LogicLib.nsh

Var IceBar
Var IceFile
Var IceHash
Var IceSize

!macro iceSkipHome
  ; Someone who removed the desktop shortcut is not given a new one unless they ask for it.
  ${If} ${FileExists} "$INSTDIR\${ICE_EXE}"
  ${AndIfNot} ${FileExists} "$DESKTOP\${ICE_LINK}"
    StrCpy $IceShortcut 0
  ${EndIf}
!macroend

!macro iceStartApp
  Exec '"$INSTDIR\${ICE_EXE}"'
!macroend

!include ui.nsh
Page custom IceHome
!define MUI_PAGE_CUSTOMFUNCTION_SHOW IceWork
!insertmacro MUI_PAGE_INSTFILES
Page custom IceDone IceDoneLeave
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\ICECORE Client"
  ; An earlier install elsewhere is updated where it is.
  ReadRegStr $0 HKCU "Software\82a76df3-ea3d-574e-a3e1-f9f389781c85" "InstallLocation" ; electron-builder's key for appId dev.icecore.launcher
  ${If} $0 != ""
  ${AndIf} ${FileExists} "$0\${ICE_EXE}"
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd

; NSIS moves its own bar by the number of finished steps, which says nothing about a download.
; A bar of our own takes its place, looking the same.
Function IceOwnBar
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1004
  System::Call '*(i,i,i,i)p.r2'
  System::Call 'user32::GetWindowRect(p r1, p r2)'
  System::Call 'user32::MapWindowPoints(p 0, p r0, p r2, i 2)'
  System::Call '*$2(i.r3, i.r4, i.r5, i.r6)'
  System::Free $2
  IntOp $5 $5 - $3
  IntOp $6 $6 - $4
  System::Call 'user32::CreateWindowEx(i 0, w "msctls_progress32", w "", i 0x54000001, i r3, i r4, i r5, i r6, p r0, p 0, p 0, p 0)p.r7'
  StrCpy $IceBar $7
  System::Call 'uxtheme::SetWindowTheme(p r7, w " ", w " ")'
  SendMessage $7 ${PBM_SETBARCOLOR} 0 ${ICE_ACCENT}
  SendMessage $7 ${PBM_SETBKCOLOR} 0 ${ICE_TRACK}
  SendMessage $7 0x406 0 1000 ; PBM_SETRANGE32
  IntOp $1 $5 + 1
  IntOp $2 $6 + 1
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r1, i r2, i r6, i r6)p.r3'
  System::Call 'user32::SetWindowRgn(p r7, p r3, i 1)'
  System::Call 'user32::SetWindowPos(p r7, p 0, i 0, i 0, i 0, i 0, i 0x13)'
  GetDlgItem $1 $0 1004
  System::Call 'user32::ShowWindow(p r1, i 0)'
FunctionEnd

!macro IceBarAt POS
  SendMessage $IceBar ${PBM_SETPOS} ${POS} 0
!macroend

; Runs a program without a window. While it runs, the bar moves: by the size of $IceFile out of $IceSize
; between FROM and TO, or slowly towards TO when there is no file to watch. The exit code ends up in $0.
!macro IceRun CMD FROM TO
  Push `${CMD}`
  Push ${FROM}
  Push ${TO}
  Call IceRunWatch
!macroend

Function IceRunWatch
  Pop $R7 ; to
  Pop $R6 ; from
  Pop $R5 ; command
  StrCpy $R8 $R6
  System::Call '*(i 68, p 0, p 0, p 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 1, &i2 0, &i2 0, p 0, p 0, p 0, p 0)p.r1'
  System::Call '*(p 0, p 0, i 0, i 0)p.r2'
  System::Call 'kernel32::CreateProcessW(p 0, w R5, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p r1, p r2)i.r3'
  System::Free $1
  ${If} $3 = 0
    System::Free $2
    StrCpy $0 -1
    Return
  ${EndIf}
  System::Call '*$2(p.r4, p.r5)'
  System::Free $2
  System::Call 'kernel32::CloseHandle(p r5)'
  System::Call '*(&i36 0)p.r9'
  ${Do}
    System::Call 'kernel32::WaitForSingleObject(p r4, i 150)i.r6'
    ${If} $IceSize > 1000
      System::Call 'kernel32::GetFileAttributesExW(w "$IceFile", i 0, p r9)i.r7'
      ${If} $7 <> 0
        System::Call '*$9(i, i, i, i, i, i, i, i, i.r7)'
        IntOp $8 $IceSize / 1000
        IntOp $7 $7 / $8
        IntOp $8 $R7 - $R6
        IntOp $7 $7 * $8
        IntOp $7 $7 / 1000
        IntOp $R8 $R6 + $7
      ${EndIf}
    ${Else}
      ; Unknown length: creep towards the end without reaching it.
      IntOp $7 $R7 - $R8
      IntOp $7 $7 / 40
      IntOp $R8 $R8 + $7
    ${EndIf}
    ${If} $R8 > $R7
      StrCpy $R8 $R7
    ${EndIf}
    !insertmacro IceBarAt $R8
  ${LoopUntil} $6 <> 0x102
  System::Free $9
  System::Call 'kernel32::GetExitCodeProcess(p r4, *i .r0)'
  System::Call 'kernel32::CloseHandle(p r4)'
FunctionEnd

; Reads "name: value" from the top of latest.yml (the lines before the release notes). Result in $1.
!macro IceYaml FILE KEY
  Push "${FILE}"
  Push "${KEY}"
  Call IceYamlRead
!macroend

Function IceYamlRead
  Pop $R1 ; "key: "
  Pop $R0
  StrCpy $1 ""
  StrLen $R2 $R1
  FileOpen $R3 $R0 r
  ${Do}
    ClearErrors
    FileRead $R3 $R4
    ${If} ${Errors}
      ${Break}
    ${EndIf}
    ; The indented copy inside "files:" is read as well, so "size" is found too.
    ${Do}
      StrCpy $R5 $R4 1
      ${If} $R5 == " "
      ${OrIf} $R5 == "-"
        StrCpy $R4 $R4 "" 1
      ${Else}
        ${Break}
      ${EndIf}
    ${Loop}
    StrCpy $R5 $R4 $R2
    ${If} $R5 == $R1
      StrCpy $1 $R4 "" $R2
      ${Break}
    ${EndIf}
    StrCpy $R5 $R4 13
    ${If} $R5 == "releaseNotes:"
      ${Break}
    ${EndIf}
  ${Loop}
  FileClose $R3
  ; Line ends and quotes go.
  ${Do}
    StrCpy $R5 $1 1 -1
    ${If} $R5 == "$\n"
    ${OrIf} $R5 == "$\r"
    ${OrIf} $R5 == " "
    ${OrIf} $R5 == "'"
    ${OrIf} $R5 == '"'
      StrCpy $1 $1 -1
    ${Else}
      ${Break}
    ${EndIf}
  ${Loop}
  StrCpy $R5 $1 1
  ${If} $R5 == "'"
  ${OrIf} $R5 == '"'
    StrCpy $1 $1 "" 1
  ${EndIf}
FunctionEnd

Function IceFail
  Pop $R0
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "ICECORE Client could not be installed.$\r$\n$\r$\n$R0" IDRETRY retry
  Quit
  retry:
FunctionEnd

Section
  InitPluginsDir
  Call IceOwnBar
  StrCpy $R9 "$SYSDIR\curl.exe"
  ${IfNot} ${FileExists} $R9
    StrCpy $R9 "$WINDIR\Sysnative\curl.exe"
  ${EndIf}

  start:
  !insertmacro IceBarAt 0
  StrCpy $IceSize 0
  Delete "$PLUGINSDIR\latest.yml"
  !insertmacro IceRun `"$R9" -fsSL --retry 3 --connect-timeout 20 -o "$PLUGINSDIR\latest.yml" "${ICE_FEED}/latest.yml"` 0 20
  ${If} $0 <> 0
    Push "Check your internet connection and try again."
    Call IceFail
    Goto start
  ${EndIf}
  !insertmacro IceYaml "$PLUGINSDIR\latest.yml" "path: "
  StrCpy $IceFile $1
  !insertmacro IceYaml "$PLUGINSDIR\latest.yml" "sha512: "
  StrCpy $IceHash $1
  !insertmacro IceYaml "$PLUGINSDIR\latest.yml" "size: "
  StrCpy $IceSize $1
  ${If} $IceFile == ""
  ${OrIf} $IceHash == ""
    Push "The download server gave an answer that could not be read. Try again in a moment."
    Call IceFail
    Goto start
  ${EndIf}

  StrCpy $R1 "${ICE_FEED}/$IceFile"
  StrCpy $IceFile "$PLUGINSDIR\full-setup.exe"
  Delete $IceFile
  !insertmacro IceRun `"$R9" -fsSL --retry 3 --connect-timeout 20 -o "$IceFile" "$R1"` 20 850
  ${If} $0 <> 0
    Push "The download stopped. Check your internet connection and try again."
    Call IceFail
    Goto start
  ${EndIf}

  ; The file must be exactly the one the update feed names, or it is not run.
  StrCpy $IceSize 0
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$s=[IO.File]::OpenRead('$IceFile');[Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($$s));$$s.Close()"`
  Pop $0
  Pop $1
  StrCpy $1 $1 88
  ${If} $1 != $IceHash
    Delete $IceFile
    Push "The downloaded file was damaged. Try again."
    Call IceFail
    Goto start
  ${EndIf}
  !insertmacro IceBarAt 870

  !ifdef WEB_TEST
    FileOpen $0 "${WEB_TEST}" w
    FileWrite $0 "ok $IceHash"
    FileClose $0
    Return
  !endif
  !insertmacro IceRun `"$IceFile" /S /D=$INSTDIR` 870 990
  Delete $IceFile
  ${If} $0 <> 0
  ${OrIfNot} ${FileExists} "$INSTDIR\${ICE_EXE}"
    Push "Setup did not finish. If ICECORE Client is open, close it and try again."
    Call IceFail
    Goto start
  ${EndIf}

  ; A quiet install skips the choices made in the window, so they are applied here.
  ${If} $IceShortcut = 0
    Delete "$DESKTOP\${ICE_LINK}"
  ${EndIf}
  ; The launcher takes this over at its next start (state.ts).
  CreateDirectory "$APPDATA\IceCore Client"
  FileOpen $0 "$APPDATA\IceCore Client\install-choices.json" w
  ${If} $IceShare = 0
    FileWrite $0 '{"shareStatus":false}'
  ${Else}
    FileWrite $0 '{"shareStatus":true}'
  ${EndIf}
  FileClose $0
  !insertmacro IceBarAt 1000
  Sleep 300
SectionEnd
