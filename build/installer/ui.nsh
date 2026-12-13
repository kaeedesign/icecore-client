; The window of the installer: IceCore's own pages drawn from the pictures in art\ (see art.html).
; Used by the real installer (..\installer.nsh) and by the preview (preview.nsi).
; The pictures are twice the size and get scaled to the screen here, so they stay sharp at every Windows scaling.

!include nsDialogs.nsh
!include LogicLib.nsh
!include WinMessages.nsh
!include "${__FILEDIR__}\art\art.nsh"

!define ICE_ART "${__FILEDIR__}\art"
!define ICE_FONTS "${__FILEDIR__}\fonts"
!define ICE_PANEL 0x0B111B
!define ICE_ACCENT 0x00FFB05A ; BGR
!define ICE_TRACK 0x0036261B ; BGR

Var IceDpi
Var IceDialog
Var IcePath
Var IceFont
Var IceShortcut
Var IceShare ; the game on Discord and badges in the game
Var IceOn
Var IceAlpha
Var IceHover
Var IceHand
Var IceStart
Var IceHomeArt
Var IceWorkArt
Var IceDoneArt
Var IceButtons ; memory: 8 buttons, each 10 numbers: window, step, 4 pictures, 4 pictures when switched off

; Design pixels to screen pixels.
!macro IceScale OUT VALUE
  IntOp ${OUT} ${VALUE} * $IceDpi
  IntOp ${OUT} ${OUT} / 96
!macroend
!define IceScale "!insertmacro IceScale"

; Loads $PLUGINSDIR\$0.png as a picture of $1 x $2 screen pixels; the handle comes back in $0.
Function IceLoad
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  Push $8
  System::Call 'gdiplus::GdipLoadImageFromFile(w "$PLUGINSDIR\$0.png", *p.r3)i'
  System::Call 'gdiplus::GdipGetImageWidth(p r3, *i .r7)i'
  System::Call 'gdiplus::GdipGetImageHeight(p r3, *i .r8)i'
  System::Call 'gdiplus::GdipCreateBitmapFromScan0(i r1, i r2, i 0, i 0x26200A, p 0, *p.r4)i'
  System::Call 'gdiplus::GdipGetImageGraphicsContext(p r4, *p.r5)i'
  System::Call 'gdiplus::GdipSetInterpolationMode(p r5, i 7)i'
  System::Call 'gdiplus::GdipSetPixelOffsetMode(p r5, i 2)i'
  System::Call 'gdiplus::GdipCreateImageAttributes(*p.r6)i'
  System::Call 'gdiplus::GdipSetImageAttributesWrapMode(p r6, i 3, i 0, i 0)i'
  System::Call 'gdiplus::GdipDrawImageRectRectI(p r5, p r3, i 0, i 0, i r1, i r2, i 0, i 0, i r7, i r8, i 2, p r6, p 0, p 0)i'
  System::Call 'gdiplus::GdipCreateHBITMAPFromBitmap(p r4, *p.r0, i 0xFF040507)i'
  System::Call 'gdiplus::GdipDisposeImageAttributes(p r6)i'
  System::Call 'gdiplus::GdipDeleteGraphics(p r5)i'
  System::Call 'gdiplus::GdipDisposeImage(p r4)i'
  System::Call 'gdiplus::GdipDisposeImage(p r3)i'
  Pop $8
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
FunctionEnd

; Splits a "x y w h" box into scaled $R1..$R4.
!macro IceBox BOX
  !searchparse /noerrors "${BOX}" "" ICE_BX " " ICE_BY " " ICE_BW " " ICE_BH
  ${IceScale} $R1 ${ICE_BX}
  ${IceScale} $R2 ${ICE_BY}
  ${IceScale} $R3 ${ICE_BW}
  ${IceScale} $R4 ${ICE_BH}
  !undef ICE_BX
  !undef ICE_BY
  !undef ICE_BW
  !undef ICE_BH
