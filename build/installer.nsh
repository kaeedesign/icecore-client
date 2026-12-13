; Only for the current user, so updates never need administrator rights.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; IceCore's own installer window (installer\ui.nsh). An update runs silently and never shows it.
!ifndef BUILD_UNINSTALLER
  !define ICE_UI "${__FILEDIR__}\installer\ui.nsh"
  !define MUI_CUSTOMFUNCTION_GUIINIT IceWindow

  !macro iceSkipHome
    ${if} ${isUpdated}
      Abort
    ${endIf}
    ; Someone who removed the desktop shortcut is not given a new one unless they ask for it.
    ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${if} $0 != ""
    ${andIfNot} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
      StrCpy $IceShortcut 0
    ${endIf}
  !macroend

  !macro iceStartApp
    StrCpy $1 ""
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${endIf}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  !macroend

  !macro customPageAfterChangeDir
    !include "${ICE_UI}"
    Page custom IceHome
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW IceWork
  !macroend

  !macro customFinishPage
    Page custom IceDone IceDoneLeave
  !macroend

  !macro customHeader
    ManifestDPIAware true
    InstProgressFlags smooth
    AutoCloseWindow true
    ; The folder is chosen on our own page; this keeps the rest of the template acting as if it offered it (fresh shortcuts).
    !ifndef allowToChangeInstallationDirectory
      !define allowToChangeInstallationDirectory
    !endif
  !macroend

  ; Shortcuts of older versions say "IceCore Client". The template sees no difference in case, so the spelling is put right here.
  !macro iceRespell LINK
    ${if} ${FileExists} "${LINK}"
      ClearErrors
      Rename "${LINK}" "${LINK}.tmp"
      ${ifNot} ${Errors}
        Rename "${LINK}.tmp" "${LINK}"
      ${endIf}
      ClearErrors
    ${endIf}
  !macroend

  !macro customInstall
    !insertmacro iceRespell "$newStartMenuLink"
    !insertmacro iceRespell "$newDesktopLink"
    ${ifNot} ${Silent}
    ${andIfNot} ${isUpdated}
    ${andIf} $IceShortcut == "0"
      Delete "$newDesktopLink"
    ${endIf}
    ; The launcher takes this over at its next start (state.ts).
    ${ifNot} ${Silent}
    ${andIfNot} ${isUpdated}
      CreateDirectory "$APPDATA\IceCore Client"
      FileOpen $0 "$APPDATA\IceCore Client\install-choices.json" w
      ${if} $IceShare == "0"
        FileWrite $0 '{"shareStatus":false}'
      ${else}
        FileWrite $0 '{"shareStatus":true}'
      ${endIf}
      FileClose $0
    ${endIf}
  !macroend
!endif

!include FileFunc.nsh

; A link (junction) is removed on its own: whatever it points at stays.
!macro icecoreRemoveData PATH
  ${GetFileAttributes} "${PATH}" "REPARSE_POINT" $R0
  ${if} $R0 == "1"
    nsExec::Exec 'cmd /c rmdir "${PATH}"'
    Pop $R0
  ${else}
    RMDir /r "${PATH}"
  ${endif}
!macroend

; A real uninstall takes all of ICECORE's files with it.
; An update also runs the old uninstaller (silently, with --updated): then nothing is touched.
!macro customUnInstall
  ${ifNot} ${isUpdated}
  ${andIfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION "Also delete all ICECORE Client data from this PC?$\r$\n$\r$\nSettings, accounts, instances, worlds, screenshots and downloaded game files will be removed. This cannot be undone.$\r$\n$\r$\nChoose No to keep them for a later install." /SD IDNO IDNO icecoreKeepData
      SetShellVarContext current
      !insertmacro icecoreRemoveData "$APPDATA\.icecore"
      !insertmacro icecoreRemoveData "$APPDATA\minecraft-launcher"
      !insertmacro icecoreRemoveData "$APPDATA\ICECORE"
      !insertmacro icecoreRemoveData "$APPDATA\icecore-launcher"
      !insertmacro icecoreRemoveData "$APPDATA\IceCore Client"
      !insertmacro icecoreRemoveData "$LOCALAPPDATA\icecore-launcher-updater"
    icecoreKeepData:
  ${endIf}
!macroend
