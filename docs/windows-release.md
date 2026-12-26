# Windows releases

Micro uses a per-user NSIS installer for Windows x64. The installer uses the Micro icon, offers a desktop shortcut and includes a Start menu entry. It uses the system WebView2 runtime and may need internet access to install a missing runtime. Removing Micro cleans up browser registration owned by that installation. Updates preserve registration.

## Development builds

Send feature and fix PRs to `dev`. After checks pass on a push to `dev`, download Micro Dev from the [Browser checks artifacts](https://github.com/MicroBrowser/Micro/actions/workflows/ci.yml?query=branch%3Adev). Install this unsigned test build alongside Micro. Its app identity, profile data, browser registration and startup entry are separate. Install a newer artifact manually to update Micro Dev. It does not use production update signing.

Verify the build, prepare the version and changelog on `dev`, then open a release PR into `main`. Use a merge commit. Keep both branches. For an urgent fix, target `main` and merge it back into `dev` by PR.

## Prepare a draft

1. Match the version in package.json, src-tauri/Cargo.toml, Cargo.lock and src-tauri/tauri.conf.json. Merge the reviewed changes and wait for the main checks.
2. Run [Windows release](https://github.com/MicroBrowser/Micro/actions/workflows/windows-release.yml) on main with `draft` and the matching tag, for example `v0.1.2`. Only the manual workflow on `main` can access production signing credentials.
3. Review the draft notes and test the installer on a clean Windows account. Check Start menu and desktop shortcuts, first launch, browser registration, profile persistence, and uninstall. For later builds, verify an upgrade from the previous public version.

The workflow builds with the signed-updates feature, verifies the installer signature and manifest, and runs a silent installation and removal test on a hosted Windows runner. For v0.1.2 it also checks the previous installer against its published SHA-256 digest, upgrades a v0.1.1 installation and compares the installed executable with the clean install. The job log reports the total installed file size in bytes. Drafts do not change the public download.

## Publish

Run the workflow again on main with `publish` and the same tag after approving the draft. Publish before main advances. The workflow downloads and checks the existing draft assets, then marks that release as latest. Publishing makes the update available to existing users.

The permanent download is [Micro for Windows x64](https://github.com/MicroBrowser/Micro/releases/latest/download/Micro-Windows-x64-setup.exe). It resolves after the first public release. Keep the filename stable. The updater reads `latest.json` and downloads a version-specific installer. Automatic checks are opt-in. Verified updates install on exit.

## Signing and recovery

GitHub Actions uses `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep an encrypted offline backup of both. Never commit either value. The public key in `src-tauri/windows/release.json` must match already installed copies. Losing the key prevents delivering updates to those copies. Tauri update signatures do not provide Windows publisher identity. Until Authenticode signing is configured, disclose the SmartScreen warning in release notes.

To reproduce locally, set the same two environment variables in a private Windows session, install dependencies with `pnpm install --frozen-lockfile`, then run the following from the repository root.

```powershell
pnpm tauri build --ci --features signed-updates --bundles nsis --config src-tauri/windows/release.json -- --locked
node src-tauri/windows/assets.mjs prepare
node src-tauri/windows/assets.mjs verify
```

The four deliverables are in `src-tauri/target/windows-release`. Compare the installer hash from `Get-FileHash .\Micro-Windows-x64-setup.exe` with SHA256SUMS.