!macroend

!macro IcePicture INDEX SLOT FILE
  StrCpy $0 "${FILE}"
  StrCpy $1 $R3
  StrCpy $2 $R4
  Call IceLoad
  !define /math ICE_OFFSET ${INDEX} * 40
  !define /redef /math ICE_OFFSET ${ICE_OFFSET} + ${SLOT}
  IntOp $1 $IceButtons + ${ICE_OFFSET}
  System::Call '*$1(p r0)'
  !undef ICE_OFFSET
!macroend

; One picture button. OFF is "-off" for a switch, which has a second set of pictures.
!macro IceButton INDEX NAME BOX OFF CLICK
  !insertmacro IceBox "${BOX}"
  nsDialogs::CreateControl STATIC ${WS_CHILD}|${WS_VISIBLE}|${WS_CLIPSIBLINGS}|${SS_BITMAP}|${SS_NOTIFY}|${SS_REALSIZECONTROL} 0 $R1 $R2 $R3 $R4 ""
  Pop $R0
  !define /math ICE_AT ${INDEX} * 40
  IntOp $1 $IceButtons + ${ICE_AT}
  !undef ICE_AT
  System::Call '*$1(p $R0, i 0)'
  System::Call 'user32::SetWindowPos(p $R0, p 0, i 0, i 0, i 0, i 0, i 0x13)'
  !insertmacro IcePicture ${INDEX} 8 "${NAME}-0"
  SendMessage $R0 ${STM_SETIMAGE} ${IMAGE_BITMAP} $0
  !insertmacro IcePicture ${INDEX} 12 "${NAME}-1"
  !insertmacro IcePicture ${INDEX} 16 "${NAME}-2"
  !insertmacro IcePicture ${INDEX} 20 "${NAME}-3"
  !if "${OFF}" != ""
    !insertmacro IcePicture ${INDEX} 24 "${NAME}${OFF}-0"
    !insertmacro IcePicture ${INDEX} 28 "${NAME}${OFF}-1"
    !insertmacro IcePicture ${INDEX} 32 "${NAME}${OFF}-2"
    !insertmacro IcePicture ${INDEX} 36 "${NAME}${OFF}-3"
  !endif
  GetFunctionAddress $0 ${CLICK}
  nsDialogs::OnClick $R0 $0
!macroend

; The page picture lies under everything and moves the window when it is dragged.
!macro IceBackground ART
  ${IceScale} $1 ${ICE_W}
  ${IceScale} $2 ${ICE_H}
  nsDialogs::CreateControl STATIC ${WS_CHILD}|${WS_VISIBLE}|${WS_CLIPSIBLINGS}|${SS_BITMAP}|${SS_NOTIFY}|${SS_REALSIZECONTROL} 0 0 0 $1 $2 ""
  Pop $R0
  SendMessage $R0 ${STM_SETIMAGE} ${IMAGE_BITMAP} ${ART}
  System::Call 'user32::SetWindowPos(p R0, p 1, i 0, i 0, i 0, i 0, i 0x13)'
  GetFunctionAddress $0 IceDrag
  nsDialogs::OnClick $R0 $0
!macroend

Function IceDrag
  Pop $0
  System::Call 'user32::ReleaseCapture()'
  SendMessage $HWNDPARENT ${WM_NCLBUTTONDOWN} 2 0
FunctionEnd

Function IceMinimize
  Pop $0
  ShowWindow $HWNDPARENT ${SW_MINIMIZE}
FunctionEnd

Function IceClose
  Pop $0
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

