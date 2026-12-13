; Shows the installer's window with a made-up progress. It installs nothing and changes nothing.
Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
Name "IceCore Client"
OutFile "${PREVIEW_OUT}"
Icon "..\icemedia-logo-256.ico"
!define MUI_ICON "..\icemedia-logo-256.ico"
!define APP_FILENAME "icecore-launcher"
!define MUI_CUSTOMFUNCTION_GUIINIT IceWindow
ManifestDPIAware true
InstProgressFlags smooth
AutoCloseWindow true
ShowInstDetails nevershow
!include MUI2.nsh
!macro iceStartApp
  MessageBox MB_OK "Preview: IceCore would start now."
!macroend
!include ui.nsh
Page custom IceHome
!define MUI_PAGE_CUSTOMFUNCTION_SHOW IceWork
!insertmacro MUI_PAGE_INSTFILES
Page custom IceDone IceDoneLeave
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\icecore-launcher"
FunctionEnd
; NSIS moves its bar by the number of finished instructions, so many short waits make it run evenly.
!macro Wait10
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
  Sleep 20
!macroend
!macro Wait100
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
  !insertmacro Wait10
!macroend
Section
  !insertmacro Wait100
  !insertmacro Wait100
  !insertmacro Wait100
SectionEnd
