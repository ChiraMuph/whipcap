; Beim echten Deinstallieren (nicht beim Update) die eigenen Hooks und Statusdateien entfernen
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --uninstall-cleanup'
  ${endIf}
!macroend