; Runs the hover: every button walks one step towards lit or unlit per tick.
Function IceTick
  ${If} $IceAlpha < 255
    IntOp $IceAlpha $IceAlpha + 34
    ${If} $IceAlpha > 255
      StrCpy $IceAlpha 255
    ${EndIf}
    System::Call 'user32::SetLayeredWindowAttributes(p $HWNDPARENT, i 0, i $IceAlpha, i 2)'
    ${If} $IceAlpha = 255
      System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -20)i.r0'
      IntOp $0 $0 & 0xFFF7FFFF
      System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -20, i r0)'
    ${EndIf}
  ${EndIf}
  System::Call '*(i, i)p.r0'
  System::Call 'user32::GetCursorPos(p r0)'
  System::Call '*$0(i.r1, i.r2)'
  System::Free $0
  System::Call 'user32::WindowFromPoint(i r1, i r2)p.r3'
  StrCpy $9 0
  StrCpy $5 0
  ${DoWhile} $5 < 8
    IntOp $4 $5 * 40
    IntOp $4 $4 + $IceButtons
    System::Call '*$4(p.r6, i.r7)'
    ${If} $6 <> 0
      StrCpy $8 $7
      ${If} $6 = $3
        StrCpy $9 1
        ${If} $7 < 3
          IntOp $8 $7 + 1
        ${EndIf}
      ${ElseIf} $7 > 0
        IntOp $8 $7 - 1
      ${EndIf}
      ${If} $8 <> $7
        Push $9
        Call IceShow
        Pop $9
      ${EndIf}
    ${EndIf}
    IntOp $5 $5 + 1
  ${Loop}
  ${If} $9 <> $IceHover
    StrCpy $IceHover $9
    ; Pictures have the class cursor, so the hand is put on the class while a button is under the mouse.
    ${If} $9 = 1
      StrCpy $0 $IceHand
    ${Else}
      System::Call 'user32::LoadCursor(p 0, i 32512)p.r0'
    ${EndIf}
    System::Call '*$IceButtons(p.r1)'
    System::Call 'user32::SetClassLong(p r1, i -12, p r0)'
    System::Call 'user32::SetCursor(p r0)'
  ${EndIf}
FunctionEnd

; Shows step $8 of the button at $4 (window $6, number $5).
Function IceShow
  System::Call '*$4(p r6, i r8)'
  IntOp $0 $8 * 4
  IntOp $0 $0 + 8
  StrCpy $IceOn 1
  ${If} $5 = 1
    StrCpy $IceOn $IceShortcut
  ${ElseIf} $5 = 5
    StrCpy $IceOn $IceShare
  ${EndIf}
  ${If} $IceOn = 0
    IntOp $0 $0 + 16
  ${EndIf}
  IntOp $0 $0 + $4
  System::Call '*$0(p.r0)'
  SendMessage $6 ${STM_SETIMAGE} ${IMAGE_BITMAP} $0
FunctionEnd

Function IceToggleShortcut
  Pop $6
  ${If} $IceShortcut = 1
    StrCpy $IceShortcut 0
  ${Else}
    StrCpy $IceShortcut 1
  ${EndIf}
  StrCpy $5 1
  IntOp $4 $IceButtons + 40
  System::Call '*$4(p.r6, i.r8)'
  Call IceShow
FunctionEnd

Function IceToggleShare
  Pop $6
  IntOp $IceShare 1 - $IceShare
  StrCpy $5 5
  IntOp $4 $IceButtons + 200
  System::Call '*$4(p.r6, i.r8)'
  Call IceShow
FunctionEnd

Function IcePrivacy
  Pop $0
  ExecShell "open" "https://github.com/kaeedesign/icecore-client/blob/main/PRIVACY.md"
FunctionEnd

; Shows $INSTDIR, shortened when it does not fit.
Function IceShowPath
  System::Call 'user32::SetWindowText(p $IcePath, w "$INSTDIR")'
FunctionEnd

