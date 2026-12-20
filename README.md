<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/language-English-6D4AFF?style=for-the-badge&labelColor=211F36" alt="English (current)"></a>
  <a href="README.ru.md"><img src="https://img.shields.io/badge/language-%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-6B7280?style=for-the-badge&labelColor=211F36" alt="Русский"></a>
  <img src="https://img.shields.io/badge/version-1.2.0-F48C68?style=for-the-badge&labelColor=211F36" alt="Version 1.2.0">
</p>

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR" width="150"></a>
  <br>
  <strong>Support the author</strong> — you can buy me a coffee: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a><br>
  <sub>Support is voluntary: the plugin stays free and fully working without it.</sub>
</p>

<p align="center">
  <img src="assets/cover-en.svg" alt="Kodek — audio codec filter for Lampa torrents powered by JacRed ffprobe" width="100%">
</p>

<h1 align="center">Kodek for Lampa</h1>

<p align="center">
  Native <strong>Audio Codecs</strong> filter inside Lampa's torrent search powered by real <code>ffprobe</code> metadata from JacRed (<code>jacred.su</code>).<br>
  Pick your TV model (such as <strong>LG G5 OLED</strong> without DTS), optionally couple with <strong>Russian / English</strong> audio tracks, and hide incompatible torrents automatically.
</p>

<p align="center">
  <strong>Author: Hanatos</strong> · <strong>Version 1.2.0</strong> · <a href="CHANGELOG.md">Changelog</a> · <a href="https://github.com/iHanatos/kodek-lampa">GitHub</a>
</p>

## Installation via CUB

In CUB open **My plugins → Add a new plugin** and fill in:

| Field | Value |
| --- | --- |
| Name | `Kodek` |
| URL | `https://ihanatos.github.io/kodek-lampa/kodek.js` |
| Profile | `Common` (all profiles) or the Lampa profile you use |

Save the plugin. On Android TV or Smart TV, sign in to the same CUB account (**Settings → Sync**), then open **Settings → Extensions → Installed from CUB**, enable **Kodek** and restart Lampa.

