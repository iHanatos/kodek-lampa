<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/language-English-6D4AFF?style=for-the-badge&labelColor=211F36" alt="English (current)"></a>
  <a href="README.ru.md"><img src="https://img.shields.io/badge/language-%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-6B7280?style=for-the-badge&labelColor=211F36" alt="Русский"></a>
  <img src="https://img.shields.io/badge/version-1.0.0-F48C68?style=for-the-badge&labelColor=211F36" alt="Version 1.0.0">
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
  Native <strong>Audio Codecs</strong> filter inside Lampa's torrent search powered by real <code>ffprobe</code> metadata from JacRed.<br>
  Exclude unsupported codecs like DTS / DTS-HD MA / DTS:X on your TV — analyzes every audio track, never guesses from titles.
</p>

<p align="center">
  <strong>Author: Hanatos</strong> · <strong>Version 1.0.0</strong> · <a href="CHANGELOG.md">Changelog</a> · <a href="https://github.com/iHanatos/kodek-lampa">GitHub</a>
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
> - Pinned version via jsDelivr CDN: `https://cdn.jsdelivr.net/gh/iHanatos/kodek-lampa@v1.0.0/kodek.js` (also shows `200 Рабочий`)
> - Direct GitHub Release download: `https://github.com/iHanatos/kodek-lampa/releases/latest/download/kodek.js` *(note: the script loads and works, but Lampa's browser XHR health-check shows `404` in Extensions because GitHub Release redirects do not send CORS headers)*

**Without a CUB profile:** in Lampa open **Settings → Extensions → Add plugin**, paste `https://ihanatos.github.io/kodek-lampa/kodek.js` and confirm. Enable the plugin if needed and restart Lampa.

## Parser setup in Lampa

Kodek works out of the box with Lampa's native JacRed parser — no separate settings screen is added and no TorrServer settings are modified.

Make sure **Settings → Parser** in Lampa is set to:
- **Parser type:** `Jackett`
- **URL:** `jac.red` (or your self-hosted JacRed instance with `tracks` / `ffprobe` enabled)

## Usage

1. Open any movie or TV series card in Lampa and enter **Torrents**.
2. Open **Filters** (press the **Filters** button or Right arrow on your TV remote).
3. Choose **Аудиокодеки** (placed natively next to **Quality** and **Voice**).
4. Toggle one or more supported codecs for your TV (for example, **AC3 (Dolby Digital)** and **E-AC3 (Dolby Digital Plus)**):
   - **Выбрать все** — checks all 15 codecs (disables audio filtering and shows all torrents).
   - **Сбросить выбор** — unchecks all codecs (disables audio filtering and shows all torrents).
   - **15 audio codec switches** — each displays live match counts across verified torrents in the current search.
   - **Показывать непроверенные раздачи** — controls how torrents without `ffprobe` metadata are handled (**ON by default** so potentially compatible content is not lost; turn OFF for strict filtering).
   - **Допроверить непроверенные (TorrServer /ffp)** — optional on-demand header probe via your configured TorrServer (never downloads whole videos, uses `save_to_db: false` and cleans up temporary entries).
   - **Диагностика Kodek** — opens the built-in diagnostics modal covering JacRed API status, `ffprobe` coverage, cross-API correlation, codec counts, filter state, and cache metrics.
5. **Long-press (hold OK)** on any torrent card → **Аудиодорожки (Kodek)** to inspect every detected audio track (`index`, codec, channels, bitrate, language, container track title, metadata source).

## Supported audio codecs & OR filtering logic

All 15 codecs can be combined freely (and additional codecs can be registered via `Lampa.Kodek.registerCodec`):

- `AC3 (Dolby Digital)` · `E-AC3 (Dolby Digital Plus)` · `AAC` · `AAC-LC`
- `DTS` · `DTS-HD MA` · `DTS-HD HR` · `DTS:X`
- `TrueHD (Dolby TrueHD)` · `FLAC` · `Opus` · `Vorbis` · `PCM` · `MP3` · `MPEG Audio`

Filtering uses **OR logic** across **every audio track** in the media container:
- **AC3 + E-AC3 selected:** shows every torrent containing at least one `AC3` or `E-AC3` audio track. A multi-track MKV with both `DTS-HD MA` and `AC3` is **kept**; a torrent with only `DTS` tracks is **hidden**.
- **AC3 only selected:** shows strictly torrents containing an `AC3` track.
- **All codecs selected** (or none selected): filtering is disabled and all torrents are displayed.
- **DTS only selected:** shows strictly torrents containing a `DTS` track.
- **Unknown codecs** (e.g., `wmapro`) are never assumed compatible and are excluded while filtering is active.
- Torrents lacking `ffprobe` metadata are explicitly badged **«Не проверено»** (Unverified) on the torrent card.
- Selected codecs and unverified handling persist automatically across Lampa restarts in `Lampa.Storage` and compose cleanly with native Quality, Voice, HDR, Dolby Vision, Subtitles, Season, Tracker, Year, 3D filters, and sorting.

## JacRed API research & data priority

Verified directly against `immisterio/jacred-fdb` source code, `yumata/lampa-source`, live `http://lampa.mx/app.min.js`, and live `https://jac.red` (v4.5.2):

| Endpoint / Host | Empirical result |
| --- | --- |
| `https://jacred.red/` | `NXDOMAIN` (domain does not exist in DNS). The active public JacRed domain is **`https://jac.red`** (Lampa's `parser.js` also maps `jacred.xyz` → `jac.red`). |
| `GET /api/v1.0/conf` | `200 OK` — `{"jacred":true,"configured":false,"apikey":true,"version":"4.5.2"}`. |
| `GET /api/v1.0/trackers` | `200 OK` — list of 24+ indexed trackers. |
| `GET /api/v1.0/torrents` | Returns `404 Not Found` on public `https://jac.red`; in `immisterio/jacred-fdb` (`TorrentQueryService.cs`), it also omits `ffprobe`. |
| `GET /api/v2.0/indexers/{status}/results` | `200 OK` **without auth (`apikey=`)** — the Jackett-compatible endpoint Lampa natively calls already embeds full `ffprobe: ffStream[]` arrays from `TracksDB` for ~82–98% of results. |

**Source priority:**
1. **Direct `ffprobe` from JacRed Jackett API** (zero extra requests, instant analysis).
2. **Async secondary JacRed API enrichment** (only when primary search results came from a non-JacRed parser such as Prowlarr/Jackett/TorrServer or a secondary `jackett_url_two` is configured), correlated strictly by real **BitTorrent InfoHash** (Hex v1, Base32→Hex, BTMH v2) and normalized tracker `Details` URL — never sends duplicate requests to an already-queried JacRed host.
3. **Optional TorrServer `/ffp/{hash}/{id}`**: automatic read-only check for torrents already loaded on the user's TorrServer, plus manual on-demand header probing without downloading whole videos.

## Real-world test results (`https://jac.red` v4.5.2)

Tested across **753 real torrents** and **2,487 audio tracks** returned by live `https://jac.red/api/v2.0/indexers/all/results`:

| Query | Total | Verified (`ffprobe`) | Unverified | Audio tracks | AC3 \| E-AC3 (strict / +unv) | AC3 only (strict) | DTS Core only (strict) | DTS-only hidden by AC3+E-AC3 | Mixed DTS+AC3 preserved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The Matrix (1999) | 132 | 113 (86%) | 19 | 603 | 101 / 120 | 99 | 28 | 3 | 28 |
| Dune: Part Two (2024) | 165 | 159 (96%) | 6 | 654 | 145 / 151 | 134 | 1 | 0 | 2 |
| Oppenheimer (2023) | 127 | 124 (98%) | 3 | 381 | 101 / 104 | 95 | 7 | 0 | 28 |
| Breaking Bad (TV) | 193 | 167 (87%) | 26 | 495 | 123 / 149 | 123 | 27 | 13 | 35 |
| Interstellar (2014) | 136 | 112 (82%) | 24 | 354 | 98 / 122 | 96 | 18 | 5 | 32 |
| **Total** | **753** | **675 (89.6%)** | **78 (10.4%)** | **2,487** | **568 / 646** | **547** | **81** | **21** | **125** |

Run the full automated suite (20 tests, including ES5 Smart TV compatibility, unit tests, Lampa runtime integration, and all 753 real torrents):

```bash
node tests/test_kodek.js
```

## Known limitations

- **JacRed `ffStream` omits FFprobe's `profile` field:** `Models/Tracks/ffStream.cs` does not serialize `profile`. For standard `jac.red` results, select **`AAC`** to match all AAC tracks (**`AAC-LC`** matches tracks where `profile: "LC"` is supplied via TorrServer `/ffp` or stream tags). **`DTS-HD MA`** is reliably detected via FFmpeg DCA integer `sample_fmt` (`s16p`/`s32p`, 100% correlated across all 488 live DTS streams tested) and container track tags; **`DTS:X`** without `profile` relies on stream tags or TorrServer `/ffp`.
- **Unverified releases (~10%):** older/low-seed/DVD torrents lacking `TracksDB` entries on JacRed are marked **«Не проверено»** and never guessed from titles.
- **Public `jac.red` rate-limiting:** repeated automated bursts from one IP can trigger nginx `403` / connection resets. Kodek avoids redundant requests, caches verified hashes for 14 days (up to 1,500 LRU entries), and applies a 60-second host circuit breaker.
- **Browser HTTPS → HTTP TorrServer CORS:** browser-hosted HTTPS Lampa cannot call a plain HTTP local TorrServer due to Mixed Content/CORS (Android TV native bridge and HTTP Lampa are unaffected).
- **Multi-episode series packs:** JacRed probes a single representative video file per torrent.

## Platforms & Privacy

- **ES5 standalone bundle (`kodek.js`):** zero external dependencies, compatible with Android TV, LG webOS, Samsung Tizen, Apple TV, desktop, and web browsers.
- **Zero personal data:** no telemetry, no credentials, no external analytics; selected codecs and the compact LRU cache stay exclusively in `Lampa.Storage` on your device.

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
- [`tests/test_kodek.js`](tests/test_kodek.js) — automated unit, Lampa runtime, and real JacRed API test suite.
- [`tests/fixtures/jacred_live_snapshot.json`](tests/fixtures/jacred_live_snapshot.json) · [`tests/live_test_report.json`](tests/live_test_report.json) — captured real `jac.red` payloads and verification report.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CHANGELOG.ru.md`](CHANGELOG.ru.md) — version history (English / Russian).
- [`README.md`](README.md) · [`README.ru.md`](README.ru.md) — documentation (English / Russian).

---

<p align="center">
  Created by <a href="https://github.com/iHanatos">Hanatos</a> · <a href="https://github.com/iHanatos/kodek-lampa">github.com/iHanatos/kodek-lampa</a><br>
  Support the author: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a> (voluntary)<br>
  <sub>Kodek is free to use, but the plugin code is copyrighted by its author — modifying it or releasing your own builds requires the author's permission (<a href="LICENSE">LICENSE</a>). Provided as is, without warranty. Kodek is not affiliated with Lampa, JacRed, or TorrServer.</sub>
</p>