Function IceChange
  Pop $0
  nsDialogs::SelectFolderDialog "Choose where ICECORE goes" "$INSTDIR"
  Pop $0
  ${If} $0 == "error"
    Return
  ${EndIf}
  ; The app always gets a folder of its own: an update empties it.
  StrLen $1 "\${APP_FILENAME}"
  StrCpy $2 $0 "" -$1
  ${If} $2 != "\${APP_FILENAME}"
    StrCpy $1 $0 1 -1
    ${If} $1 == "\"
      StrCpy $0 $0 -1
    ${EndIf}
    StrCpy $0 "$0\${APP_FILENAME}"
  ${EndIf}
  StrCpy $INSTDIR $0
  Call IceShowPath
FunctionEnd

Function IceNext
  Pop $0
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

; Page control 1018 covers the whole window, so every page gets all of it.
Function IceOpen
  nsDialogs::Create 1018
  Pop $IceDialog
  ${If} $IceButtons <> 0
    System::Free $IceButtons
  ${EndIf}
  System::Call '*(&i320 0)p.s'
  Pop $IceButtons
  SetCtlColors $IceDialog "" 0x040507
  System::Call 'user32::GetWindowLong(p $IceDialog, i -16)i.r3'
  IntOp $3 $3 | 0x02000000
  System::Call 'user32::SetWindowLong(p $IceDialog, i -16, i r3)'
FunctionEnd

Function IceHome
  !ifmacrodef iceSkipHome
    !insertmacro iceSkipHome
  !endif
  Call IceOpen
  !insertmacro IceBackground $IceHomeArt
  !insertmacro IceButton 0 "install" "${ICE_INSTALL_BOX}" "" IceNext
  !insertmacro IceButton 1 "shortcut" "${ICE_SHORTCUT_BOX}" "-off" IceToggleShortcut
  !insertmacro IceButton 2 "change" "${ICE_CHANGE_BOX}" "" IceChange
  !insertmacro IceButton 3 "min" "${ICE_MIN_BOX}" "" IceMinimize
  !insertmacro IceButton 4 "close" "${ICE_CLOSE_BOX}" "" IceClose
  !insertmacro IceButton 5 "share" "${ICE_SHARE_BOX}" "-off" IceToggleShare
  !insertmacro IceButton 6 "privacy" "${ICE_PRIVACY_BOX}" "" IcePrivacy
  ${If} $IceShortcut = 0
    StrCpy $5 1
    StrCpy $8 0
    IntOp $4 $IceButtons + 40
    System::Call '*$4(p.r6)'
    Call IceShow
  ${EndIf}
  !insertmacro IceBox "${ICE_PATH_BOX}"
  nsDialogs::CreateControl STATIC ${WS_CHILD}|${WS_VISIBLE}|${WS_CLIPSIBLINGS}|${SS_CENTERIMAGE}|0x8000|0x80 0 $R1 $R2 $R3 $R4 ""
  Pop $IcePath
  SendMessage $IcePath ${WM_SETFONT} $IceFont 0
  SetCtlColors $IcePath 0xEDF6FF ${ICE_PANEL}
  Call IceShowPath
  System::Call 'user32::SetWindowPos(p $IcePath, p 0, i 0, i 0, i 0, i 0, i 0x13)'
  ${NSD_CreateTimer} IceTick 16
  nsDialogs::Show
  ${NSD_KillTimer} IceTick
FunctionEnd