> `https://ihanatos.github.io/kodek-lampa/kodek.js` is the recommended permanent install link: GitHub Pages serves `HTTP 200` directly with `Access-Control-Allow-Origin: *`, so Lampa's Extensions screen displays a green **`200 Рабочий`** status on all browsers and Smart TVs and automatically delivers new updates from `main`.
> Alternative links:
> - Pinned version via jsDelivr CDN: `https://cdn.jsdelivr.net/gh/iHanatos/kodek-lampa@v1.2.0/kodek.js` (also shows `200 Рабочий`)
> - Direct GitHub Release download: `https://github.com/iHanatos/kodek-lampa/releases/latest/download/kodek.js` *(the script loads and works, though Lampa's browser XHR check displays `404` because GitHub Release redirects do not send CORS headers)*

**Without a CUB profile:** in Lampa open **Settings → Extensions → Add plugin**, paste `https://ihanatos.github.io/kodek-lampa/kodek.js` and confirm. Enable the plugin if needed and restart Lampa.

## Parser setup in Lampa

Kodek **never touches, reads, or modifies Lampa's Settings → Parser** and sends zero requests to hardcoded external parser addresses. It works strictly with whichever torrent parser is already configured in your Lampa (built-in Jackett/JacRed, Prowlarr, TorrServer, or third-party parser plugins) and does not add a separate settings screen or alter TorrServer settings.

For instant `ffprobe` audio track detection, simply configure any JacRed-compatible parser you prefer in **Lampa → Settings → Parser** (for example, **Parser type:** `Jackett`, **URL:** `https://jacred.su` or your own JacRed instance with `tracks` / `ffprobe` enabled).

## Usage

1. Open any movie or TV series card in Lampa and enter **Torrents**.
2. Open **Filters** (press the **Filters** button or Right arrow on your TV remote).
3. Choose **Аудиокодеки** (placed natively next to **Quality** and **Voice**).
4. Inside **Аудиокодеки** you can configure:
   - **Профиль телевизора (TV / Device preset):** pick your TV (e.g., **LG OLED 2025–2026 (G5 / C5 / B5 / M5)**) and Kodek automatically enables every codec supported by that TV while hiding torrents with unsupported codecs (such as DTS / DTS-HD MA / DTS:X / TrueHD).
   - **Связка с языком озвучки (Toggleable ON / OFF):** enable **«Учитывать язык озвучки (связка с кодеком)»** and check **Русский (RUS)** and/or **Английский (ENG)**. When enabled, Kodek verifies that a **supported codec exists specifically on an audio track of the chosen language** — so a torrent whose Russian track is DTS and whose AC3 track is only English is hidden for an LG G5 OLED + RUS user. Turn the switch OFF anytime to filter by codec regardless of language.
   - **15 individual audio codec switches** (with live verified counts), **Выбрать все**, and **Сбросить выбор**.
   - **Показывать непроверенные раздачи** — controls how torrents without `ffprobe` metadata are handled (**ON by default**; turn OFF for strict filtering).
   - **Допроверить непроверенные (TorrServer /ffp)** — optional on-demand header probe via your configured TorrServer (never downloads whole videos, uses `save_to_db: false` and cleans up temporary entries).
   - **Диагностика Kodek** — opens the built-in diagnostics modal covering active Lampa parser response stats, `ffprobe` coverage, InfoHash/Details URL identifiers, TorrServer `/ffp` status, codec counts, TV profile, language coupling stats, and cache metrics.
5. **Long-press (hold OK / right-click)** on any torrent card → **Аудиодорожки (Kodek)** to inspect every detected audio track with per-track `[✓]` / `[✕]` compatibility indicators.

## Built-in TV / Device Profiles

Presets automatically select supported codecs and exclude unsupported ones (and custom profiles can be registered via `Lampa.Kodek.registerDeviceProfile`):

| TV / Device Profile | Supported Codecs | Excluded Codecs |
| --- | --- | --- |
| **LG OLED 2025–2026 (G5 / C5 / B5 / M5)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA, DTS-HD HR, DTS:X, TrueHD |
| **LG OLED / NanoCell 2020–2022 (CX–G2)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA, DTS-HD HR, DTS:X, TrueHD |
| **LG OLED 2023–2024 (C3 / G3 / C4 / G4)** | AC3, E-AC3, AAC, AAC-LC, DTS, DTS-HD MA/HR, DTS:X, FLAC, Opus, Vorbis, PCM, MP3, MPEG | TrueHD (internal player) |
| **Samsung Smart TV (Tizen 2018–2026)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA/HR, DTS:X, TrueHD, MKV Opus |
| **Sony Bravia (Google TV / Android TV)** | Dolby (AC3/E-AC3), DTS family, AAC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | TrueHD (internal TV speakers) |
| **Hisense / TCL / Philips (no DTS)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA/HR, DTS:X, TrueHD |
| **Apple TV 4K (tvOS native player)** | AC3, E-AC3, AAC, AAC-LC, FLAC, PCM, MP3, MPEG | DTS family, TrueHD, Opus, Vorbis |
| **Dolby Digital only (AC3 / E-AC3)** | AC3, E-AC3 | All others (strict ARC / optical compatibility) |
| **Android TV + AVR / Soundbar (All)** | All 15 codecs (disables codec filtering) | None |

## Supported audio codecs & OR filtering logic

All 15 codecs can be combined freely (and extended via `Lampa.Kodek.registerCodec`):
`AC3 (Dolby Digital)` · `E-AC3 (Dolby Digital Plus)` · `AAC` · `AAC-LC` · `DTS` · `DTS-HD MA` · `DTS-HD HR` · `DTS:X` · `TrueHD (Dolby TrueHD)` · `FLAC` · `Opus` · `Vorbis` · `PCM` · `MP3` · `MPEG Audio`.

- **OR logic across all audio tracks:** if a container has both `DTS-HD MA` and `AC3`, it matches `AC3`.
- **Track-level language coupling (optional ON / OFF):** when ON for `RUS`, requires at least one single audio track that is **both** `RUS` **and** uses a supported codec.
- **All codecs selected** (or none selected, with language coupling OFF): filtering is disabled and all torrents are displayed.
- **Unknown codecs** (e.g., `wmapro`) are never assumed compatible.
- Torrents lacking `ffprobe` metadata are badged **«Не проверено»** on the card.
- All preferences (TV profile, codecs, language coupling, unverified mode) persist across Lampa restarts in `Lampa.Storage` and work alongside Lampa's native Quality, Voice, HDR, Dolby Vision, Subtitles, Season, Tracker, Year, 3D filters, and sorting.

## Active Parser & `ffprobe` data priority

Verified against `immisterio/jacred-fdb` source code, `https://jacred.su/connect`, `yumata/lampa-source`, and live `http://lampa.mx/app.min.js`:

- **Strictly zero-touch on Lampa's Parser settings:** Kodek never calls `Lampa.Storage.field` or `Lampa.Storage.set` on any parser key (`jackett_url`, `jackett_key`, `prowlarr_url`, `parser_torrent_type`, `parser_use_link`, `parser_use`) and never sends background HTTP requests to hardcoded parser URLs. It passively observes responses returned by whichever parser is active in Lampa (even if another parser plugin replaces `Lampa.Parser.get` after Kodek initializes).
- **JacRed Jackett JSON API (`GET /api/v2.0/indexers/{status}/results`):** when your configured parser is JacRed (e.g., `https://jacred.su` or self-hosted `jacred-fdb`), Lampa's standard torrent search response already embeds `ffprobe: ffStream[]` arrays from `TracksDB` (`~82–98%` of torrents).

**Source priority:**
1. **Direct `ffprobe` from your active Lampa parser** + compact local LRU cache (capped at 400 entries / 120 KB so Smart TV `localStorage` is never pressured) — zero extra parser requests, instant analysis.
2. **Optional TorrServer `/ffp/{hash}/{id}`**: automatic read-only check for torrents already loaded on your TorrServer, plus manual on-demand container-header probing (`save_to_db: false`, no full video download).

## Verification results on real JacRed responses (753 torrents)

Verified across **753 real torrents** (2,487 audio tracks) using JacRed's Jackett API response schema (`/api/v2.0/indexers/all/results`):

| Query | Total | Verified (`ffprobe`) | Unverified | Audio tracks | AC3 \| E-AC3 (strict / +unv) | LG G5 OLED (any lang) | LG G5 OLED + RUS | Hidden by RUS coupling | DTS-only hidden (AC3+E-AC3) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The Matrix (1999) | 132 | 113 (86%) | 19 | 603 | 101 / 120 | 109 | 75 | 34 | 3 |
| Dune: Part Two (2024) | 165 | 159 (96%) | 6 | 654 | 145 / 151 | 157 | 101 | 56 | 0 |
| Oppenheimer (2023) | 127 | 124 (98%) | 3 | 381 | 101 / 104 | 124 | 77 | 47 | 0 |
| Breaking Bad (TV) | 193 | 167 (87%) | 26 | 495 | 123 / 149 | 154 | 81 | 73 | 13 |
| Interstellar (2014) | 136 | 112 (82%) | 24 | 354 | 98 / 122 | 107 | 57 | 50 | 5 |
| **Total** | **753** | **675 (89.6%)** | **78 (10.4%)** | **2,487** | **568 / 646** | **651** | **391** | **260** | **21** |

In *Breaking Bad*, **8 real releases** had Russian audio **only in DTS** alongside English AC3/E-AC3 — with **LG G5 OLED + RUS** enabled, all 8 were automatically excluded so the TV never opens a silent Russian track.

Run all 23 automated tests (ES5 Smart TV compatibility, TV profiles, RUS/ENG coupling, unit tests, Lampa runtime integration, and 753 real torrents):

```bash
node tests/test_kodek.js
```

## Known limitations

- **JacRed `ffStream` omits FFprobe's `profile` field:** `Models/Tracks/ffStream.cs` does not serialize `profile`. Select **`AAC`** to match all AAC tracks (**`AAC-LC`** matches tracks where `profile: "LC"` is supplied via TorrServer `/ffp` or stream tags). **`DTS-HD MA`** is reliably detected via FFmpeg DCA integer `sample_fmt` (`s16p`/`s32p`, 100% correlated across all 488 DTS streams tested) and container track tags; **`DTS:X`** without `profile` relies on stream tags or TorrServer `/ffp`.
- **Unverified releases (~10%):** older/low-seed/DVD torrents lacking `TracksDB` entries are marked **«Не проверено»** and never guessed from titles.
- **Tracks missing language tags:** when **Language coupling** is ON, audio streams that have neither ISO `tags.language` nor a recognizable language in `tags.title` do not match `RUS`/`ENG`; switching language coupling OFF includes them again whenever their codec matches.
- **Browser HTTPS → HTTP TorrServer CORS:** browser-hosted HTTPS Lampa cannot call a plain HTTP local TorrServer due to Mixed Content/CORS (Android TV native bridge and HTTP Lampa are unaffected).
- **Multi-episode series packs:** JacRed probes a single representative video file per torrent.

## Platforms & Privacy

- **ES5 standalone bundle (`kodek.js`):** zero external dependencies, compatible with Android TV, LG webOS (including LG G5 / webOS 25), Samsung Tizen, Apple TV, desktop, and web browsers.
- **Zero personal data:** no telemetry, no credentials, no external analytics; selected TV profile, codecs, language preferences, and the compact LRU cache stay exclusively in `Lampa.Storage` on your device.

## License and disclaimer

Kodek is free to install and use personally, and sharing the unmodified `kodek.js` release file is permitted. Copyright belongs to Hanatos; copying, modifying, forking, or publishing derivative builds requires prior written permission via [issues](https://github.com/iHanatos/kodek-lampa/issues). Kodek is not affiliated with Lampa, JacRed, or TorrServer. Full terms are in [LICENSE](LICENSE).

## Support the author

Support is voluntary: the plugin stays free and fully functional without it.

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR code for supporting the author" width="180"></a>
  <br>
  <a href="https://www.donationalerts.com/r/hanatos">https://www.donationalerts.com/r/hanatos</a>
</p>

## Files

- [`kodek.js`](kodek.js) — standalone Lampa plugin (installable via CUB or directly in Lampa).
- [`LICENSE`](LICENSE) — license agreement and disclaimer (Russian and English).
- [`assets/cover.svg`](assets/cover.svg) · [`assets/cover-en.svg`](assets/cover-en.svg) — Russian and English cover images.
- [`tests/test_kodek.js`](tests/test_kodek.js) — automated unit, Lampa runtime, and JacRed API test suite.
- [`tests/fixtures/jacred_live_snapshot.json`](tests/fixtures/jacred_live_snapshot.json) · [`tests/live_test_report.json`](tests/live_test_report.json) — JacRed test dataset and verification report.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CHANGELOG.ru.md`](CHANGELOG.ru.md) — version history (English / Russian).
- [`README.md`](README.md) · [`README.ru.md`](README.ru.md) — documentation (English / Russian).

---

<p align="center">
  Created by <a href="https://github.com/iHanatos">Hanatos</a> · <a href="https://github.com/iHanatos/kodek-lampa">github.com/iHanatos/kodek-lampa</a><br>
  Support the author: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a> (voluntary)<br>
  <sub>Kodek is free to use, but the plugin code is copyrighted by its author — modifying it or releasing your own builds requires the author's permission (<a href="LICENSE">LICENSE</a>). Provided as is, without warranty. Kodek is not affiliated with Lampa, JacRed, or TorrServer.</sub>
</p>
