# Changelog

All notable changes to **Kodek for Lampa** are documented in this file.
Russian version: [CHANGELOG.ru.md](CHANGELOG.ru.md) · Repository: [iHanatos/kodek-lampa](https://github.com/iHanatos/kodek-lampa)

## [1.2.0] — 2026-12-20

### Changed

- **Zero-touch guarantee on Lampa's Settings → Parser:** completely removed all reads of Lampa parser settings (`jackett_url`, `jackett_key`, `jackett_url_two`, `jackett_key_two`, `parser_torrent_type`, `parser_use_link`), hardcoded external parser URLs, URL rewriting, and background secondary parser HTTP requests from `kodek.js`. Kodek now operates strictly on results returned by whichever parser is configured in your Lampa.
- **Full compatibility with third-party parser plugins:** passive `Lampa.Parser.get` observation now automatically adapts even if another parser plugin replaces `Lampa.Parser.get` after Kodek initializes, while passing non-torrent calls and error callbacks through untouched.
- **Smart TV `localStorage` quota protection:** capped the persistent codec cache at 400 entries and 120 KB serialized size so it can never pressure `localStorage` quota or interfere with Lampa's own saved settings on webOS / Tizen TVs.
- **Cleaned up Diagnostics modal:** Section 1 now reports the active Lampa parser response without reading parser settings or pinging external parser endpoints.

## [1.1.0] — 2026-12-20

### Added

- **TV / Device Codec Profiles («Профиль телевизора»)** right inside **Filters → Аудиокодеки**, including:
  - **LG OLED 2025–2026 (G5 / C5 / B5 / M5)** — automatically excludes DTS / DTS-HD MA / DTS-HD HR / DTS:X and internal TrueHD, keeping all TV-compatible codecs (`AC3`, `E-AC3`, `AAC`, `AAC-LC`, `FLAC`, `Opus`, `Vorbis`, `PCM`, `MP3`, `MPEG`).
  - **LG OLED / NanoCell 2020–2022 (CX–G2)**, **LG OLED 2023–2024 (C3–G4)**, **Samsung Smart TV (Tizen)**, **Sony Bravia (Google TV)**, **Hisense / TCL / Philips (no DTS)**, **Apple TV 4K**, **Dolby Digital only (AC3 / E-AC3)**, and **Android TV + AVR (all codecs)**.
  - Runtime extensibility via `Lampa.Kodek.registerDeviceProfile(def)`.
- **Toggleable Track-Level Language + Codec Coupling («Учитывать язык озвучки (связка с кодеком)»)** for **Russian (`RUS`)** and **English (`ENG`)**:
  - Can be turned ON/OFF in one click right inside **Аудиокодеки**.
  - Checks every single audio stream in `ffprobe` so a torrent passes only when a supported codec exists **on the same track** as the selected language (e.g., hiding releases where Russian is DTS-only and AC3 is English-only on an LG G5 OLED).
  - Live per-language torrent counts, smart green badge highlighting restricted to language-matched tracks, `[✓]` / `[✕]` per-track indicators in the Track Inspector, and language-mismatch counters in Diagnostics.

### Changed

- **Switched default public JacRed host to `https://jacred.su`** across the plugin, tests, and documentation.
- **Recommended permanent install link is now GitHub Pages** (`https://ihanatos.github.io/kodek-lampa/kodek.js`), which serves `HTTP 200` with `Access-Control-Allow-Origin: *` so Lampa's Extensions screen displays a green `200 Рабочий` status without CORS errors.
- **Bumped persistent cache key to `kodek_codec_cache_v2`** to store normalized per-track language codes alongside codecs.

## [1.0.0] — 2026-12-20

### Added

- **Native «Аудиокодеки» filter inside Lampa's Torrents «Фильтры» menu** via `Lampa.Select.listener` (`preshow`), `Lampa.Component` wrapper, and `Lampa.Parser.get` observer — no Lampa source modification and no separate settings screen.
- **15 audio codecs with independent toggles & OR logic across all container audio tracks**: `AC3`, `E-AC3`, `AAC`, `AAC-LC`, `DTS`, `DTS-HD MA`, `DTS-HD HR`, `DTS:X`, `TrueHD`, `FLAC`, `Opus`, `Vorbis`, `PCM`, `MP3`, `MPEG Audio` (plus runtime extensibility via `Lampa.Kodek.registerCodec`).
- **Select All / Reset controls & persistent selection** saved across Lampa sessions in `Lampa.Storage`; composes cleanly with native Quality, Voice, HDR, Dolby Vision, Subtitles, Season, Tracker, Year, 3D filters, and sorting.
- **Multi-tier ffprobe metadata pipeline**: direct `ffprobe` from JacRed Jackett API, async secondary JacRed correlation by InfoHash / Details URL, and optional TorrServer `/ffp/{hash}/{id}` read-only & on-demand header probing.
- **Unverified torrent handling** («Не проверено» badge + Show/Hide toggle), card codec badges, Long-press Track Inspector, built-in Diagnostics modal, two-level LRU cache, and automated test suite verified on 753 real torrents (2,487 audio tracks).