; The page with the progress is NSIS's own: its bar stays, the rest is covered by the picture.
Function IceWork
  FindWindow $0 "#32770" "" $HWNDPARENT
  ${IceScale} $1 ${ICE_W}
  ${IceScale} $2 ${ICE_H}
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r1, i r2, i 0x14)'
  SetCtlColors $0 "" 0x040507
  StrCpy $IceDialog $0
  ; Never paint the page itself, the picture covers all of it: otherwise it flashes grey.
  System::Call 'user32::GetWindowLong(p $IceDialog, i -16)i.r3'
  IntOp $3 $3 | 0x02000000
  System::Call 'user32::SetWindowLong(p $IceDialog, i -16, i r3)'
  !macro IceHide ID
    GetDlgItem $3 $IceDialog ${ID}
    System::Call 'user32::SetWindowPos(p r3, p 0, i -4000, i 0, i 0, i 0, i 0x15)'
  !macroend
  !insertmacro IceHide 1006
  !insertmacro IceHide 1016
  !insertmacro IceHide 1027
  GetDlgItem $5 $IceDialog 1004
  System::Call 'uxtheme::SetWindowTheme(p r5, w " ", w " ")'
  System::Call 'user32::GetWindowLong(p r5, i -16)i.r3'
  IntOp $3 $3 | 0x04000001
  IntOp $3 $3 & 0xFF7FFFFF
  System::Call 'user32::SetWindowLong(p r5, i -16, i r3)'
  System::Call 'user32::SetWindowLong(p r5, i -20, i 0)'
  SendMessage $5 ${PBM_SETBARCOLOR} 0 ${ICE_ACCENT}
  SendMessage $5 ${PBM_SETBKCOLOR} 0 ${ICE_TRACK}
  !insertmacro IceBox "${ICE_TRACK_BOX}"
  System::Call 'user32::SetWindowPos(p r5, p 0, i R1, i R2, i R3, i R4, i 0x24)'
  IntOp $1 $R3 + 1
  IntOp $2 $R4 + 1
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r1, i r2, i R4, i R4)p.r3'
  System::Call 'user32::SetWindowRgn(p r5, p r3, i 1)'
  ${IceScale} $1 ${ICE_W}
  ${IceScale} $2 ${ICE_H}
  System::Call 'user32::CreateWindowEx(i 0, w "STATIC", w "", i 0x5400004E, i 0, i 0, i r1, i r2, p $IceDialog, p 0, p 0, p 0)p.r6'
  SendMessage $6 ${STM_SETIMAGE} ${IMAGE_BITMAP} $IceWorkArt
  System::Call 'user32::SetWindowPos(p r6, p 1, i 0, i 0, i 0, i 0, i 0x13)'
FunctionEnd

Function IceFinishClose
  StrCpy $IceStart 0
  Call IceNext
FunctionEnd

Function IceDone
  StrCpy $IceStart 1
  Call IceOpen
  !insertmacro IceBackground $IceDoneArt
  !insertmacro IceButton 0 "start" "${ICE_START_BOX}" "" IceNext
  !insertmacro IceButton 2 "finish" "${ICE_FINISH_BOX}" "" IceFinishClose
  !insertmacro IceButton 3 "min" "${ICE_MIN_BOX}" "" IceMinimize
  !insertmacro IceButton 4 "close" "${ICE_CLOSE_BOX}" "" IceFinishClose
  ${NSD_CreateTimer} IceTick 16
  nsDialogs::Show
  ${NSD_KillTimer} IceTick
FunctionEnd

Function IceDoneLeave
  ${If} $IceStart = 1
    HideWindow
    !insertmacro iceStartApp
  ${EndIf}
FunctionEnd

; The font file can only be deleted with the other temporary files once it is let go.
Function .onGUIEnd
  System::Call 'gdi32::RemoveFontResourceEx(w "$PLUGINSDIR\DMSans-Medium.ttf", i 0x10, p 0)'
FunctionEnd

