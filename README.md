# AniWorld: SMUG

[![Install from Greasy Fork](https://img.shields.io/badge/Install-Greasy%20Fork-670000)](https://greasyfork.org/scripts/611089-aniworld-smug)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Features

- **Hoster Priority:** Selects the first available hoster in this order (by default): **FileMoon/Byse --> VOE --> DoodStream --> Vidmoly**. The language you are watching in is hopefully kept.
- **Highest Quality:** Selects the highest resolution. It is applied once per set of quality levels, so a manual change is not overridden.
- **FileMoon --> Byse Redirect:** Forwards `filemoon.to/…` to `bysezejataos.com/…` (because, for some reason, not all redirect links for FileMoon have been updated).
- **Skip Intro / Skip Recap:** Like Netflix. The **S** key skips as well.
- **Watch Credits / Next Episode:** Like Netflix.
- **Some other small fixes**

## Installation

1. Install a userscript manager, e.g., [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
   - On Chromium-based browsers with Manifest V3, allow user scripts for the extension (the extension's details page has a toggle for it or developer mode must be on).
   - The extension needs access to all sites, because the video players run in iframes on rotating mirror domains.
2. Install the script from Greasy Fork: **<https://greasyfork.org/scripts/611089-aniworld-smug>**
3. Reload AniWorld.

## Configuration

Timings are constants at the top of [`aniworld-smug.user.js`](aniworld-smug.user.js), in the `Settings` block.
Edits are overwritten by updates unless your userscript manager is set to keep local changes.

## How it works

**Redirecting:** AniWorld's `/r?t=…` links carry an encrypted token, so the script cannot rewrite them in advance. It acts after the browser has arrived at `filemoon.to`.

**Season Mapping:** AniList and MyAnimeList list each season separately. The script walks the sequel chain, treats "Part 2" and "Cour 2" as the same season, and caches the result per anime and season. Wrong guesses can be corrected with the **Set MyAnimeList id for this season** command in your userscript manager's menu on an episode page.

## Privacy and Permissions

The script has no analytics and does not send data anywhere else than listed here.

- `graphql.anilist.co` to find the MyAnimeList id.
- `api.aniskip.com` to fetch intro and credits timestamps.

The resolved MyAnimeList ids per season together with short-lived flags that carry your language and autoplay choice to the next episode are stored locally by your userscript manager.

## Troubleshooting

Open the browser console on the AniWorld page and look for lines starting with `[rbf]`:

- `MyAnimeList id … not found`: The lookup failed. Set the id by hand through the menu command.
- `No skip times`: AniSkip has no entry for this episode and video length.

When reporting a problem, please include the episode url pattern, the hoster, the `[rbf]` console lines, your browser, and your userscript manager.

## Disclaimer

This project is not affiliated with AniWorld, any video hoster, AniList, AniSkip, MyAnimeList or Netflix. The button design follows a familiar streaming-service style and uses no third-party assets. The script does not host, copy or download any video, and it does not bypass access protections. Whether using a particular streaming site is lawful depends on your country and on the licensing of the content, and the responsibility for that lies with you.

## License

[MIT](LICENSE)
