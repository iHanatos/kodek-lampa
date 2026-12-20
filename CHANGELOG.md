# Changelog

All notable changes to **Kodek for Lampa** are documented in this file.
Russian version: [CHANGELOG.ru.md](CHANGELOG.ru.md) · Repository: [iHanatos/kodek-lampa](https://github.com/iHanatos/kodek-lampa)

## [1.0.0] — 2026-12-20

### Added

- **Native «Аудиокодеки» filter inside Lampa's Torrents «Фильтры» menu** via `Lampa.Select.listener` (`preshow`), `Lampa.Component` wrapper, and `Lampa.Parser.get` observer — no Lampa source modification and no separate settings screen.
- **15 audio codecs with independent toggles & OR logic across all container audio tracks**: `AC3`, `E-AC3`, `AAC`, `AAC-LC`, `DTS`, `DTS-HD MA`, `DTS-HD HR`, `DTS:X`, `TrueHD`, `FLAC`, `Opus`, `Vorbis`, `PCM`, `MP3`, `MPEG Audio` (plus runtime extensibility via `Lampa.Kodek.registerCodec`).
- **Select All / Reset controls & persistent selection** saved across Lampa sessions in `Lampa.Storage`; composes cleanly with native Quality, Voice, HDR, Dolby Vision, Subtitles, Season, Tracker, Year, 3D filters, and sorting.
- **Multi-tier ffprobe metadata pipeline**:
  1. Direct `ffprobe` streams from JacRed's Jackett JSON API (`/api/v2.0/indexers/{status}/results`).
  2. Async secondary JacRed enrichment correlated strictly by BitTorrent InfoHash (Hex v1, Base32→Hex, BTMH v2) and normalized tracker `Details` URL (with zero duplicate requests to an already-queried JacRed host).
  3. Optional TorrServer `/ffp/{hash}/{id}` read-only enrichment and on-demand header probe (`save_to_db: false` + cleanup, never downloads whole video files).
- **Unverified torrent handling**: torrents without `ffprobe` are explicitly badged **«Не проверено»** and governed by a Show/Hide toggle (enabled by default). Unknown codecs are never assumed compatible.
- **Torrent card codec badges & Long-press Audio Track Inspector** (`Аудиодорожки (Kodek)`).
- **Built-in Diagnostics modal** (`Диагностика Kodek`) showing JacRed connectivity, `ffprobe` coverage, cross-API correlation, codec histogram, filter state, and LRU cache stats.
- **Two-level LRU cache** (memory + `Lampa.Storage`, up to 1,500 entries, 14-day TTL for verified hashes), concurrency limiter, timeouts, and 60-second host circuit breaker.
- **Permanent GitHub Release install link** (`releases/latest/download/kodek.js`) with automated GitHub Actions release asset upload and jsDelivr cache purge workflows.
- **Automated test suite (`tests/test_kodek.js`)** verified against 753 real torrents (2,487 audio tracks) from `https://jac.red` v4.5.2.
