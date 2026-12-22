<div align="center">
  <img src="public/micro-logo.png" alt="Micro logo" width="112" />
  <h1>Micro</h1>
  <p>A desktop browser for Windows, built with Rust, Tauri, React and WebView2.</p>
  <p>
    <a href="https://microbrowser.vercel.app">Website</a> |
    <a href="https://microbrowser.vercel.app/features">Features</a> |
    <a href="https://microbrowser.vercel.app/docs">Documentation</a> |
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>
</div>

## Run from source

Install Node.js 24, pnpm 12.29.0, stable Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/), including Microsoft C++ Build Tools and WebView2.

```sh
git clone https://github.com/MicroBrowser/Micro.git
cd Micro
pnpm install --frozen-lockfile
pnpm tauri dev
```

Run `pnpm tauri build` to create a release build.

## Get involved

[Report a bug](https://github.com/MicroBrowser/Micro/issues/new?template=bug.yml), [request a feature](https://github.com/MicroBrowser/Micro/issues/new?template=feature.yml) or read the [contributing guide](CONTRIBUTING.md) to get started with a pull request.

## License

Micro is licensed under the [Mozilla Public License 2.0](LICENSE).
