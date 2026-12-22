# Integration and performance checks

Run the relevant checks from the repository root in addition to the [layer checks](../AGENTS.md#verification). Reuse a successful build of the same revision.

| Change | Checks |
| --- | --- |
| Command or event contract | Run both frontend and Rust checks. Exercise the changed action in the app. |
| Windows menus, split view or profile switching | Run `pnpm build` then `python -B benchmark/windows_app.py` |
| Windows profile isolation | Run `pnpm build` then `python -B benchmark/profiles.py` with Python 3.11 or newer |
| Performance | Run `python3 benchmark/run.py` or `python benchmark/run.py` on Windows. Follow the [benchmark guide](../benchmark/README.md) for lifecycle and profile comparisons. |

For a manual smoke test, run `pnpm tauri dev`. Open a tab, navigate, go back and forward, reload, open a link in another tab and reorder tabs. Check settings, theme, wallpaper and window controls.

See the [test guide](../tests/README.md) for coverage. Finish only after the relevant checks pass. If a check cannot run, explain why and state what remains unverified.