; A frameless window of our own size, with the standard buttons moved out of sight (Enter and Esc still use them).
Function IceWindow
  InitPluginsDir
  StrCpy $IceButtons 0
  StrCpy $IceHover 0
  StrCpy $IceAlpha 0
  StrCpy $IceShortcut 1
  StrCpy $IceShare 1
  File /oname=$PLUGINSDIR\DMSans-Medium.ttf "${ICE_FONTS}\DMSans-Medium.ttf"
  SetOutPath $PLUGINSDIR
  File "${ICE_ART}\*.png"
  SetOutPath $TEMP
  System::Call '*(i 1, p 0, i 0, i 0)p.r1'
  System::Call 'gdiplus::GdiplusStartup(*p.r0, p r1, p 0)i'
  System::Free $1
  System::Call 'gdi32::AddFontResourceEx(w "$PLUGINSDIR\DMSans-Medium.ttf", i 0x10, p 0)'
  System::Call 'user32::LoadCursor(p 0, i 32649)p.s'
  Pop $IceHand

  System::Call 'user32::GetDC(p 0)p.r0'
  System::Call 'gdi32::GetDeviceCaps(p r0, i 88)i.s'
  Pop $IceDpi
  System::Call 'user32::ReleaseDC(p 0, p r0)'
  ; A screen too small for the window at this scaling gets a smaller one.
  System::Call 'user32::GetSystemMetrics(i 16)i.r1'
  System::Call 'user32::GetSystemMetrics(i 17)i.r2'
  ${Do}
    ${IceScale} $3 ${ICE_W}
    ${IceScale} $4 ${ICE_H}
    ${If} $3 <= $1
    ${AndIf} $4 <= $2
      ${ExitDo}
    ${EndIf}
    IntOp $IceDpi $IceDpi - 12
  ${LoopUntil} $IceDpi <= 72
  ${IceScale} $0 -14
  System::Call 'gdi32::CreateFont(i r0, i 0, i 0, i 0, i 500, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "DM Sans Medium")p.s'
  Pop $IceFont

  ; Prepared now, so that the pages follow each other without a blank moment.
  !macro IcePage NAME VAR
    StrCpy $0 "${NAME}"
    ${IceScale} $1 ${ICE_W}
    ${IceScale} $2 ${ICE_H}
    Call IceLoad
    StrCpy ${VAR} $0
  !macroend
  !insertmacro IcePage "home" $IceHomeArt
  !insertmacro IcePage "work" $IceWorkArt
  !insertmacro IcePage "done" $IceDoneArt

  !macro IceAway ID
    GetDlgItem $0 $HWNDPARENT ${ID}
    ${If} $0 <> 0
      System::Call 'user32::SetWindowPos(p r0, p 0, i -4000, i -4000, i 0, i 0, i 0x15)'
    ${EndIf}
  !macroend
  !insertmacro IceAway 1
  !insertmacro IceAway 2
  !insertmacro IceAway 3
  !insertmacro IceAway 1028
  !insertmacro IceAway 1256
  !insertmacro IceAway 1034
  !insertmacro IceAway 1035
  !insertmacro IceAway 1036
  !insertmacro IceAway 1037
  !insertmacro IceAway 1038
  !insertmacro IceAway 1039
  !insertmacro IceAway 1045
  !insertmacro IceAway 1046
  ${IceScale} $3 ${ICE_W}
  ${IceScale} $4 ${ICE_H}
  GetDlgItem $0 $HWNDPARENT 1018
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r3, i r4, i 0x14)'
  GetDlgItem $0 $HWNDPARENT 1044
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r3, i r4, i 0x14)'

  SetCtlColors $HWNDPARENT "" 0x040507
  ; WS_POPUP | WS_SYSMENU | WS_MINIMIZEBOX | WS_CLIPCHILDREN, shown later by NSIS; layered for the fade.
  System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -16, i 0x820A0000)'
  System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -20, i 0x000C0000)'
  System::Call 'user32::SetLayeredWindowAttributes(p $HWNDPARENT, i 0, i 0, i 2)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 33, *i 2, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, *i 0x00332318, i 4)'
  ; The middle of the screen without the taskbar, wherever that is.
  System::Call '*(i, i, i, i)p.r0'
  System::Call 'user32::SystemParametersInfo(i 48, i 0, p r0, i 0)'
  System::Call '*$0(i.r1, i.r2, i.r5, i.r6)'
  System::Free $0
  IntOp $1 $1 + $5
  IntOp $1 $1 - $3
  IntOp $1 $1 / 2
  IntOp $2 $2 + $6
  IntOp $2 $2 - $4
  IntOp $2 $2 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i r3, i r4, i 0x24)'
FunctionEnd
