; Keep the registration during updates and when another install owns it.
!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 HKCU "Software\Classes\MicroBrowser.Web\shell\open\command" ""
  ${If} $0 == '"$INSTDIR\micro.exe" --open-url "%1"'
  ${AndIf} $UpdateMode != 1
    DeleteRegKey HKCU "Software\Classes\MicroBrowser.Web"
    ReadRegStr $0 HKCU "Software\RegisteredApplications" "Micro"
    ${If} $0 == "Software\MicroBrowser\Browser\Capabilities"
      DeleteRegValue HKCU "Software\RegisteredApplications" "Micro"
      DeleteRegKey HKCU "Software\MicroBrowser\Browser\Capabilities"
    ${EndIf}
  ${EndIf}
!macroend
