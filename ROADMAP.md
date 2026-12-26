# Micro roadmap

## Windows preview · v0.1.2

See the [changelog](CHANGELOG.md#012) for the update, download and sidebar changes.

## Next release · v0.1.3 (proposed)

Our priority is to open the first Windows browser window sooner and make startup more consistent.

### Baseline

In the v0.1.0 Windows 11 comparison, the first private window appeared after 733 ms at the median. The three launches took 733, 42 and 988 ms. That spread makes a single run a poor guide to performance. The timer stopped when Windows reported the main window. It did not measure when the address bar became usable.

### Planned work

- [ ] Repeat the first-window test on the same PC with more launches. Record the median and range for both fresh profiles and returning sessions.
- [ ] Use the [packaged startup benchmark](benchmark/README.md#packaged-windows-startup-and-restart) to measure when the first page appears. Check when the address bar accepts typing separately.
- [ ] Profile WebView2 initialization, profile loading and tab restoration. Defer work that can safely wait until the first window is usable.
- [ ] Compare v0.1.2 and the release candidate on the same device, alternating builds. Verify that earlier window display also improves usable startup.
- [ ] Check session restoration, private windows, startup links and idle memory before updating the website results.

### Release checks

Test an upgrade from v0.1.2 on Windows x64. Confirm that the signed update preserves profiles, tabs and settings. Publish the measured results with the test conditions and release notes.
