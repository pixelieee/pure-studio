; What the installer for Windows does beyond electron-builder's own script.

!macro customInstall
  ; electron-builder keeps a copy of the whole installer for updates. There are none yet.
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $R9
  RMDir $R9
!macroend

!macro customUnInstall
  ; Said to a user who removes the app; not before an update, and not when it is done silently.
  ${GetParameters} $R9
  ClearErrors
  ${GetOptions} $R9 "/S" $R8
  ${If} ${Errors}
  ${AndIfNot} ${isUpdated}
    ${If} $LANGUAGE == 2052
    ${OrIf} $LANGUAGE == 1028
      MessageBox MB_OK|MB_ICONINFORMATION "你的数据都还在：$\r$\n$\r$\n设置和网页登录：$APPDATA\Pure Studio$\r$\n对话、密钥和记忆：$PROFILE\.pure$\r$\n$\r$\n不再需要时，可以自己删除这两个文件夹。"
    ${Else}
      MessageBox MB_OK|MB_ICONINFORMATION "Your data is still there:$\r$\n$\r$\nSettings and sign-ins of web pages: $APPDATA\Pure Studio$\r$\nConversations, keys and memory: $PROFILE\.pure$\r$\n$\r$\nDelete these two folders yourself when you no longer need them."
    ${EndIf}
  ${EndIf}
  ; Windows makes the folder for the programs of a user when the first one is installed. When this was the only one, the
  ; empty folder goes too: RMDir without /r leaves one that holds anything. An update goes on in it.
  ${IfNot} ${isUpdated}
    ${GetParent} $INSTDIR $R9
    ${If} $R9 == "$LOCALAPPDATA\Programs"
      SetOutPath $TEMP
      RMDir /r $INSTDIR
      RMDir $R9
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend
