; Keep the registration during updates and when another install owns it.
!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 HKCU "Software\Classes\MicroBrowserDev.Web\shell\open\command" ""
  ${If} $0 == '"$INSTDIR\micro-dev.exe" --open-url "%1"'
  ${AndIf} $UpdateMode != 1
    DeleteRegKey HKCU "Software\Classes\MicroBrowserDev.Web"
    ReadRegStr $0 HKCU "Software\RegisteredApplications" "Micro Dev"
    ${If} $0 == "Software\MicroBrowserDev\Browser\Capabilities"
      DeleteRegValue HKCU "Software\RegisteredApplications" "Micro Dev"
      DeleteRegKey HKCU "Software\MicroBrowserDev\Browser\Capabilities"
    ${EndIf}
  ${EndIf}
!macroend
