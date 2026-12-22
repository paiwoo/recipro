# Recipro · X follow checker

**Find out which accounts you follow also follow you back.** Compare the following and follower lists in your X archive on your own computer. You can also review accounts while browsing X. The interface is in Simplified Chinese.

[简体中文](README.md) · [Downloads](https://github.com/paiwoo/recipro/releases/latest) · [Changes](CHANGELOG.md) · [Issues](https://github.com/paiwoo/recipro/issues/new/choose)

<p align="center"><img src="assets/recipro-list.png" width="392" alt="Recipro's Chinese interface with search, protected accounts and CSV export. All accounts shown are fictional."></p>

## Try it without an account

Download [recipro-demo.html](https://github.com/paiwoo/recipro/releases/latest/download/recipro-demo.html) and open the file in a desktop browser. It contains 4,665 fictional records. Select up to five rows, choose **核对选中** to review them, then **逐人核对** to inspect one at a time. The demo never opens X.

## Compare a complete archive

1. [Request an archive from X](https://help.x.com/en/managing-your-account/how-to-download-your-x-archive). Keep the ZIP private.
2. Download [recipro-offline.html](https://github.com/paiwoo/recipro/releases/latest/download/recipro-offline.html). Open it locally, click **导入归档** and select the original ZIP. Check the account, date and totals before confirming. The tool reads the account, manifest and list entries on your device. Many archives only include numeric IDs.
3. **互关** lists mutual follows. **未回关** lists accounts you follow that are absent from your follower list, excluding accounts shown under changes. Open **⋯ → 备份完整记录** to save a JSON backup before reloading or closing the file. The portable page keeps data only in memory.
4. Next time, restore that JSON first and then import a newer archive. **取关了我** shows accounts you still follow that were previously mutual and are missing from the newer follower list. This cannot establish the reason or exact time of a change.

## Use the browser extension

Download `recipro-<version>.zip` from [Releases](https://github.com/paiwoo/recipro/releases/latest), extract it and keep the folder. In the extension manager of a Chromium desktop browser with Manifest V3 support, turn on developer mode and choose **Load unpacked**. Pick the folder containing `manifest.json`. The generated source archives are for development. The manifest requires Chromium 120 or later.

Reload X. Open your own profile, click the blue floating button and choose **开始扫描**. Manually scroll your following list. Click **结束扫描** to review the count and save. Missing labels can be a rendering issue. Incomplete results stay separate from full scans. Archive comparisons use account IDs while page scans use handles. A protection entry may not match across the two sources.

The extension keeps records locally in the current browser profile. It injects its content script only on `https://x.com/*` and declares the storage permission. The X view can load avatar images and open X profiles or official help pages. There is no analytics service or account-writing API. Keep your archives, exports and backups out of public issues.

## Review limits

Recipro never follows or unfollows anyone. **保护** excludes a person from selection. A group has up to five people. Opening a review profile requires a click for each account, at least 30 seconds apart, with up to five opens per rolling 15 minutes and 20 per rolling 24 hours. Paused reviews never resume on their own. These limits cannot guarantee compliance or prevent account restrictions. Read the [X automation rules](https://help.x.com/en/rules-and-policies/x-automation).

## Development

Run `python scripts/build.py` and `python scripts/verify.py release --rebuild` with Python 3.10+ and Node.js 22.20+. No npm dependencies are required. The package includes original icons, so Pillow is only needed to regenerate them. See the [maintainer guide](docs/maintainers.md) and [test notes](QA.md). Browser checks used synthetic fixtures and a read-only sample of the visible X list. A full installed-extension run and real archive compatibility have yet to be verified.

[Contribute](CONTRIBUTING.md) · [Report sensitive issues privately](SECURITY.md) · [MIT license](LICENSE)

Recipro is independently developed and is unaffiliated with X.
