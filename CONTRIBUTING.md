# Contributing to Micro

## Report an issue

Search [existing issues](https://github.com/MicroBrowser/Micro/issues) first. For a bug, include your Windows and Micro versions, steps to reproduce, what you expected and what happened. For a feature request, describe the problem and a concrete example.

Use sample data. Remove personal URLs, profile paths, cookies and tokens from logs and screenshots. Keep sensitive security details out of public issues.

## Set up a change

1. Fork Micro and follow the [Windows setup instructions](README.md#run-from-source) using your fork URL.
2. Create a branch from the latest `dev`, for example `git switch -c fix/tab-focus`.
3. Keep the change focused. For a bug fix, add a test that fails before the fix and passes afterward.

The React interface lives in `src/shell/`. Use the typed client in `src/browser/` for Tauri commands and events. The Rust engine in `src-tauri/src/engine/` owns tabs and native webviews. Update both sides of any changed command or event.

## Verify your change

Run the relevant checks from the repository root.

```sh
pnpm test
pnpm build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --lib --manifest-path src-tauri/Cargo.toml
```

For interface changes, run `pnpm tauri dev` and check the affected layouts, themes and keyboard controls. Use a disposable profile for tests involving browsing data. See the [testing guide](tests/README.md) for Windows checks and the [benchmark guide](benchmark/README.md) for performance comparisons.

## Open a pull request

Use a short title such as `fix: restore tab focus after closing a split`. Explain the change, link related issues and list the checks you ran. Mention any gaps. For visual changes, include a screenshot or recording with sample data.

If your change depends on another pull request, target its branch and link it in the description. Otherwise, target `dev`. Use a release PR from `dev` to `main` after testing the Windows artifact. Merge with a merge commit to preserve shared history. Start urgent fixes from `main` and bring them back into `dev` through a PR.
