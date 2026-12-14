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
Var IceFill
Var IceBarW
Var IceBarH
Var IceShown
Var IceGoal
Var IceFrame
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
!ifdef WEB_AUTO
  Page custom IceSkipHome
  Function IceSkipHome
    Abort
  FunctionEnd
!else
  Page custom IceHome
!endif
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
; Our own bar takes its place: a rounded track with a rounded fill that glides to where the work is.
Function IceOwnBar
  FindWindow $IceBar "#32770" "" $HWNDPARENT
  GetDlgItem $1 $IceBar 1004
  System::Call 'user32::ShowWindow(p r1, i 0)'
  !insertmacro IceBox "${ICE_TRACK_BOX}"
  StrCpy $IceBarW $R3
  StrCpy $IceBarH $R4
  System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "", i 0x54000000, i R1, i R2, i R3, i R4, p $IceBar, p 0, p 0, p 0)p.r7'
  SetCtlColors $7 "" 0x1B2636 ; ICE_TRACK as RGB
  IntOp $1 $R3 + 1
  IntOp $2 $R4 + 1
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r1, i r2, i R4, i R4)p.r3'
  System::Call 'user32::SetWindowRgn(p r7, p r3, i 1)'
  System::Call 'user32::SetWindowPos(p r7, p 0, i 0, i 0, i 0, i 0, i 0x13)'
  System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "", i 0x44000000, i R1, i R2, i 1, i R4, p $IceBar, p 0, p 0, p 0)p.r7'
  SetCtlColors $7 "" 0x5AB0FF ; ICE_ACCENT as RGB
  System::Call 'user32::SetWindowPos(p r7, p 0, i 0, i 0, i 0, i 0, i 0x13)'
  StrCpy $IceFill $7
  StrCpy $IceShown 0
  StrCpy $IceGoal 0
FunctionEnd

; Draws the fill at $IceShown (0 to 1000).
Function IceDrawBar
  ${If} $IceFill == ""
    Return
  ${EndIf}
  ${If} $IceShown = 0
    System::Call 'user32::ShowWindow(p $IceFill, i 0)'
    Return
  ${EndIf}
  IntOp $R1 $IceShown * $IceBarW
  IntOp $R1 $R1 / 1000
  ${If} $R1 < $IceBarH
    StrCpy $R1 $IceBarH
  ${EndIf}
  System::Call 'user32::SetWindowPos(p $IceFill, p 0, i 0, i 0, i R1, i $IceBarH, i 0x16)'
  IntOp $R2 $R1 + 1
  IntOp $R3 $IceBarH + 1
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i R2, i R3, i $IceBarH, i $IceBarH)p.R4'
  System::Call 'user32::SetWindowRgn(p $IceFill, p R4, i 1)'
  System::Call 'user32::ShowWindow(p $IceFill, i 8)'
FunctionEnd

; One frame: the fill moves an eighth of the way to its goal, at least one step.
Function IceGlide
  ${If} $IceShown < $IceGoal
    IntOp $R1 $IceGoal - $IceShown
    IntOp $R1 $R1 / 8
    ${If} $R1 < 1
      StrCpy $R1 1
    ${EndIf}
    IntOp $IceShown $IceShown + $R1
    Call IceDrawBar
  ${ElseIf} $IceShown > $IceGoal
    StrCpy $IceShown $IceGoal
    Call IceDrawBar
  ${EndIf}
FunctionEnd

!macro IceBarAt POS
  StrCpy $IceGoal ${POS}
  Call IceBarSettle
!macroend

Function IceBarSettle
  ${DoWhile} $IceShown <> $IceGoal
    Call IceGlide
    Sleep 15
  ${Loop}
FunctionEnd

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
  StrCpy $IceFrame 10
  ${Do}
    System::Call 'kernel32::WaitForSingleObject(p r4, i 15)i.r6'
    IntOp $IceFrame $IceFrame + 1
    ${If} $IceFrame >= 10
      StrCpy $IceFrame 0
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
        IntOp $7 $7 / 30
        IntOp $R8 $R8 + $7
      ${EndIf}
      ${If} $R8 > $R7
        StrCpy $R8 $R7
      ${EndIf}
      StrCpy $IceGoal $R8
    ${EndIf}
    Call IceGlide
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
  !insertmacro IceRun `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$s=[IO.File]::OpenRead('$IceFile');[IO.File]::WriteAllText('$PLUGINSDIR\hash.txt',[Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($$s)));$$s.Close()"` 850 870
  StrCpy $1 ""
  ClearErrors
  FileOpen $2 "$PLUGINSDIR\hash.txt" r
  ${IfNot} ${Errors}
    FileRead $2 $1
    FileClose $2
  ${EndIf}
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
