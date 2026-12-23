# Signed Windows releases

Ordinary builds include no updater plugin. Private launches and benchmark profiles skip initialization. The About page links to Releases when updates are unavailable.

## Configure a distribution

Use Tauri 2's [official signing instructions](https://v2.tauri.app/plugin/updater/). Keep the private key and its password in protected release secrets. Pin the corresponding public key in the release configuration. Never publish a private key or include it in the client.

Create a release-only Tauri configuration overlay with the following shape, replacing the example values.

```json
{
  "bundle": { "targets": ["nsis"], "createUpdaterArtifacts": true },
  "plugins": {
    "updater": {
      "pubkey": "<Tauri public key>",
      "endpoints": ["https://updates.example.org/micro/latest.json"],
      "windows": { "installMode": "passive" }
    }
  }
}
```

Run `pnpm tauri build --features signed-updates --config <overlay-path>` with the Tauri signing environment configured. Upload the installer first. Publish a Tauri static manifest with a higher semantic version, the appropriate Windows architecture, the HTTPS installer URL and the contents of the matching signature file. Keep the preceding installer available for recovery. A Tauri signature is separate from Windows publisher signing.

## Behavior

Upgrade checks the configured feed, downloads a newer installer and stages it for exit. Automatic updates are off by default. The preference applies to this Micro installation for the current Windows user. When enabled at launch, checks run after 45 seconds and then daily. Turning the preference off discards a staged update. Updates use an anonymous temporary file. The plugin verifies the signature again before installing. Micro does not request a relaunch or interrupt the current browsing session.

Before publishing, test with two independently versioned signed builds on a disposable Windows account. Exercise no update, offline, invalid signature, disabled automatic updates, staging, normal exit and the next launch. Confirm the new version and existing profile data. Do not enable the distribution channel until these checks pass.
