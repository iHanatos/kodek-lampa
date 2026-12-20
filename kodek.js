(function () {
    'use strict';

    if (typeof window !== 'undefined' && window.kodek_plugin_loaded) {
        return;
    }
    if (typeof window !== 'undefined') {
        window.kodek_plugin_loaded = true;
    }

    var PLUGIN_NAME = 'Kodek';
    var PLUGIN_VERSION = '1.2.0';
    var PLUGIN_COMPONENT = 'kodek';

    var STORAGE_KEYS = {
        SELECTED: 'kodek_selected_codecs',
        SHOW_UNVERIFIED: 'kodek_show_unverified',
        DEVICE_PROFILE: 'kodek_device_profile',
        LANG_COUPLING: 'kodek_lang_coupling',
        LANG_SELECTED: 'kodek_lang_selected',
        CACHE: 'kodek_codec_cache_v2',
        DEBUG: 'kodek_debug_mode'
    };

    var CACHE_CONFIG = {
        MAX_ENTRIES: 400,
        MAX_BYTES: 120 * 1024,                      // 120 KB cap to never pressure Smart TV localStorage
        VERIFIED_TTL_MS: 14 * 24 * 60 * 60 * 1000,  // 14 days
        UNVERIFIED_TTL_MS: 30 * 60 * 1000,          // 30 minutes
        HOST_BACKOFF_MS: 60 * 1000                  // 60 seconds circuit breaker on unreachable host
    };

    var NETWORK_CONFIG = {
        TORRSERVER_STATUS_TIMEOUT_MS: 4500,
        TORRSERVER_FFP_TIMEOUT_MS: 12000,
        MAX_CONCURRENT_REQUESTS: 2,
        MAX_MANUAL_PROBE_ITEMS: 10
    };

    var BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    /**
     * Extensible audio codec registry.
     * New codecs can be added here or at runtime via Lampa.Kodek.registerCodec(def).
     */
    var CODEC_REGISTRY = [
        { id: 'ac3',        title: 'AC3 (Dolby Digital)',         short: 'AC3',       group: 'dolby' },
        { id: 'eac3',       title: 'E-AC3 (Dolby Digital Plus)',  short: 'E-AC3',     group: 'dolby' },
        { id: 'aac',        title: 'AAC',                         short: 'AAC',       group: 'aac'   },
        { id: 'aac_lc',     title: 'AAC-LC',                      short: 'AAC-LC',    group: 'aac'   },
        { id: 'dts',        title: 'DTS',                         short: 'DTS',       group: 'dts'   },
        { id: 'dts_hd_ma',  title: 'DTS-HD MA',                   short: 'DTS-HD MA', group: 'dts'   },
        { id: 'dts_hd_hr',  title: 'DTS-HD HR',                   short: 'DTS-HD HR', group: 'dts'   },
        { id: 'dts_x',      title: 'DTS:X',                       short: 'DTS:X',     group: 'dts'   },
        { id: 'truehd',     title: 'TrueHD (Dolby TrueHD)',       short: 'TrueHD',    group: 'dolby' },
        { id: 'flac',       title: 'FLAC',                        short: 'FLAC',      group: 'lossless' },
        { id: 'opus',       title: 'Opus',                        short: 'Opus',      group: 'open'  },
        { id: 'vorbis',     title: 'Vorbis',                      short: 'Vorbis',    group: 'open'  },
        { id: 'pcm',        title: 'PCM',                         short: 'PCM',       group: 'lossless' },
        { id: 'mp3',        title: 'MP3',                         short: 'MP3',       group: 'mpeg'  },
        { id: 'mpeg_audio', title: 'MPEG Audio',                  short: 'MPEG',      group: 'mpeg'  }
    ];

    var CODEC_MAP = {};
    var CUSTOM_MATCHERS = [];

    function rebuildCodecMap() {
        CODEC_MAP = {};
        for (var i = 0; i < CODEC_REGISTRY.length; i++) {
            CODEC_MAP[CODEC_REGISTRY[i].id] = CODEC_REGISTRY[i];
        }
    }
    rebuildCodecMap();

    /**
     * Built-in TV / device audio codec compatibility presets.
     * Selecting a TV profile automatically applies its supported codecs and hides unsupported ones.
     * Extensible at runtime via Lampa.Kodek.registerDeviceProfile(def).
     */
    var DEVICE_PROFILES = [
        {
            id: 'lg_oled_2025',
            title: 'LG OLED 2025–2026 (G5 / C5 / B5 / M5)',
            short: 'LG G5/C5',
            description: 'webOS 25+: без DTS / DTS-HD / DTS:X и внутреннего TrueHD',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'lg_oled_2020_2022',
            title: 'LG OLED / NanoCell 2020–2022 (CX / C1 / G1 / C2 / G2)',
            short: 'LG CX–G2',
            description: 'webOS 5–22: без DTS / DTS-HD / DTS:X и внутреннего TrueHD',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'lg_oled_2023_2024',
            title: 'LG OLED 2023–2024 (C3 / G3 / C4 / G4)',
            short: 'LG C3–G4',
            description: 'webOS 23–24: поддержка Dolby и DTS, без внутреннего TrueHD',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'dts', 'dts_hd_ma', 'dts_hd_hr', 'dts_x', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'samsung_tizen',
            title: 'Samsung Smart TV (Tizen: QLED / Neo QLED / S90 / S95)',
            short: 'Samsung',
            description: 'Tizen 2018+: без DTS / DTS-HD / DTS:X, TrueHD и MKV Opus',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'flac', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'sony_bravia',
            title: 'Sony Bravia (Google TV / Android TV)',
            short: 'Sony Bravia',
            description: 'Поддержка Dolby и DTS, без внутреннего декодирования TrueHD',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'dts', 'dts_hd_ma', 'dts_hd_hr', 'dts_x', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'hisense_tcl_nodts',
            title: 'Hisense / TCL / Philips (ТВ без DTS)',
            short: 'ТВ без DTS',
            description: 'Без DTS / DTS-HD / DTS:X и TrueHD · AC3, E-AC3, AAC, FLAC, Opus, PCM, MP3',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'apple_tv_native',
            title: 'Apple TV 4K (tvOS — встроенный плеер)',
            short: 'Apple TV',
            description: 'Без DTS, TrueHD, Opus и Vorbis · AC3, E-AC3, AAC, FLAC, PCM, MP3',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'flac', 'pcm', 'mp3', 'mpeg_audio']
        },
        {
            id: 'dolby_only',
            title: 'Только Dolby Digital (AC3 / E-AC3 — саундбар / ARC)',
            short: 'AC3 / E-AC3',
            description: 'Максимальная совместимость 5.1 / Atmos по ARC и оптике',
            codecs: ['ac3', 'eac3']
        },
        {
            id: 'avr_all',
            title: 'Android TV + Ресивер / Саундбар (все форматы)',
            short: 'Все кодеки',
            description: 'Поддерживаются все 15 кодеков (отключает фильтрацию по кодекам)',
            codecs: ['ac3', 'eac3', 'aac', 'aac_lc', 'dts', 'dts_hd_ma', 'dts_hd_hr', 'dts_x', 'truehd', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio']
        }
    ];

    var DEVICE_PROFILE_MAP = {};

    function rebuildDeviceProfileMap() {
        DEVICE_PROFILE_MAP = {};
        for (var i = 0; i < DEVICE_PROFILES.length; i++) {
            DEVICE_PROFILE_MAP[DEVICE_PROFILES[i].id] = DEVICE_PROFILES[i];
        }
    }
    rebuildDeviceProfileMap();

    /**
     * Supported audio track languages for track-level codec+language coupling.
     */
    var SUPPORTED_LANGUAGES = [
        { id: 'rus', title: 'Русский (RUS)',    short: 'RUS' },
        { id: 'eng', title: 'Английский (ENG)', short: 'ENG' }
    ];

    var LANGUAGE_MAP = {
        rus: SUPPORTED_LANGUAGES[0],
        eng: SUPPORTED_LANGUAGES[1]
    };

    // =========================================================================
    // Utilities & Safe Logging
    // =========================================================================

    function getLampa() {
        return typeof window !== 'undefined' ? window.Lampa : null;
    }

    function isArray(v) {
        return Object.prototype.toString.call(v) === '[object Array]';
    }

    function hasOwn(obj, key) {
        return Object.prototype.hasOwnProperty.call(obj, key);
    }

    function trimStr(s) {
        return typeof s === 'string' ? s.replace(/^\s+|\s+$/g, '') : '';
    }

    function uniqueStrings(arr) {
        var out = [];
        var seen = {};
        if (!isArray(arr)) return out;
        for (var i = 0; i < arr.length; i++) {
            var val = arr[i];
            if (typeof val === 'string' && val && !seen[val]) {
                seen[val] = true;
                out.push(val);
            }
        }
        return out;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function shortText(text, maxLen) {
        text = String(text || '');
        if (!maxLen || text.length <= maxLen) return text;
        return text.slice(0, maxLen - 1) + '…';
    }

    function parseBitrate(val) {
        if (typeof val === 'number' && !isNaN(val)) return val;
        if (typeof val !== 'string' || !val) return 0;
        var n = parseInt(val.replace(/[^\d]/g, ''), 10);
        return isNaN(n) ? 0 : n;
    }

    var diagLogBuffer = [];
    var MAX_DIAG_LOGS = 80;

    function isDebugEnabled() {
        var L = getLampa();
        if (!L || !L.Storage) return false;
        return !!L.Storage.get(STORAGE_KEYS.DEBUG, false);
    }

    function setDebugEnabled(flag) {
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.DEBUG, !!flag);
        }
    }

    function logEvent(level, message, details) {
        var entry = {
            time: Date.now(),
            level: level,
            message: message,
            details: details || null
        };
        diagLogBuffer.push(entry);
        if (diagLogBuffer.length > MAX_DIAG_LOGS) {
            diagLogBuffer.shift();
        }
        if (level === 'error' || level === 'warn' || isDebugEnabled()) {
            try {
                if (typeof console !== 'undefined') {
                    var fn = console[level] || console.log;
                    if (details !== undefined) fn.call(console, '[' + PLUGIN_NAME + ']', message, details);
                    else fn.call(console, '[' + PLUGIN_NAME + ']', message);
                }
            } catch (e) {}
        }
    }

    // =========================================================================
    // Torrent Identifiers & Cross-API Correlation
    // =========================================================================

    function base32ToHex(base32) {
        var clean = String(base32 || '').toUpperCase().replace(/=+$/, '');
        var bits = 0;
        var value = 0;
        var hex = '';
        for (var i = 0; i < clean.length; i++) {
            var idx = BASE32_ALPHABET.indexOf(clean.charAt(i));
            if (idx === -1) return '';
            value = (value << 5) | idx;
            bits += 5;
            if (bits >= 8) {
                var byteVal = (value >>> (bits - 8)) & 0xff;
                bits -= 8;
                hex += (byteVal < 16 ? '0' : '') + byteVal.toString(16);
            }
        }
        return hex.toLowerCase();
    }

    /**
     * Extracts normalized lowercase BitTorrent InfoHash from a Magnet URI or raw hash string.
     * Supports:
     * - 40-char Hex BTIH (v1)
     * - 32-char Base32 BTIH (v1 -> converted to 40-char Hex)
     * - 64-char Hex BTMH (v2, urn:btmh:1220...)
     */
    function extractInfoHash(magnetOrHash) {
        if (!magnetOrHash || typeof magnetOrHash !== 'string') return '';
        var str = trimStr(magnetOrHash);

        // Raw 40-char hex infohash
        if (/^[0-9a-f]{40}$/i.test(str)) {
            return str.toLowerCase();
        }

        // Standard magnet xt=urn:btih:<40-hex>
        var hexMatch = str.match(/xt=urn:btih:([0-9a-f]{40})(?:[^0-9a-f]|$)/i);
        if (hexMatch && hexMatch[1]) {
            return hexMatch[1].toLowerCase();
        }

        // Base32 magnet xt=urn:btih:<32-base32>
        var b32Match = str.match(/xt=urn:btih:([A-Z2-7]{32})(?:[^A-Z2-7]|$)/i);
        if (b32Match && b32Match[1]) {
            var decoded = base32ToHex(b32Match[1]);
            if (decoded.length === 40) return decoded;
        }

        // BitTorrent v2 multihash xt=urn:btmh:1220<64-hex>
        var v2Match = str.match(/xt=urn:btmh:1220([0-9a-f]{64})(?:[^0-9a-f]|$)/i);
        if (v2Match && v2Match[1]) {
            return v2Match[1].toLowerCase();
        }

        return '';
    }

    function normalizeDetailsUrl(url) {
        if (!url || typeof url !== 'string') return '';
        var u = trimStr(url).toLowerCase();
        if (!/^https?:\/\//.test(u)) return '';
        u = u.replace(/^https?:\/\/(www\.)?/, '');
        u = u.replace(/#.*$/, '');
        u = u.replace(/\/+$/, '');
        return u;
    }

    /**
     * Extracts real identifiers for matching results across APIs and cache lookups.
     */
    function getTorrentIdentifiers(item) {
        if (!item || typeof item !== 'object') {
            return { infohash: '', detailsUrl: '', primaryKey: '' };
        }
        var magnet = item.MagnetUri || item.magnet || item.Link || item.link || '';
        var infohash = extractInfoHash(magnet) || extractInfoHash(item.infohash || item.InfoHash || '');
        var detailsUrl = normalizeDetailsUrl(item.Details || item.url || item.Guid || item.InfoUrl || '');
        var primaryKey = '';
        if (infohash) primaryKey = 'btih:' + infohash;
        else if (detailsUrl) primaryKey = 'url:' + detailsUrl;

        return {
            infohash: infohash,
            detailsUrl: detailsUrl,
            primaryKey: primaryKey
        };
    }

    // =========================================================================
    // Persistent Two-Level Codec Cache (Memory + Lampa.Storage)
    // =========================================================================

    var memoryCache = {};
    var memoryCacheCount = 0;
    var cacheLoadedFromStorage = false;
    var cacheDirty = false;
    var cacheSaveTimer = null;

    var cacheMetrics = {
        hits: 0,
        misses: 0,
        writes: 0,
        evictions: 0
    };

    function loadPersistentCache() {
        if (cacheLoadedFromStorage) return;
        cacheLoadedFromStorage = true;
        var L = getLampa();
        if (!L || !L.Storage) return;
        try {
            var stored = L.Storage.get(STORAGE_KEYS.CACHE, '{}');
            if (stored && typeof stored === 'object' && !isArray(stored)) {
                var now = Date.now();
                var keys = Object.keys(stored);
                for (var i = 0; i < keys.length; i++) {
                    var k = keys[i];
                    var rec = stored[k];
                    if (!rec || typeof rec !== 'object') continue;
                    var ttl = rec.st === 'verified' ? CACHE_CONFIG.VERIFIED_TTL_MS : CACHE_CONFIG.UNVERIFIED_TTL_MS;
                    if (rec.t && (now - rec.t) <= ttl) {
                        memoryCache[k] = rec;
                        memoryCacheCount++;
                    }
                }
            }
        } catch (e) {
            logEvent('warn', 'Failed to load codec cache from storage', e && e.message);
        }
    }

    function scheduleCacheSave() {
        if (cacheSaveTimer) return;
        cacheSaveTimer = setTimeout(function () {
            cacheSaveTimer = null;
            flushPersistentCache();
        }, 1200);
    }

    function enforceCacheByteBudget() {
        try {
            var serialized = JSON.stringify(memoryCache);
            if (serialized.length <= CACHE_CONFIG.MAX_BYTES) return;
            var keys = Object.keys(memoryCache);
            keys.sort(function (a, b) {
                var ta = (memoryCache[a] && memoryCache[a].t) || 0;
                var tb = (memoryCache[b] && memoryCache[b].t) || 0;
                return ta - tb;
            });
            var idx = 0;
            while (idx < keys.length && serialized.length > CACHE_CONFIG.MAX_BYTES) {
                // Drop oldest 15% per step (at least 1) to converge quickly
                var step = Math.max(1, Math.floor((keys.length - idx) * 0.15));
                for (var s = 0; s < step && idx < keys.length; s++, idx++) {
                    delete memoryCache[keys[idx]];
                    memoryCacheCount = Math.max(0, memoryCacheCount - 1);
                    cacheMetrics.evictions++;
                }
                serialized = JSON.stringify(memoryCache);
            }
        } catch (e) {}
    }

    function flushPersistentCache() {
        if (!cacheDirty) return;
        cacheDirty = false;
        var L = getLampa();
        if (!L || !L.Storage) return;
        try {
            enforceCacheByteBudget();
            L.Storage.set(STORAGE_KEYS.CACHE, memoryCache, true);
        } catch (e) {
            logEvent('warn', 'Failed to persist codec cache', e && e.message);
        }
    }

    function evictOldestCacheEntriesIfNeeded() {
        if (memoryCacheCount <= CACHE_CONFIG.MAX_ENTRIES) return;
        var keys = Object.keys(memoryCache);
        keys.sort(function (a, b) {
            var ta = (memoryCache[a] && memoryCache[a].t) || 0;
            var tb = (memoryCache[b] && memoryCache[b].t) || 0;
            return ta - tb;
        });
        var toRemove = keys.length - Math.floor(CACHE_CONFIG.MAX_ENTRIES * 0.85);
        for (var i = 0; i < toRemove; i++) {
            delete memoryCache[keys[i]];
            memoryCacheCount--;
            cacheMetrics.evictions++;
        }
    }

    function cacheGet(ids) {
        loadPersistentCache();
        var keysToTry = [];
        if (ids.infohash) keysToTry.push('btih:' + ids.infohash);
        if (ids.detailsUrl) keysToTry.push('url:' + ids.detailsUrl);

        var now = Date.now();
        for (var i = 0; i < keysToTry.length; i++) {
            var key = keysToTry[i];
            if (hasOwn(memoryCache, key)) {
                var rec = memoryCache[key];
                var ttl = rec.st === 'verified' ? CACHE_CONFIG.VERIFIED_TTL_MS : CACHE_CONFIG.UNVERIFIED_TTL_MS;
                if (rec && rec.t && (now - rec.t) <= ttl) {
                    cacheMetrics.hits++;
                    return {
                        status: rec.st,
                        codecs: isArray(rec.c) ? rec.c.slice() : [],
                        unknownCodecs: isArray(rec.u) ? rec.u.slice() : [],
                        audioTrackCount: rec.n || 0,
                        source: rec.s || 'cache',
                        tracks: isArray(rec.tr) ? rec.tr : [],
                        checkedAt: rec.t,
                        fromCache: true
                    };
                } else {
                    delete memoryCache[key];
                    memoryCacheCount = Math.max(0, memoryCacheCount - 1);
                    cacheDirty = true;
                }
            }
        }
        cacheMetrics.misses++;
        return null;
    }

    function cacheSet(ids, analysis) {
        loadPersistentCache();
        if (!ids || !ids.primaryKey || !analysis) return;

        // Compact track summary to keep storage footprint tiny
        var compactTracks = [];
        if (isArray(analysis.tracks)) {
            for (var i = 0; i < analysis.tracks.length && i < 16; i++) {
                var tr = analysis.tracks[i];
                compactTracks.push({
                    i: tr.index,
                    c: tr.codecs,
                    rc: tr.rawCodec,
                    ch: tr.channels,
                    l: tr.language,
                    lc: tr.langCode || normalizeTrackLanguage(tr.language, tr.title),
                    t: tr.title ? shortText(tr.title, 48) : '',
                    br: tr.bitrate || 0,
                    sf: tr.sampleFmt || ''
                });
            }
        }

        var record = {
            st: analysis.status,
            c: analysis.codecs || [],
            u: analysis.unknownCodecs || [],
            n: analysis.audioTrackCount || 0,
            s: analysis.source || 'ffprobe',
            tr: compactTracks,
            t: analysis.checkedAt || Date.now()
        };

        var keysToStore = [];
        if (ids.infohash) keysToStore.push('btih:' + ids.infohash);
        if (ids.detailsUrl && !ids.infohash) keysToStore.push('url:' + ids.detailsUrl);

        for (var j = 0; j < keysToStore.length; j++) {
            var k = keysToStore[j];
            if (!hasOwn(memoryCache, k)) memoryCacheCount++;
            memoryCache[k] = record;
            cacheMetrics.writes++;
        }

        evictOldestCacheEntriesIfNeeded();
        cacheDirty = true;
        scheduleCacheSave();
    }

    function clearCodecCache() {
        memoryCache = {};
        memoryCacheCount = 0;
        cacheMetrics.hits = 0;
        cacheMetrics.misses = 0;
        cacheMetrics.writes = 0;
        cacheMetrics.evictions = 0;
        cacheDirty = false;
        var L = getLampa();
        if (L && L.Storage) {
            try {
                L.Storage.set(STORAGE_KEYS.CACHE, {}, true);
            } catch (e) {}
        }
        logEvent('info', 'Codec cache cleared');
    }

    function getCacheStats() {
        loadPersistentCache();
        var verified = 0;
        var unverified = 0;
        var keys = Object.keys(memoryCache);
        for (var i = 0; i < keys.length; i++) {
            var r = memoryCache[keys[i]];
            if (r && r.st === 'verified') verified++;
            else unverified++;
        }
        return {
            total: keys.length,
            verified: verified,
            unverified: unverified,
            maxEntries: CACHE_CONFIG.MAX_ENTRIES,
            hits: cacheMetrics.hits,
            misses: cacheMetrics.misses,
            writes: cacheMetrics.writes,
            evictions: cacheMetrics.evictions
        };
    }

    // =========================================================================
    // User Filter Preferences (Persisted in Lampa.Storage)
    // =========================================================================

    function getSelectedCodecs() {
        var L = getLampa();
        if (!L || !L.Storage) return [];
        var raw = L.Storage.get(STORAGE_KEYS.SELECTED, '[]');
        if (!isArray(raw)) return [];
        var valid = [];
        for (var i = 0; i < raw.length; i++) {
            if (hasOwn(CODEC_MAP, raw[i]) && valid.indexOf(raw[i]) === -1) {
                valid.push(raw[i]);
            }
        }
        return valid;
    }

    function setSelectedCodecs(list) {
        var clean = [];
        if (isArray(list)) {
            for (var i = 0; i < list.length; i++) {
                if (hasOwn(CODEC_MAP, list[i]) && clean.indexOf(list[i]) === -1) {
                    clean.push(list[i]);
                }
            }
        }
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.SELECTED, clean);
        }
        return clean;
    }

    function getShowUnverified() {
        var L = getLampa();
        if (!L || !L.Storage) return true;
        var val = L.Storage.get(STORAGE_KEYS.SHOW_UNVERIFIED, 'true');
        if (val === false || val === 'false' || val === 0 || val === '0') return false;
        return true;
    }

    function setShowUnverified(show) {
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.SHOW_UNVERIFIED, !!show);
        }
        return !!show;
    }

    function getDeviceProfileId() {
        var L = getLampa();
        if (!L || !L.Storage) return '';
        var id = trimStr(String(L.Storage.get(STORAGE_KEYS.DEVICE_PROFILE, '') || ''));
        return hasOwn(DEVICE_PROFILE_MAP, id) ? id : '';
    }

    function setDeviceProfileId(id) {
        var clean = (id && hasOwn(DEVICE_PROFILE_MAP, id)) ? id : '';
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.DEVICE_PROFILE, clean);
        }
        return clean;
    }

    function getActiveDeviceProfile() {
        var id = getDeviceProfileId();
        return id ? DEVICE_PROFILE_MAP[id] : null;
    }

    /**
     * Applies a TV/device codec preset (or clears it when id is empty/'off').
     */
    function applyDeviceProfile(id) {
        if (!id || id === 'off' || !hasOwn(DEVICE_PROFILE_MAP, id)) {
            setDeviceProfileId('');
            setSelectedCodecs([]);
            return null;
        }
        var profile = DEVICE_PROFILE_MAP[id];
        setDeviceProfileId(profile.id);
        setSelectedCodecs(profile.codecs.slice());
        return profile;
    }

    function getLangCouplingEnabled() {
        var L = getLampa();
        if (!L || !L.Storage) return false;
        var val = L.Storage.get(STORAGE_KEYS.LANG_COUPLING, 'false');
        return val === true || val === 'true' || val === 1 || val === '1';
    }

    function setLangCouplingEnabled(enabled) {
        var flag = !!enabled;
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.LANG_COUPLING, flag);
        }
        if (flag && getSelectedLanguages().length === 0) {
            setSelectedLanguages(['rus']);
        }
        return flag;
    }

    function getSelectedLanguages() {
        var L = getLampa();
        if (!L || !L.Storage) return ['rus'];
        var raw = L.Storage.get(STORAGE_KEYS.LANG_SELECTED, '["rus"]');
        if (!isArray(raw)) return ['rus'];
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var code = String(raw[i] || '').toLowerCase();
            if (hasOwn(LANGUAGE_MAP, code) && out.indexOf(code) === -1) {
                out.push(code);
            }
        }
        return out;
    }

    function setSelectedLanguages(list) {
        var out = [];
        if (isArray(list)) {
            for (var i = 0; i < list.length; i++) {
                var code = String(list[i] || '').toLowerCase();
                if (hasOwn(LANGUAGE_MAP, code) && out.indexOf(code) === -1) {
                    out.push(code);
                }
            }
        }
        var L = getLampa();
        if (L && L.Storage) {
            L.Storage.set(STORAGE_KEYS.LANG_SELECTED, out);
        }
        return out;
    }

    function getCurrentLangOptions() {
        return {
            enabled: getLangCouplingEnabled(),
            languages: getSelectedLanguages()
        };
    }

    /**
     * Codec filtering is active ONLY when 1..N-1 codecs are selected.
     * - 0 selected: no codec restriction
     * - All codecs selected: per specification Scenario 3, codec filtering is disabled
     */
    function isAudioFilterActive(selectedOpt) {
        var sel = isArray(selectedOpt) ? selectedOpt : getSelectedCodecs();
        return sel.length > 0 && sel.length < CODEC_REGISTRY.length;
    }

    function isLangFilterActive(langOpt) {
        var opts = langOpt || getCurrentLangOptions();
        return !!(opts && opts.enabled && isArray(opts.languages) && opts.languages.length > 0);
    }

    function isAnyKodekFilterActive(selectedOpt, langOpt) {
        return isAudioFilterActive(selectedOpt) || isLangFilterActive(langOpt);
    }

    /**
     * Normalizes an ffprobe audio stream's language from its own container metadata
     * (tags.language first, falling back to stream's own tags.title when language is absent/und).
     */
    function normalizeTrackLanguage(rawLang, rawTitle) {
        var l = trimStr(String(rawLang || '')).toLowerCase();
        if (l && l !== 'und' && l !== 'unknown' && l !== 'none') {
            if (l === 'rus' || l === 'ru' || l === 'russian' || l.indexOf('ru-') === 0 || l.indexOf('ru_') === 0) return 'rus';
            if (l === 'eng' || l === 'en' || l === 'english' || l.indexOf('en-') === 0 || l.indexOf('en_') === 0) return 'eng';
            if (l === 'ukr' || l === 'uk' || l === 'ukrainian') return 'ukr';
            return l;
        }
        var t = trimStr(String(rawTitle || ''));
        if (t) {
            var tl = t.toLowerCase();
            if (/\b(rus|russian|русский|рус|дубляж|дублирован)\b/i.test(tl) || /[а-яё]{3,}/i.test(t)) {
                if (!/\b(ukr|ukrainian|украин|укр)\b/i.test(tl)) return 'rus';
            }
            if (/\b(eng|english|original)\b/i.test(tl)) {
                return 'eng';
            }
        }
        return '';
    }

    // =========================================================================
    // FFprobe Audio Stream Classification Engine
    // =========================================================================

    /**
     * Classifies a single ffprobe audio stream into canonical Kodek registry ID(s).
     * Never uses torrent title — relies strictly on ffprobe stream metadata:
     * codec_name, codec_long_name, profile, sample_fmt, bit_rate, channels, tags.BPS, tags.title.
     */
    function classifyAudioStream(stream) {
        if (!stream || typeof stream !== 'object') {
            return { codecs: [], rawCodec: '', bitrate: 0, sampleFmt: '', channels: 0, language: '', title: '' };
        }

        var codecName = trimStr(String(stream.codec_name || '')).toLowerCase();
        var codecLong = trimStr(String(stream.codec_long_name || '')).toLowerCase();
        var profile = trimStr(String(stream.profile || '')).toLowerCase();
        var sampleFmt = trimStr(String(stream.sample_fmt || '')).toLowerCase();
        var tags = (stream.tags && typeof stream.tags === 'object') ? stream.tags : {};
        var tagTitle = trimStr(String(tags.title || tags.handler_name || ''));
        var tagTitleLower = tagTitle.toLowerCase();
        var language = trimStr(String(tags.language || '')).toLowerCase();
        var channels = parseInt(stream.channels, 10);
        if (isNaN(channels)) channels = 0;

        var bitrate = parseBitrate(stream.bit_rate) || parseBitrate(tags.BPS) || parseBitrate(tags['BPS-eng']) || parseBitrate(tags['BPS-rus']);

        var matched = [];

        // 1. Custom registered codec matchers first (for extensibility)
        for (var ci = 0; ci < CUSTOM_MATCHERS.length; ci++) {
            try {
                if (CUSTOM_MATCHERS[ci].match(stream)) {
                    matched.push(CUSTOM_MATCHERS[ci].id);
                }
            } catch (e) {}
        }

        // 2. Built-in authoritative ffprobe mapping
        if (codecName === 'ac3' || codecName === 'ac-3') {
            matched.push('ac3');
        } else if (codecName === 'eac3' || codecName === 'e-ac-3' || codecName === 'ec-3') {
            matched.push('eac3');
        } else if (codecName === 'aac' || codecName === 'aac_latm') {
            matched.push('aac');
            // Detect AAC-LC when profile or container stream tags confirm LC profile
            var isHeAac = /he-?aac|sbr|ps\b|aac\s*plus/i.test(profile) || /he-?aac|aac\s*plus/i.test(tagTitleLower);
            var isLcProfile = (profile === 'lc' || /\baac[- ]?lc\b/i.test(profile) || /\blc\b/i.test(profile));
            var isLcTag = /\baac[- ]?lc\b/i.test(tagTitleLower);
            if (!isHeAac && (isLcProfile || isLcTag)) {
                matched.push('aac_lc');
            }
        } else if (codecName === 'dts' || codecName === 'dca') {
            // Distinguish DTS:X, DTS-HD MA, DTS-HD HR, and standard DTS Core from actual ffprobe fields.
            // Empirical note verified on JacRed/FFmpeg DCA decoder:
            // - Lossless DTS-HD MA (XLL) always decodes to integer planar sample_fmt (s16p/s32p/s24p/s16/s24/s32)
            // - Lossy DTS Core & DTS-HD HRA decode to floating point (fltp); Core max bitrate is 1536 kbps.
            var isDtsX = /dts[:\- ]?x\b|\bdtsx\b/i.test(profile) || /dts[:\- ]?x\b|\bdtsx\b/i.test(tagTitleLower);
            var isDtsHdMa = /dts[- ]?hd[- ]?ma\b|master\s*audio|\bxll\b/i.test(profile)
                || /dts[- ]?hd[- .]?ma\b|\bhd[- .]?ma\b|master\s*audio/i.test(tagTitleLower)
                || /^(s16|s16p|s24|s24p|s32|s32p)$/.test(sampleFmt);
            var isDtsHdHr = /dts[- ]?hd[- ]?hra?\b|high\s*resolution/i.test(profile)
                || /dts[- ]?hd[- .]?hr[a]?\b|\bhd[- .]?hra?\b|high\s*resolution/i.test(tagTitleLower)
                || (sampleFmt === 'fltp' && bitrate > 1600000);

            if (isDtsX) {
                matched.push('dts_x');
            } else if (isDtsHdMa) {
                matched.push('dts_hd_ma');
            } else if (isDtsHdHr) {
                matched.push('dts_hd_hr');
            } else {
                matched.push('dts');
            }
        } else if (codecName === 'truehd' || codecName === 'mlp') {
            matched.push('truehd');
        } else if (codecName === 'flac') {
            matched.push('flac');
        } else if (codecName === 'opus') {
            matched.push('opus');
        } else if (codecName === 'vorbis') {
            matched.push('vorbis');
        } else if (codecName === 'pcm' || codecName.indexOf('pcm_') === 0 || codecLong.indexOf('pcm ') === 0) {
            matched.push('pcm');
        } else if (codecName === 'mp3' || codecName === 'mp3float' || codecName === 'mp3adu' || codecName === 'mp3on4') {
            matched.push('mp3');
        } else if (
            codecName === 'mp2' || codecName === 'mp2float' ||
            codecName === 'mp1' || codecName === 'mp1float' ||
            /mpeg audio layer [12]\b/i.test(codecLong)
        ) {
            matched.push('mpeg_audio');
        }

        return {
            index: typeof stream.index === 'number' ? stream.index : -1,
            codecs: uniqueStrings(matched),
            rawCodec: codecName || codecLong || 'unknown',
            codecLongName: stream.codec_long_name || '',
            profile: stream.profile || '',
            sampleFmt: sampleFmt,
            sampleRate: stream.sample_rate || '',
            channels: channels,
            channelLayout: stream.channel_layout || '',
            bitrate: bitrate,
            language: language,
            langCode: normalizeTrackLanguage(language, tagTitle),
            title: tagTitle
        };
    }

    /**
     * Analyzes ALL audio streams inside an ffprobe stream list (or { streams: [...] } object).
     * Never stops at the first track — inspects every single audio track in the container.
     */
    function analyzeFfprobeStreams(ffprobeData, sourceName) {
        var streams = null;
        if (isArray(ffprobeData)) {
            streams = ffprobeData;
        } else if (ffprobeData && isArray(ffprobeData.streams)) {
            streams = ffprobeData.streams;
        } else if (ffprobeData && isArray(ffprobeData.audio)) {
            // Support normalized format if a custom JacRed fork returns { audio: [{ codec: ... }] }
            streams = [];
            for (var ai = 0; ai < ffprobeData.audio.length; ai++) {
                var a = ffprobeData.audio[ai];
                if (!a) continue;
                streams.push({
                    index: typeof a.index === 'number' ? a.index : ai,
                    codec_type: 'audio',
                    codec_name: a.codec_name || a.codec || '',
                    codec_long_name: a.codec_long_name || '',
                    profile: a.profile || '',
                    channels: a.channels,
                    bit_rate: a.bit_rate || a.bitrate || '',
                    sample_fmt: a.sample_fmt || '',
                    tags: a.tags || { language: a.lang || a.language || '', title: a.title || '' }
                });
            }
        }

        if (!streams || streams.length === 0) {
            return {
                status: 'unverified',
                codecs: [],
                unknownCodecs: [],
                audioTrackCount: 0,
                tracks: [],
                source: sourceName || 'none',
                checkedAt: Date.now()
            };
        }

        var allCodecs = [];
        var unknownCodecs = [];
        var audioTracks = [];

        for (var i = 0; i < streams.length; i++) {
            var s = streams[i];
            if (!s || typeof s !== 'object') continue;
            var type = trimStr(String(s.codec_type || '')).toLowerCase();
            if (type !== 'audio') continue;

            var parsed = classifyAudioStream(s);
            audioTracks.push(parsed);

            if (parsed.codecs.length > 0) {
                for (var j = 0; j < parsed.codecs.length; j++) {
                    allCodecs.push(parsed.codecs[j]);
                }
            } else if (parsed.rawCodec) {
                unknownCodecs.push(parsed.rawCodec);
            }
        }

        if (audioTracks.length === 0) {
            return {
                status: 'unverified',
                codecs: [],
                unknownCodecs: [],
                audioTrackCount: 0,
                tracks: [],
                source: sourceName || 'ffprobe_no_audio',
                checkedAt: Date.now()
            };
        }

        return {
            status: 'verified',
            codecs: uniqueStrings(allCodecs),
            unknownCodecs: uniqueStrings(unknownCodecs),
            audioTrackCount: audioTracks.length,
            tracks: audioTracks,
            source: sourceName || 'jacred_ffprobe',
            checkedAt: Date.now()
        };
    }

    /**
     * Resolves codec metadata for a single Lampa torrent result element:
     * Priority 1: Direct element.ffprobe from JacRed search response
     * Cache fallback: Persistent cache indexed by real infohash / Details URL
     * Otherwise: Marked strictly as 'unverified' (never guessed from title!)
     */
    function analyzeTorrentElement(element) {
        if (!element || typeof element !== 'object') {
            return { status: 'unverified', codecs: [], unknownCodecs: [], audioTrackCount: 0, tracks: [], source: 'none', ids: { infohash: '', detailsUrl: '', primaryKey: '' } };
        }

        var ids = getTorrentIdentifiers(element);

        // If already analyzed in-session and verified, reuse
        if (element._kodek && element._kodek.status === 'verified') {
            return element._kodek;
        }

        // Priority 1: Direct ffprobe data from JacRed response
        if (element.ffprobe && (isArray(element.ffprobe) ? element.ffprobe.length > 0 : true)) {
            var direct = analyzeFfprobeStreams(element.ffprobe, 'jacred_ffprobe');
            direct.ids = ids;
            if (direct.status === 'verified') {
                cacheSet(ids, direct);
                element._kodek = direct;
                return direct;
            }
        }

        // Check persistent/memory cache by real infohash or Details URL
        if (ids.primaryKey) {
            var cached = cacheGet(ids);
            if (cached) {
                cached.ids = ids;
                element._kodek = cached;
                return cached;
            }
        }

        // No ffprobe data available yet -> strictly unverified
        var unverified = {
            status: 'unverified',
            codecs: [],
            unknownCodecs: [],
            audioTrackCount: 0,
            tracks: [],
            source: 'none',
            checkedAt: 0,
            ids: ids
        };
        element._kodek = unverified;
        return unverified;
    }

    // =========================================================================
    // OR Filtering Logic + Optional Track-Level Language Coupling
    // =========================================================================

    function getTrackCodecs(tr) {
        if (!tr || typeof tr !== 'object') return [];
        if (isArray(tr.codecs)) return tr.codecs;
        if (isArray(tr.c)) return tr.c;
        return [];
    }

    function getTrackLangCode(tr) {
        if (!tr || typeof tr !== 'object') return '';
        if (typeof tr.langCode === 'string' && tr.langCode) return tr.langCode;
        if (typeof tr.lc === 'string' && tr.lc) return tr.lc;
        return normalizeTrackLanguage(tr.language || tr.l, tr.title || tr.t);
    }

    function trackMatchesCodecs(tr, selectedCodecs) {
        var tc = getTrackCodecs(tr);
        for (var i = 0; i < tc.length; i++) {
            if (selectedCodecs.indexOf(tc[i]) !== -1) return true;
        }
        return false;
    }

    /**
     * Evaluates whether a torrent passes Kodek's audio codec (and optional language-coupled) filter.
     * Rules:
     * - If codec filter is OFF (0 or all codecs) AND language coupling is OFF -> true
     * - If torrent is 'unverified' -> governed strictly by showUnverified setting (true by default)
     * - If torrent is 'verified':
     *   - Unknown codecs are NEVER treated as compatible
     *   - When language coupling is OFF: OR logic across ALL audio tracks (any track has a selected codec)
     *   - When language coupling is ON: requires at least ONE single audio track that SIMULTANEOUSLY
     *     has a selected language (e.g. RUS / ENG) AND a supported codec (when codec filter is active)
     */
    function passesAudioFilter(analysis, selectedCodecs, showUnverified, langOptions) {
        var codecActive = isAudioFilterActive(selectedCodecs);
        var langActive = !!(langOptions && langOptions.enabled && isArray(langOptions.languages) && langOptions.languages.length > 0);

        if (!codecActive && !langActive) {
            return true;
        }

        if (!analysis || analysis.status !== 'verified') {
            return !!showUnverified;
        }

        if (langActive) {
            var tracks = isArray(analysis.tracks) ? analysis.tracks : [];
            if (tracks.length === 0) return false;
            for (var ti = 0; ti < tracks.length; ti++) {
                var tr = tracks[ti];
                var trLang = getTrackLangCode(tr);
                if (langOptions.languages.indexOf(trLang) === -1) continue;
                if (!codecActive || trackMatchesCodecs(tr, selectedCodecs)) {
                    return true;
                }
            }
            return false;
        }

        if (!isArray(analysis.codecs) || analysis.codecs.length === 0) {
            // Verified torrent with only unknown/unrecognized audio codecs -> NOT compatible
            return false;
        }

        for (var i = 0; i < analysis.codecs.length; i++) {
            if (selectedCodecs.indexOf(analysis.codecs[i]) !== -1) {
                return true;
            }
        }

        return false;
    }

    function filterTorrentsByAudioCodecs(rawResults, selectedCodecs, showUnverified, langOptions) {
        if (!isArray(rawResults)) return [];
        var codecActive = isAudioFilterActive(selectedCodecs);
        var langActive = !!(langOptions && langOptions.enabled && isArray(langOptions.languages) && langOptions.languages.length > 0);
        if (!codecActive && !langActive) return rawResults.slice();

        var out = [];
        for (var i = 0; i < rawResults.length; i++) {
            var item = rawResults[i];
            var analysis = analyzeTorrentElement(item);
            if (passesAudioFilter(analysis, selectedCodecs, showUnverified, langOptions)) {
                out.push(item);
            }
        }
        return out;
    }

    // =========================================================================
    // Async Concurrency Queue, Circuit Breaker & Network Helpers
    // =========================================================================

    var hostBackoffUntil = {};
    var inFlightRequests = {};

    function isHostInBackoff(baseUrl) {
        var until = hostBackoffUntil[baseUrl] || 0;
        return Date.now() < until;
    }

    function setHostBackoff(baseUrl) {
        hostBackoffUntil[baseUrl] = Date.now() + CACHE_CONFIG.HOST_BACKOFF_MS;
    }

    function createConcurrencyQueue(limit) {
        var maxConcurrent = Math.max(1, limit || 2);
        var active = 0;
        var queue = [];
        var cancelled = false;

        function next() {
            if (cancelled) {
                queue = [];
                return;
            }
            while (active < maxConcurrent && queue.length > 0) {
                var task = queue.shift();
                active++;
                runTask(task);
            }
        }

        function runTask(task) {
            var settled = false;
            function done() {
                if (settled) return;
                settled = true;
                active = Math.max(0, active - 1);
                next();
            }
            try {
                task(done);
            } catch (e) {
                logEvent('error', 'Async task exception', e && e.message);
                done();
            }
        }

        return {
            push: function (taskFn) {
                if (cancelled) return;
                queue.push(taskFn);
                next();
            },
            cancel: function () {
                cancelled = true;
                queue = [];
            },
            isCancelled: function () {
                return cancelled;
            }
        };
    }

    /**
     * Performs a safe HTTP JSON request using Lampa.Reguest (with strict watchdog timeout & error isolation).
     */
    function safeJsonRequest(options, onSuccess, onError) {
        var url = options.url;
        var timeoutMs = options.timeout || NETWORK_CONFIG.TORRSERVER_FFP_TIMEOUT_MS;
        var postData = options.postData || false;
        var useNative = options.useNative !== false;
        var finished = false;
        var reqInstance = null;
        var watchdog = null;

        function finishSuccess(data) {
            if (finished) return;
            finished = true;
            if (watchdog) clearTimeout(watchdog);
            try {
                if (onSuccess) onSuccess(data);
            } catch (e) {
                logEvent('error', 'Request success callback error', e && e.message);
            }
        }

        function finishError(errInfo) {
            if (finished) return;
            finished = true;
            if (watchdog) clearTimeout(watchdog);
            try {
                if (onError) onError(errInfo);
            } catch (e) {
                logEvent('error', 'Request error callback error', e && e.message);
            }
        }

        watchdog = setTimeout(function () {
            if (reqInstance && reqInstance.clear) {
                try { reqInstance.clear(); } catch (e) {}
            }
            finishError({ status: 0, message: 'Timeout (' + timeoutMs + 'ms)', isTimeout: true });
        }, timeoutMs + 500);

        var L = getLampa();
        if (L && L.Reguest) {
            try {
                reqInstance = new L.Reguest();
                reqInstance.timeout(timeoutMs);
                var method = useNative && reqInstance.native ? 'native' : 'silent';
                reqInstance[method](
                    url,
                    function (data) {
                        finishSuccess(data);
                    },
                    function (jqXHR, exception) {
                        var status = jqXHR && typeof jqXHR.status === 'number' ? jqXHR.status : 0;
                        finishError({
                            status: status,
                            message: exception || (jqXHR && jqXHR.decode_error) || ('HTTP ' + status),
                            isTimeout: exception === 'timeout'
                        });
                    },
                    postData,
                    {
                        timeout: timeoutMs,
                        dataType: 'json'
                    }
                );
                return function abort() {
                    finished = true;
                    if (watchdog) clearTimeout(watchdog);
                    if (reqInstance && reqInstance.clear) {
                        try { reqInstance.clear(); } catch (e) {}
                    }
                };
            } catch (e) {
                finishError({ status: 0, message: e && e.message || 'Reguest error' });
                return function () {};
            }
        }

        // Fallback to standard XMLHttpRequest (e.g., standalone tests)
        if (typeof XMLHttpRequest !== 'undefined') {
            try {
                var xhr = new XMLHttpRequest();
                xhr.open(postData ? 'POST' : 'GET', url, true);
                xhr.timeout = timeoutMs;
                xhr.onreadystatechange = function () {
                    if (xhr.readyState !== 4) return;
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            finishSuccess(JSON.parse(xhr.responseText));
                        } catch (pe) {
                            finishError({ status: xhr.status, message: 'Invalid JSON' });
                        }
                    } else {
                        finishError({ status: xhr.status, message: 'HTTP ' + xhr.status });
                    }
                };
                xhr.onerror = function () {
                    finishError({ status: 0, message: 'Network error' });
                };
                xhr.ontimeout = function () {
                    finishError({ status: 0, message: 'Timeout', isTimeout: true });
                };
                xhr.send(postData || null);
                return function abort() {
                    finished = true;
                    if (watchdog) clearTimeout(watchdog);
                    try { xhr.abort(); } catch (e) {}
                };
            } catch (e) {
                finishError({ status: 0, message: e && e.message || 'XHR error' });
            }
        } else {
            finishError({ status: 0, message: 'No HTTP client available' });
        }

        return function () {};
    }

    // =========================================================================
    // Cross-API Correlation Utility & Optional TorrServer /ffp Probe
    // (Strictly NEVER reads or modifies Lampa Parser settings or queries external parsers)
    // =========================================================================

    /**
     * Correlates external API items (containing ffprobe) to current rawResults using real identifiers
     * (BitTorrent InfoHash primary, normalized Details URL secondary).
     */
    function correlateAndApplyExternalFfprobe(rawResults, externalItems, sourceTag) {
        if (!isArray(rawResults) || !isArray(externalItems) || externalItems.length === 0) {
            return { matched: 0, updated: 0 };
        }

        var byHash = {};
        var byUrl = {};

        for (var i = 0; i < externalItems.length; i++) {
            var ext = externalItems[i];
            if (!ext || !ext.ffprobe) continue;
            var extIds = getTorrentIdentifiers(ext);
            if (extIds.infohash && !byHash[extIds.infohash]) {
                byHash[extIds.infohash] = ext.ffprobe;
            }
            if (extIds.detailsUrl && !byUrl[extIds.detailsUrl]) {
                byUrl[extIds.detailsUrl] = ext.ffprobe;
            }
        }

        var matched = 0;
        var updated = 0;

        for (var j = 0; j < rawResults.length; j++) {
            var item = rawResults[j];
            var cur = analyzeTorrentElement(item);
            if (cur.status === 'verified') continue;

            var ids = cur.ids || getTorrentIdentifiers(item);
            var foundFfprobe = null;
            var matchMethod = '';

            if (ids.infohash && byHash[ids.infohash]) {
                foundFfprobe = byHash[ids.infohash];
                matchMethod = 'infohash';
            } else if (ids.detailsUrl && byUrl[ids.detailsUrl]) {
                foundFfprobe = byUrl[ids.detailsUrl];
                matchMethod = 'url';
            }

            if (foundFfprobe) {
                matched++;
                var analyzed = analyzeFfprobeStreams(foundFfprobe, sourceTag + ':' + matchMethod);
                analyzed.ids = ids;
                if (analyzed.status === 'verified') {
                    item.ffprobe = foundFfprobe;
                    item._kodek = analyzed;
                    cacheSet(ids, analyzed);
                    updated++;
                }
            }
        }

        return { matched: matched, updated: updated };
    }

    function getTorrServerBaseUrl() {
        var L = getLampa();
        if (!L || !L.Torserver || typeof L.Torserver.url !== 'function') return '';
        try {
            var u = L.Torserver.url();
            return u ? String(u).replace(/\/+$/, '') : '';
        } catch (e) {
            return '';
        }
    }

    function selectBestMediaFileId(fileStats) {
        if (!isArray(fileStats) || fileStats.length === 0) return null;
        var videoExts = /\.(mkv|mp4|avi|ts|m2ts|mov|wmv|webm|m4v|mpg|mpeg|vob)$/i;
        var bestVideo = null;
        var bestAny = null;

        for (var i = 0; i < fileStats.length; i++) {
            var f = fileStats[i];
            if (!f || typeof f.id === 'undefined') continue;
            var path = String(f.path || '');
            var len = Number(f.length) || 0;
            if (/sample/i.test(path) && len < 150 * 1024 * 1024) continue;
            if (!bestAny || len > bestAny.length) bestAny = { id: f.id, length: len };
            if (videoExts.test(path)) {
                if (!bestVideo || len > bestVideo.length) bestVideo = { id: f.id, length: len };
            }
        }
        return bestVideo ? bestVideo.id : (bestAny ? bestAny.id : null);
    }

    /**
     * Checks whether TorrServer /ffp is available and probes ONLY torrents already present
     * on the user's TorrServer (100% read-only, zero torrents added, zero video downloads).
     */
    function runReadOnlyTorrServerEnrichment(state, onUpdated) {
        var tsUrl = getTorrServerBaseUrl();
        if (!tsUrl || isHostInBackoff(tsUrl) || state.destroyed) return;

        var unverifiedByHash = {};
        var unverifiedCount = 0;
        for (var i = 0; i < state.rawResults.length; i++) {
            var el = state.rawResults[i];
            var an = analyzeTorrentElement(el);
            if (an.status !== 'verified' && an.ids && an.ids.infohash) {
                unverifiedByHash[an.ids.infohash] = el;
                unverifiedCount++;
            }
        }
        if (unverifiedCount === 0) return;

        state.diag.torrserverChecked = true;
        var abortStatus = safeJsonRequest({
            url: tsUrl + '/ffp/status',
            timeout: NETWORK_CONFIG.TORRSERVER_STATUS_TIMEOUT_MS,
            useNative: true
        }, function (statusJson) {
            if (state.destroyed) return;
            if (!statusJson || !statusJson.available) {
                state.diag.torrserverFfpAvailable = false;
                return;
            }
            state.diag.torrserverFfpAvailable = true;

            var abortList = safeJsonRequest({
                url: tsUrl + '/torrents',
                postData: JSON.stringify({ action: 'list' }),
                timeout: NETWORK_CONFIG.TORRSERVER_STATUS_TIMEOUT_MS,
                useNative: true
            }, function (listJson) {
                if (state.destroyed || !isArray(listJson)) return;
                for (var j = 0; j < listJson.length; j++) {
                    var t = listJson[j];
                    var h = extractInfoHash(t && t.hash);
                    if (!h || !unverifiedByHash[h]) continue;
                    var fileId = selectBestMediaFileId(t.file_stats);
                    if (fileId === null) continue;

                    (function (targetEl, hashVal, fid) {
                        var reqKey = 'tsffp:' + hashVal + ':' + fid;
                        if (inFlightRequests[reqKey]) return;
                        inFlightRequests[reqKey] = true;

                        state.queue.push(function (done) {
                            if (state.destroyed) {
                                delete inFlightRequests[reqKey];
                                return done();
                            }
                            var abortFfp = safeJsonRequest({
                                url: tsUrl + '/ffp/' + encodeURIComponent(hashVal) + '/' + encodeURIComponent(fid),
                                timeout: NETWORK_CONFIG.TORRSERVER_FFP_TIMEOUT_MS,
                                useNative: true
                            }, function (ffpJson) {
                                delete inFlightRequests[reqKey];
                                if (!state.destroyed && ffpJson && isArray(ffpJson.streams) && ffpJson.streams.length > 0) {
                                    var analyzed = analyzeFfprobeStreams(ffpJson.streams, 'torrserver_ffp');
                                    analyzed.ids = getTorrentIdentifiers(targetEl);
                                    if (analyzed.status === 'verified') {
                                        targetEl.ffprobe = ffpJson.streams;
                                        targetEl._kodek = analyzed;
                                        cacheSet(analyzed.ids, analyzed);
                                        state.diag.torrserverEnriched++;
                                        if (onUpdated) onUpdated();
                                    }
                                }
                                done();
                            }, function () {
                                delete inFlightRequests[reqKey];
                                done();
                            });
                            state.aborts.push(abortFfp);
                        });
                    })(unverifiedByHash[h], h, fileId);
                }
            }, function () {
                // Non-fatal: TorrServer list failed
            });
            state.aborts.push(abortList);
        }, function () {
            state.diag.torrserverFfpAvailable = false;
            setHostBackoff(tsUrl);
        });
        state.aborts.push(abortStatus);
    }

    /**
     * Explicit user-triggered probe of a single torrent via TorrServer /ffp (reads container header only,
     * uses save_to_db: false, and cleans up temporary entry if it was not already on TorrServer).
     */
    function probeSingleTorrentViaTorrServer(element, onDone) {
        var tsUrl = getTorrServerBaseUrl();
        if (!tsUrl) {
            return onDone(false, 'TorrServer не настроен в Lampa');
        }
        var ids = getTorrentIdentifiers(element);
        var link = element.MagnetUri || element.magnet || element.Link || '';
        if (!link || !ids.infohash) {
            return onDone(false, 'Отсутствует magnet-ссылка или infohash');
        }

        safeJsonRequest({
            url: tsUrl + '/ffp/status',
            timeout: NETWORK_CONFIG.TORRSERVER_STATUS_TIMEOUT_MS,
            useNative: true
        }, function (st) {
            if (!st || !st.available) {
                return onDone(false, 'На TorrServer недоступен модуль ffprobe');
            }

            // Check if already present in TorrServer so we never remove user's own saved torrents
            safeJsonRequest({
                url: tsUrl + '/torrents',
                postData: JSON.stringify({ action: 'get', hash: ids.infohash }),
                timeout: NETWORK_CONFIG.TORRSERVER_STATUS_TIMEOUT_MS,
                useNative: true
            }, function (existing) {
                var alreadyExisted = !!(existing && existing.hash);
                var existingFileId = alreadyExisted ? selectBestMediaFileId(existing.file_stats) : null;

                function runProbe(fileId, shouldCleanup) {
                    safeJsonRequest({
                        url: tsUrl + '/ffp/' + encodeURIComponent(ids.infohash) + '/' + encodeURIComponent(fileId),
                        timeout: NETWORK_CONFIG.TORRSERVER_FFP_TIMEOUT_MS,
                        useNative: true
                    }, function (ffpJson) {
                        function cleanupIfNeeded() {
                            if (!shouldCleanup) return;
                            safeJsonRequest({
                                url: tsUrl + '/torrents',
                                postData: JSON.stringify({ action: 'rem', hash: ids.infohash }),
                                timeout: 4000,
                                useNative: true
                            });
                        }
                        cleanupIfNeeded();
                        if (ffpJson && isArray(ffpJson.streams) && ffpJson.streams.length > 0) {
                            var analyzed = analyzeFfprobeStreams(ffpJson.streams, 'torrserver_ffp');
                            analyzed.ids = ids;
                            if (analyzed.status === 'verified') {
                                element.ffprobe = ffpJson.streams;
                                element._kodek = analyzed;
                                cacheSet(ids, analyzed);
                                return onDone(true, analyzed);
                            }
                        }
                        onDone(false, 'ffprobe не обнаружил аудиодорожек');
                    }, function (err) {
                        if (shouldCleanup) {
                            safeJsonRequest({
                                url: tsUrl + '/torrents',
                                postData: JSON.stringify({ action: 'rem', hash: ids.infohash }),
                                timeout: 4000,
                                useNative: true
                            });
                        }
                        onDone(false, 'Ошибка /ffp: ' + (err && err.message || 'нет ответа'));
                    });
                }

                if (alreadyExisted && existingFileId !== null) {
                    return runProbe(existingFileId, false);
                }

                // Temporarily add with save_to_db: false (never modifies TorrServer settings or DB)
                safeJsonRequest({
                    url: tsUrl + '/torrents',
                    postData: JSON.stringify({
                        action: 'add',
                        link: link,
                        title: '[Kodek Probe] ' + shortText(element.Title || ids.infohash, 60),
                        save_to_db: false
                    }),
                    timeout: NETWORK_CONFIG.TORRSERVER_FFP_TIMEOUT_MS,
                    useNative: true
                }, function (added) {
                    var fid = selectBestMediaFileId(added && added.file_stats);
                    if (fid === null) {
                        // Brief retry for metadata fetch from peers
                        setTimeout(function () {
                            safeJsonRequest({
                                url: tsUrl + '/torrents',
                                postData: JSON.stringify({ action: 'get', hash: ids.infohash }),
                                timeout: 6000,
                                useNative: true
                            }, function (info2) {
                                var fid2 = selectBestMediaFileId(info2 && info2.file_stats);
                                if (fid2 !== null) {
                                    runProbe(fid2, !alreadyExisted);
                                } else {
                                    if (!alreadyExisted) {
                                        safeJsonRequest({
                                            url: tsUrl + '/torrents',
                                            postData: JSON.stringify({ action: 'rem', hash: ids.infohash }),
                                            timeout: 4000,
                                            useNative: true
                                        });
                                    }
                                    onDone(false, 'Не удалось получить список файлов торрента (мало сидов)');
                                }
                            }, function () {
                                onDone(false, 'Таймаут получения метаданных торрента');
                            });
                        }, 2500);
                    } else {
                        runProbe(fid, !alreadyExisted);
                    }
                }, function (err) {
                    onDone(false, 'Ошибка обращения к TorrServer: ' + (err && err.message || 'нет связи'));
                });
            }, function () {
                onDone(false, 'TorrServer не отвечает');
            });
        }, function () {
            onDone(false, 'TorrServer недоступен или не поддерживает /ffp');
        });
    }

    /**
     * Runs optional read-only TorrServer /ffp enrichment strictly for torrents already present
     * on the user's TorrServer. Never accesses Lampa's Parser settings or external parser URLs.
     */
    function startAsyncEnrichment(state, onUpdated) {
        if (!state || state.destroyed || !isArray(state.rawResults) || state.rawResults.length === 0) return;

        var unverifiedCount = 0;
        for (var i = 0; i < state.rawResults.length; i++) {
            if (analyzeTorrentElement(state.rawResults[i]).status !== 'verified') {
                unverifiedCount++;
            }
        }
        if (unverifiedCount === 0) return;

        // Read-only TorrServer /ffp check for torrents already loaded in user's TorrServer
        runReadOnlyTorrServerEnrichment(state, onUpdated);
    }

    // =========================================================================
    // Statistics Computation for UI & Diagnostics
    // =========================================================================

    function computeSessionStats(state) {
        var raw = (state && isArray(state.rawResults)) ? state.rawResults : [];
        var selected = getSelectedCodecs();
        var showUnverified = getShowUnverified();
        var langOptions = getCurrentLangOptions();
        var codecFilterActive = isAudioFilterActive(selected);
        var langFilterActive = isLangFilterActive(langOptions);
        var filterActive = codecFilterActive || langFilterActive;
        var activeProfile = getActiveDeviceProfile();

        var codecCounts = {};
        for (var i = 0; i < CODEC_REGISTRY.length; i++) {
            codecCounts[CODEC_REGISTRY[i].id] = 0;
        }

        var langCounts = { rus: 0, eng: 0 };
        var verified = 0;
        var unverified = 0;
        var passed = 0;
        var hiddenByAudio = 0;
        var hiddenByLangCoupling = 0;
        var withInfoHash = 0;
        var withDetailsUrl = 0;
        var mixedMultiCodec = 0;
        var totalAudioTracks = 0;
        var unknownCodecHits = {};
        var sourceBreakdown = {};

        for (var j = 0; j < raw.length; j++) {
            var el = raw[j];
            var an = analyzeTorrentElement(el);
            var ids = an.ids || getTorrentIdentifiers(el);

            if (ids.infohash) withInfoHash++;
            if (ids.detailsUrl) withDetailsUrl++;

            var srcKey = an.source || 'none';
            sourceBreakdown[srcKey] = (sourceBreakdown[srcKey] || 0) + 1;

            if (an.status === 'verified') {
                verified++;
                totalAudioTracks += (an.audioTrackCount || 0);
                if (an.codecs.length > 1) mixedMultiCodec++;
                for (var c = 0; c < an.codecs.length; c++) {
                    var cid = an.codecs[c];
                    codecCounts[cid] = (codecCounts[cid] || 0) + 1;
                }
                if (isArray(an.unknownCodecs)) {
                    for (var u = 0; u < an.unknownCodecs.length; u++) {
                        var uName = an.unknownCodecs[u];
                        unknownCodecHits[uName] = (unknownCodecHits[uName] || 0) + 1;
                    }
                }
                // Count verified torrents with a compatible-codec track in RUS / ENG
                if (passesAudioFilter(an, selected, false, { enabled: true, languages: ['rus'] })) {
                    langCounts.rus++;
                }
                if (passesAudioFilter(an, selected, false, { enabled: true, languages: ['eng'] })) {
                    langCounts.eng++;
                }
            } else {
                unverified++;
            }

            var passesFull = passesAudioFilter(an, selected, showUnverified, langOptions);
            if (passesFull) {
                passed++;
            } else {
                hiddenByAudio++;
                if (langFilterActive && passesAudioFilter(an, selected, showUnverified, { enabled: false, languages: [] })) {
                    hiddenByLangCoupling++;
                }
            }
        }

        return {
            total: raw.length,
            verified: verified,
            unverified: unverified,
            verifiedPct: raw.length > 0 ? Math.round((verified / raw.length) * 100) : 0,
            passedAudioFilter: passed,
            hiddenByAudio: hiddenByAudio,
            hiddenByLangCoupling: hiddenByLangCoupling,
            filterActive: filterActive,
            codecFilterActive: codecFilterActive,
            langFilterActive: langFilterActive,
            deviceProfile: activeProfile,
            selectedCodecs: selected,
            langOptions: langOptions,
            langCounts: langCounts,
            showUnverified: showUnverified,
            withInfoHash: withInfoHash,
            withDetailsUrl: withDetailsUrl,
            mixedMultiCodec: mixedMultiCodec,
            totalAudioTracks: totalAudioTracks,
            codecCounts: codecCounts,
            unknownCodecHits: unknownCodecHits,
            sourceBreakdown: sourceBreakdown
        };
    }

    // =========================================================================
    // Native Lampa UI: Filter Menu, Submenu, Badges, Track Inspector & Diagnostics
    // =========================================================================

    function injectStyles() {
        if (typeof document === 'undefined' || document.getElementById('kodek-plugin-styles')) return;
        var css = ''
            + '.torrent-item__ffprobe > div.kodek-badge::before{display:none!important;}'
            + '.torrent-item__ffprobe > div.kodek-badge{'
            + '  background:rgba(255,255,255,0.14);'
            + '  box-shadow:inset 0 0 0 0.08em rgba(255,255,255,0.28);'
            + '  font-weight:600;'
            + '}'
            + '.torrent-item__ffprobe > div.kodek-badge--match{'
            + '  background:rgba(76,175,80,0.26);'
            + '  box-shadow:inset 0 0 0 0.09em rgba(129,199,132,0.65);'
            + '}'
            + '.torrent-item__ffprobe > div.kodek-badge--unverified{'
            + '  background:rgba(255,193,7,0.14);'
            + '  box-shadow:inset 0 0 0 0.08em rgba(255,213,79,0.45);'
            + '  opacity:0.85;'
            + '}'
            + '.kodek-diag{font-size:1.05em;line-height:1.45;}'
            + '.kodek-diag__section{margin-bottom:1.1em;padding:0.8em 1em;border-radius:0.4em;background:rgba(255,255,255,0.06);}'
            + '.kodek-diag__title{font-weight:700;font-size:1.08em;margin-bottom:0.45em;color:#fff;}'
            + '.kodek-diag__row{display:flex;justify-content:space-between;gap:1em;padding:0.18em 0;border-bottom:1px solid rgba(255,255,255,0.07);}'
            + '.kodek-diag__row:last-child{border-bottom:none;}'
            + '.kodek-diag__label{opacity:0.75;}'
            + '.kodek-diag__val{font-weight:600;text-align:right;word-break:break-word;}'
            + '.kodek-diag__chips{display:flex;flex-wrap:wrap;gap:0.4em;margin-top:0.35em;}'
            + '.kodek-diag__chip{background:rgba(255,255,255,0.12);padding:0.22em 0.55em;border-radius:0.3em;font-size:0.92em;}'
            + '.kodek-diag__ok{color:#81c784;}'
            + '.kodek-diag__warn{color:#ffd54f;}'
            + '.kodek-diag__err{color:#e57373;}';

        var style = document.createElement('style');
        style.id = 'kodek-plugin-styles';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(css));
        (document.head || document.documentElement).appendChild(style);
    }

    function formatSelectedLangsShort(langOptions) {
        if (!langOptions || !langOptions.enabled || !isArray(langOptions.languages) || langOptions.languages.length === 0) {
            return '';
        }
        var parts = [];
        for (var i = 0; i < langOptions.languages.length; i++) {
            var code = langOptions.languages[i];
            parts.push(LANGUAGE_MAP[code] ? LANGUAGE_MAP[code].short : code.toUpperCase());
        }
        return parts.join('/');
    }

    function getAudioFilterSummaryText(selectedOpt, showUnverifiedOpt, langOpt) {
        var sel = isArray(selectedOpt) ? selectedOpt : getSelectedCodecs();
        var showUnv = typeof showUnverifiedOpt === 'boolean' ? showUnverifiedOpt : getShowUnverified();
        var lOpt = langOpt || getCurrentLangOptions();
        var langShort = formatSelectedLangsShort(lOpt);
        var profile = getActiveDeviceProfile();
        var codecActive = isAudioFilterActive(sel);

        if (!codecActive && !langShort) {
            if (sel.length >= CODEC_REGISTRY.length) {
                return 'Все (фильтр отключён)';
            }
            return 'Любой (фильтр отключён)';
        }

        var parts = [];
        if (codecActive) {
            if (profile) {
                parts.push(profile.short);
            } else {
                var shorts = [];
                for (var i = 0; i < sel.length; i++) {
                    var def = CODEC_MAP[sel[i]];
                    shorts.push(def ? def.short : sel[i]);
                }
                parts.push(shorts.join(', '));
            }
        }
        if (langShort) {
            parts.push('Язык: ' + langShort);
        }
        if (!showUnv) {
            parts.push('без непроверенных');
        }
        return parts.join(' · ');
    }

    function getAudioFilterShortPillText() {
        var sel = getSelectedCodecs();
        var lOpt = getCurrentLangOptions();
        var codecActive = isAudioFilterActive(sel);
        var langShort = formatSelectedLangsShort(lOpt);

        if (!codecActive && !langShort) return '';

        var profile = getActiveDeviceProfile();
        var parts = [];
        if (codecActive) {
            if (profile) {
                parts.push(profile.short);
            } else {
                var shorts = [];
                for (var i = 0; i < sel.length; i++) {
                    var def = CODEC_MAP[sel[i]];
                    shorts.push(def ? def.short : sel[i]);
                }
                parts.push(shorts.join(', '));
            }
        }
        if (langShort) {
            parts.push(langShort);
        }
        return parts.join(' · ');
    }

    function updateFilterButtonBadge(inst) {
        if (!inst || typeof inst.render !== 'function') return;
        try {
            var root = inst.render();
            if (!root || !root.find) return;
            var pill = root.find('.filter--filter > div');
            if (!pill || !pill.length) return;

            var shortCodecs = getAudioFilterShortPillText();
            if (!shortCodecs) return;

            var existing = trimStr(pill.text());
            if (pill.hasClass('hide') || !existing) {
                pill.text(shortText('Аудиокодеки: ' + shortCodecs, 36)).removeClass('hide');
            } else if (existing.indexOf('Аудио') === -1) {
                pill.text(shortText(existing + ', Аудио: ' + shortCodecs, 42)).removeClass('hide');
            }
        } catch (e) {}
    }

    function decorateTorrentCard(element, item) {
        if (!element || !item || !item.find) return;
        try {
            var ffprobeElem = item.find('.torrent-item__ffprobe');
            if (!ffprobeElem || !ffprobeElem.length) return;

            ffprobeElem.find('.kodek-badge').remove();

            var analysis = analyzeTorrentElement(element);
            var selected = getSelectedCodecs();
            var langOptions = getCurrentLangOptions();
            var codecFilterActive = isAudioFilterActive(selected);
            var langFilterActive = isLangFilterActive(langOptions);
            var matchedCodecsMap = {};

            if (analysis.status === 'verified' && (codecFilterActive || langFilterActive)) {
                var tracks = isArray(analysis.tracks) ? analysis.tracks : [];
                if (langFilterActive && tracks.length > 0) {
                    for (var ti = 0; ti < tracks.length; ti++) {
                        var tr = tracks[ti];
                        if (langOptions.languages.indexOf(getTrackLangCode(tr)) === -1) continue;
                        var tc = getTrackCodecs(tr);
                        for (var tci = 0; tci < tc.length; tci++) {
                            if (!codecFilterActive || selected.indexOf(tc[tci]) !== -1) {
                                matchedCodecsMap[tc[tci]] = true;
                            }
                        }
                    }
                } else if (codecFilterActive) {
                    for (var si = 0; si < selected.length; si++) {
                        matchedCodecsMap[selected[si]] = true;
                    }
                }
            }

            if (analysis.status === 'verified') {
                if (analysis.codecs.length > 0) {
                    for (var i = 0; i < analysis.codecs.length; i++) {
                        var cid = analysis.codecs[i];
                        var def = CODEC_MAP[cid];
                        var label = def ? def.short : cid.toUpperCase();
                        var isMatch = !!matchedCodecsMap[cid];
                        var cls = 'kodek-badge' + (isMatch ? ' kodek-badge--match' : '');
                        ffprobeElem.append('<div class="' + cls + '">' + escapeHtml(label) + '</div>');
                    }
                } else if (analysis.unknownCodecs && analysis.unknownCodecs.length > 0) {
                    ffprobeElem.append('<div class="kodek-badge">' + escapeHtml(analysis.unknownCodecs.join(', ').toUpperCase()) + '</div>');
                }
                ffprobeElem.removeClass('hide');
            } else {
                ffprobeElem.append('<div class="kodek-badge kodek-badge--unverified">Не проверено</div>');
                ffprobeElem.removeClass('hide');
            }
        } catch (e) {
            logEvent('warn', 'Failed to render codec badge on torrent item', e && e.message);
        }
    }

    function showTrackInspectorModal(element, inst, state) {
        var L = getLampa();
        if (!L || !L.Select) return;

        var analysis = analyzeTorrentElement(element);
        var selected = getSelectedCodecs();
        var showUnv = getShowUnverified();
        var langOptions = getCurrentLangOptions();
        var codecActive = isAudioFilterActive(selected);
        var langActive = isLangFilterActive(langOptions);
        var passed = passesAudioFilter(analysis, selected, showUnv, langOptions);
        var rawCtrl = L.Controller && L.Controller.enabled ? L.Controller.enabled().name : 'content';
        var enabledCtrl = (rawCtrl && rawCtrl !== 'select') ? rawCtrl : 'content';

        var items = [];
        items.push({
            title: analysis.status === 'verified'
                ? 'Статус: Проверено (' + analysis.audioTrackCount + ' аудиодорож.)'
                : 'Статус: Не проверено',
            subtitle: 'Источник: ' + (analysis.source || 'нет данных')
                + ' · Фильтр: ' + (passed ? 'проходит' : 'скрывается')
                + (analysis.ids && analysis.ids.infohash ? ' · Hash: ' + analysis.ids.infohash.slice(0, 12) + '…' : ''),
            noenter: true
        });

        if (analysis.status === 'verified' && isArray(analysis.tracks) && analysis.tracks.length > 0) {
            items.push({ title: 'Аудиодорожки (ffprobe)', separator: true });
            for (var i = 0; i < analysis.tracks.length; i++) {
                var tr = analysis.tracks[i];
                var codecLabels = [];
                var trCodecs = tr.codecs || tr.c || [];
                for (var j = 0; j < trCodecs.length; j++) {
                    var def = CODEC_MAP[trCodecs[j]];
                    codecLabels.push(def ? def.short : trCodecs[j]);
                }
                if (codecLabels.length === 0) {
                    codecLabels.push((tr.rawCodec || tr.rc || 'unknown').toUpperCase());
                }
                var ch = tr.channels || tr.ch || 0;
                var chStr = ch === 8 ? '7.1' : (ch === 6 ? '5.1' : (ch === 2 ? '2.0' : (ch ? ch + 'ch' : '')));
                var br = tr.bitrate || tr.br || 0;
                var brStr = br > 0 ? Math.round(br / 1000) + ' kbps' : '';
                var lang = String(tr.language || tr.l || '').toUpperCase();
                var titleStr = tr.title || tr.t || '';
                var sf = tr.sampleFmt || tr.sf || '';

                var subParts = [];
                if (lang) subParts.push(lang);
                if (chStr) subParts.push(chStr);
                if (brStr) subParts.push(brStr);
                if (sf) subParts.push(sf);
                if (titleStr) subParts.push(titleStr);

                var trPassMark = '';
                if (codecActive || langActive) {
                    var trCodecOk = !codecActive || trackMatchesCodecs(tr, selected);
                    var trLangOk = !langActive || langOptions.languages.indexOf(getTrackLangCode(tr)) !== -1;
                    trPassMark = (trCodecOk && trLangOk) ? '  [✓]' : '  [✕]';
                }

                items.push({
                    title: '#' + (i + 1) + '  ' + codecLabels.join(' / ') + trPassMark,
                    subtitle: subParts.join(' · ') || (tr.rawCodec || tr.rc || ''),
                    noenter: true
                });
            }
        } else if (getTorrServerBaseUrl()) {
            items.push({ title: 'Дополнительная проверка', separator: true });
            items.push({
                title: 'Проверить дорожки через TorrServer (/ffp)',
                subtitle: 'Анализ заголовка файла без скачивания видео целиком',
                onSelect: function () {
                    if (L.Noty) L.Noty.show('Kodek: запрос ffprobe к TorrServer…');
                    probeSingleTorrentViaTorrServer(element, function (ok, res) {
                        if (ok) {
                            if (L.Noty) L.Noty.show('Kodek: обнаружены кодеки — ' + (res.codecs.join(', ') || 'неизвестные'));
                            if (inst && typeof inst.applyFilter === 'function' && (!state || !state.destroyed)) {
                                applyAudioFilterNow(inst, state);
                            }
                            showTrackInspectorModal(element, inst, state);
                        } else {
                            if (L.Noty) L.Noty.show('Kodek: ' + res);
                            if (L.Controller) L.Controller.toggle(enabledCtrl);
                        }
                    });
                }
            });
        }

        L.Select.show({
            title: 'Аудиодорожки (Kodek)',
            items: items,
            onBack: function () {
                if (L.Controller) L.Controller.toggle(enabledCtrl);
            },
            onSelect: function () {
                if (L.Controller) L.Controller.toggle(enabledCtrl);
            }
        });
    }

    function buildDiagnosticsHtml(state) {
        var stats = computeSessionStats(state);
        var cache = getCacheStats();
        var diag = (state && state.diag) ? state.diag : {};
        var tsUrl = getTorrServerBaseUrl();

        function row(label, val, cls) {
            return '<div class="kodek-diag__row">'
                + '<span class="kodek-diag__label">' + escapeHtml(label) + '</span>'
                + '<span class="kodek-diag__val' + (cls ? ' ' + cls : '') + '">' + escapeHtml(val) + '</span>'
                + '</div>';
        }

        var html = '<div class="kodek-diag">';

        // 1. Active Lampa Parser Results (Kodek never reads or changes Lampa parser settings)
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">1. Активный парсер Lampa</div>';
        html += row('Настройки парсера Lampa', 'Не используются и не изменяются плагином', 'kodek-diag__ok');
        html += row('Формат ответа парсера', diag.isJacRedResponse ? 'JacRed (флаг jacred:true)' : 'Стандартный ответ парсера', diag.isJacRedResponse ? 'kodek-diag__ok' : 'kodek-diag__warn');
        html += row('Всего раздач в текущем поиске', String(stats.total));
        html += '</div>';

        // 2. Audio Track Metadata Availability
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">2. Наличие метаданных аудиодорожек (ffprobe)</div>';
        html += row('Проверено (с аудио ffprobe)', stats.verified + ' из ' + stats.total + ' (' + stats.verifiedPct + '%)', stats.verified > 0 ? 'kodek-diag__ok' : 'kodek-diag__warn');
        html += row('Не проверено (без ffprobe)', String(stats.unverified), stats.unverified > 0 ? 'kodek-diag__warn' : 'kodek-diag__ok');
        html += row('Всего проанализировано аудиодорожек', String(stats.totalAudioTracks));
        html += row('Раздачи с несколькими кодеками (напр. DTS+AC3)', String(stats.mixedMultiCodec));
        var srcList = Object.keys(stats.sourceBreakdown);
        if (srcList.length) {
            var srcPairs = [];
            for (var si = 0; si < srcList.length; si++) {
                srcPairs.push(srcList[si] + ': ' + stats.sourceBreakdown[srcList[si]]);
            }
            html += row('Источники метаданных', srcPairs.join(', '));
        }
        html += '</div>';

        // 3. Identifiers & Optional TorrServer /ffp
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">3. Идентификаторы раздач и TorrServer /ffp</div>';
        html += row('Раздачи с BitTorrent InfoHash (BTIH)', stats.withInfoHash + ' / ' + stats.total);
        html += row('Раздачи с Details URL трекера', stats.withDetailsUrl + ' / ' + stats.total);
        html += row('TorrServer /ffp', tsUrl ? (diag.torrserverFfpAvailable ? 'доступен (обогащено: ' + (diag.torrserverEnriched || 0) + ')' : 'настроен (' + tsUrl + ')') : 'не настроен');
        html += '</div>';

        // 4. Detected Audio Codecs
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">4. Определение аудиокодеков</div>';
        var chips = '';
        for (var ci = 0; ci < CODEC_REGISTRY.length; ci++) {
            var def = CODEC_REGISTRY[ci];
            var cnt = stats.codecCounts[def.id] || 0;
            if (cnt > 0) {
                chips += '<span class="kodek-diag__chip">' + escapeHtml(def.short) + ': ' + cnt + '</span>';
            }
        }
        var unkKeys = Object.keys(stats.unknownCodecHits);
        for (var ui = 0; ui < unkKeys.length; ui++) {
            chips += '<span class="kodek-diag__chip kodek-diag__warn">unknown(' + escapeHtml(unkKeys[ui]) + '): ' + stats.unknownCodecHits[unkKeys[ui]] + '</span>';
        }
        html += '<div class="kodek-diag__chips">' + (chips || '<span class="kodek-diag__label">Кодеки ещё не обнаружены в текущем поиске</span>') + '</div>';
        html += '</div>';

        // 5. Filter State
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">5. Работа фильтра</div>';
        html += row('Режим фильтра', stats.filterActive ? 'Активен (логика ИЛИ / OR)' : 'Отключён (показываются все)', stats.filterActive ? 'kodek-diag__ok' : '');
        html += row('Профиль телевизора', stats.deviceProfile ? stats.deviceProfile.title : 'Выключен (ручной выбор)');
        html += row('Связка с языком озвучки', stats.langFilterActive ? ('Включена (' + formatSelectedLangsShort(stats.langOptions) + ')') : 'Выключена');
        html += row('Выбранные кодеки', getAudioFilterSummaryText(stats.selectedCodecs, stats.showUnverified, stats.langOptions));
        html += row('Непроверенные раздачи', stats.showUnverified ? 'Показывать' : 'Скрывать');
        html += row('Проходят аудиофильтр / скрыто', stats.passedAudioFilter + ' / ' + stats.hiddenByAudio);
        if (stats.langFilterActive) {
            html += row('Скрыто из-за несовпадения языка на дорожке', String(stats.hiddenByLangCoupling || 0));
        }
        html += '</div>';

        // 6. Cache State
        html += '<div class="kodek-diag__section">';
        html += '<div class="kodek-diag__title">6. Состояние кеша (Kodek v' + PLUGIN_VERSION + ')</div>';
        html += row('Записей в кеше (проверено / непроверено)', cache.total + ' (' + cache.verified + ' / ' + cache.unverified + ') из ' + cache.maxEntries);
        html += row('Попадания / промахи кеша', cache.hits + ' / ' + cache.misses);
        html += row('Записей / вытеснений (LRU)', cache.writes + ' / ' + cache.evictions);
        html += row('Подробное логирование в консоль', isDebugEnabled() ? 'Включено' : 'Выключено');
        html += '</div>';

        html += '</div>';
        return html;
    }

    function openDiagnosticsModal(inst, state, onClose) {
        var L = getLampa();
        if (!L || !L.Modal) {
            if (onClose) onClose();
            return;
        }

        var html = $(buildDiagnosticsHtml(state));
        L.Modal.open({
            title: 'Диагностика Kodek v' + PLUGIN_VERSION,
            size: 'large',
            align: 'center',
            mask: true,
            buttons_position: 'outside',
            html: html,
            buttons: [
                {
                    name: 'Очистить кеш',
                    onSelect: function () {
                        clearCodecCache();
                        if (L.Noty) L.Noty.show('Kodek: кеш аудиокодеков очищен');
                        L.Modal.close();
                        openDiagnosticsModal(inst, state, onClose);
                    }
                },
                {
                    name: isDebugEnabled() ? 'Выкл. лог в консоль' : 'Вкл. лог в консоль',
                    onSelect: function () {
                        setDebugEnabled(!isDebugEnabled());
                        L.Modal.close();
                        openDiagnosticsModal(inst, state, onClose);
                    }
                },
                {
                    name: 'Закрыть',
                    onSelect: function () {
                        L.Modal.close();
                        if (onClose) onClose();
                    }
                }
            ],
            onBack: function () {
                L.Modal.close();
                if (onClose) onClose();
            }
        });
    }

    function applyAudioFilterNow(inst, state) {
        if (!inst || (state && state.destroyed)) return;
        try {
            if (state && state.searchParams) {
                state.searchParams.page = 1;
            }
            if (typeof inst.applyFilter === 'function') {
                inst.applyFilter();
            }
        } catch (e) {
            logEvent('error', 'Failed to apply audio codec filter', e && e.message);
        }
    }

    /**
     * Opens the native Lampa Select submenu for choosing a TV / Device audio codec profile.
     */
    function openDeviceProfileSubmenu(inst, state, reopenAudioMenu) {
        var L = getLampa();
        if (!L || !L.Select) return;

        var currentId = getDeviceProfileId();
        var items = [];

        items.push({
            title: 'Отключить профиль (снять ограничения)',
            subtitle: 'Отключает пресет телевизора и сбрасывает выбор кодеков',
            selected: !currentId,
            noselect: true,
            kodek_profile_id: 'off',
            onSelect: function () {
                applyDeviceProfile('');
                applyAudioFilterNow(inst, state);
                if (reopenAudioMenu) reopenAudioMenu();
            }
        });

        items.push({
            title: 'Выберите ваш телевизор или устройство',
            separator: true
        });

        for (var i = 0; i < DEVICE_PROFILES.length; i++) {
            (function (prof) {
                items.push({
                    title: prof.title,
                    subtitle: prof.description,
                    selected: currentId === prof.id,
                    noselect: true,
                    kodek_profile_id: prof.id,
                    onSelect: function () {
                        applyDeviceProfile(prof.id);
                        applyAudioFilterNow(inst, state);
                        if (L.Noty) L.Noty.show('Kodek: применён профиль «' + prof.short + '»');
                        if (reopenAudioMenu) reopenAudioMenu();
                    }
                });
            })(DEVICE_PROFILES[i]);
        }

        L.Select.show({
            title: 'Профиль телевизора',
            items: items,
            onBack: function () {
                if (reopenAudioMenu) reopenAudioMenu();
            }
        });
    }

    /**
     * Opens the native Lampa Select submenu for «Аудиокодеки».
     */
    function openAudioCodecSubmenu(inst, state, reopenParent) {
        var L = getLampa();
        if (!L || !L.Select) return;

        var selected = getSelectedCodecs();
        var showUnverified = getShowUnverified();
        var activeProfile = getActiveDeviceProfile();
        var langEnabled = getLangCouplingEnabled();
        var selectedLangs = getSelectedLanguages();
        var stats = computeSessionStats(state);

        var items = [];

        // 1. TV / Device Codec Profile selector
        items.push({
            title: 'Телевизор / устройство',
            separator: true
        });

        items.push({
            title: 'Профиль телевизора',
            subtitle: activeProfile
                ? (activeProfile.title + ' — ' + activeProfile.description)
                : 'Выключен (ручной выбор кодеков) · выберите модель ТВ (напр. LG G5 OLED)',
            noselect: true,
            kodek_action: 'device_profile',
            onSelect: function () {
                openDeviceProfileSubmenu(inst, state, function () {
                    openAudioCodecSubmenu(inst, state, reopenParent);
                });
            }
        });

        // 2. Toggleable Language + Codec track coupling (RUS / ENG)
        items.push({
            title: 'Связка с языком озвучки',
            separator: true
        });

        var langCouplingItem = {
            title: 'Учитывать язык озвучки (связка с кодеком)',
            subtitle: langEnabled
                ? ('Включено — подходящий кодек должен быть именно на дорожке ' + (formatSelectedLangsShort({ enabled: true, languages: selectedLangs }) || 'выбранного языка'))
                : 'Выключено — проверяется только кодек на любой аудиодорожке',
            checkbox: true,
            checked: langEnabled,
            noselect: true,
            kodek_action: 'lang_coupling',
            onDraw: function (domEl) {
                langCouplingDom = domEl;
            },
            onCheck: function (itemObj) {
                var nextEnabled = !!itemObj.checked;
                setLangCouplingEnabled(nextEnabled);
                if (nextEnabled) {
                    var curL = getSelectedLanguages();
                    for (var s = 0; s < langItemsMeta.length; s++) {
                        var isOn = curL.indexOf(langItemsMeta[s].id) !== -1;
                        langItemsMeta[s].item.checked = isOn;
                        if (langItemsMeta[s].dom) {
                            langItemsMeta[s].dom.toggleClass('selectbox-item--checked', isOn);
                        }
                    }
                }
                refreshLangUiState();
                applyAudioFilterNow(inst, state);
            }
        };
        var langCouplingDom = null;
        var langItemsMeta = [];

        function refreshLangUiState() {
            var en = getLangCouplingEnabled();
            var langs = getSelectedLanguages();
            langCouplingItem.checked = en;
            langCouplingItem.subtitle = en
                ? ('Включено — подходящий кодек должен быть именно на дорожке ' + (formatSelectedLangsShort({ enabled: true, languages: langs }) || 'выбранного языка'))
                : 'Выключено — проверяется только кодек на любой аудиодорожке';
            if (langCouplingDom && langCouplingDom.find) {
                langCouplingDom.toggleClass('selectbox-item--checked', en);
                langCouplingDom.find('.selectbox-item__subtitle').text(langCouplingItem.subtitle);
            }
            for (var m = 0; m < langItemsMeta.length; m++) {
                var meta = langItemsMeta[m];
                meta.item.ghost = !en;
                if (meta.dom && meta.dom.css) {
                    meta.dom.css('opacity', en ? '' : 0.5);
                }
            }
        }

        items.push(langCouplingItem);

        for (var li = 0; li < SUPPORTED_LANGUAGES.length; li++) {
            (function (langDef) {
                var lCount = (stats.langCounts && stats.langCounts[langDef.id]) || 0;
                var lSub = stats.total > 0
                    ? ('Раздач с подходящим кодеком на ' + langDef.short + ': ' + lCount + ' из ' + stats.verified)
                    : ('Требовать совместимый кодек на дорожке ' + langDef.short);
                var metaEntry = { id: langDef.id, item: null, dom: null };
                var langItemObj = {
                    title: langDef.title,
                    subtitle: lSub,
                    checkbox: true,
                    checked: selectedLangs.indexOf(langDef.id) !== -1,
                    ghost: !langEnabled,
                    noselect: true,
                    kodek_lang: langDef.id,
                    onDraw: function (domEl) {
                        metaEntry.dom = domEl;
                    },
                    onCheck: function (itemObj) {
                        var curLangs = getSelectedLanguages();
                        var idx = curLangs.indexOf(langDef.id);
                        if (itemObj.checked && idx === -1) {
                            curLangs.push(langDef.id);
                        } else if (!itemObj.checked && idx !== -1) {
                            curLangs.splice(idx, 1);
                        }
                        setSelectedLanguages(curLangs);
                        // Auto-enable language coupling when user explicitly turns a language on
                        if (itemObj.checked && !getLangCouplingEnabled()) {
                            setLangCouplingEnabled(true);
                        } else if (curLangs.length === 0 && getLangCouplingEnabled()) {
                            setLangCouplingEnabled(false);
                        }
                        refreshLangUiState();
                        applyAudioFilterNow(inst, state);
                    }
                };
                metaEntry.item = langItemObj;
                langItemsMeta.push(metaEntry);
                items.push(langItemObj);
            })(SUPPORTED_LANGUAGES[li]);
        }

        // 3. Individual Audio Codecs (OR)
        items.push({
            title: 'Аудиокодеки (логика ИЛИ)',
            separator: true
        });

        // Select All action (Scenario 3: selecting all disables codec filtering)
        items.push({
            title: 'Выбрать все',
            subtitle: 'Выбрать все ' + CODEC_REGISTRY.length + ' кодеков (отключает фильтрацию по кодекам)',
            noselect: true,
            onSelect: function () {
                var allIds = [];
                for (var i = 0; i < CODEC_REGISTRY.length; i++) {
                    allIds.push(CODEC_REGISTRY[i].id);
                }
                setDeviceProfileId('');
                setSelectedCodecs(allIds);
                applyAudioFilterNow(inst, state);
                openAudioCodecSubmenu(inst, state, reopenParent);
            }
        });

        // Reset Selection action
        items.push({
            title: 'Сбросить выбор',
            subtitle: 'Сбросить профиль ТВ, кодеки и связку с языком (показать все раздачи)',
            noselect: true,
            onSelect: function () {
                setDeviceProfileId('');
                setSelectedCodecs([]);
                setLangCouplingEnabled(false);
                applyAudioFilterNow(inst, state);
                openAudioCodecSubmenu(inst, state, reopenParent);
            }
        });

        // Individual codec checkboxes
        for (var i = 0; i < CODEC_REGISTRY.length; i++) {
            (function (def) {
                var count = stats.codecCounts[def.id] || 0;
                var sub = stats.total > 0
                    ? ('Найдено в ' + count + ' из ' + stats.verified + ' проверенных раздач')
                    : 'Переключатель кодека';

                items.push({
                    title: def.title,
                    subtitle: sub,
                    checkbox: true,
                    checked: selected.indexOf(def.id) !== -1,
                    noselect: true,
                    kodek_id: def.id,
                    onCheck: function (itemObj) {
                        var current = getSelectedCodecs();
                        var idx = current.indexOf(def.id);
                        if (itemObj.checked && idx === -1) {
                            current.push(def.id);
                        } else if (!itemObj.checked && idx !== -1) {
                            current.splice(idx, 1);
                        }
                        // Manual codec edit switches away from fixed TV preset to manual selection
                        setDeviceProfileId('');
                        setSelectedCodecs(current);
                        applyAudioFilterNow(inst, state);
                    }
                });
            })(CODEC_REGISTRY[i]);
        }

        items.push({
            title: 'Непроверенные раздачи',
            separator: true
        });

        items.push({
            title: 'Показывать непроверенные раздачи',
            subtitle: showUnverified
                ? ('Включено — раздачи без ffprobe (' + stats.unverified + ') отображаются')
                : ('Выключено — раздачи без ffprobe (' + stats.unverified + ') скрываются при активном фильтре'),
            checkbox: true,
            checked: showUnverified,
            noselect: true,
            onCheck: function (itemObj, domItem) {
                var nextVal = !!itemObj.checked;
                setShowUnverified(nextVal);
                itemObj.subtitle = nextVal
                    ? ('Включено — раздачи без ffprobe (' + stats.unverified + ') отображаются')
                    : ('Выключено — раздачи без ffprobe (' + stats.unverified + ') скрываются при активном фильтре');
                if (domItem && domItem.find) {
                    domItem.find('.selectbox-item__subtitle').text(itemObj.subtitle);
                }
                applyAudioFilterNow(inst, state);
            }
        });

        items.push({
            title: 'Диагностика и обслуживание',
            separator: true
        });

        if (stats.unverified > 0 && getTorrServerBaseUrl()) {
            var probeLimit = Math.min(stats.unverified, NETWORK_CONFIG.MAX_MANUAL_PROBE_ITEMS);
            items.push({
                title: 'Допроверить непроверенные (TorrServer /ffp)',
                subtitle: 'Проверить до ' + probeLimit + ' раздач без скачивания видео целиком',
                noselect: true,
                onSelect: function () {
                    runBatchTorrServerProbe(inst, state, probeLimit);
                    if (reopenParent) reopenParent();
                }
            });
        }

        items.push({
            title: 'Диагностика Kodek',
            subtitle: 'Активный парсер · ffprobe (' + stats.verified + '/' + stats.total + ') · кеш (' + getCacheStats().total + ')',
            noselect: true,
            onSelect: function () {
                openDiagnosticsModal(inst, state, function () {
                    openAudioCodecSubmenu(inst, state, reopenParent);
                });
            }
        });

        L.Select.show({
            title: 'Аудиокодеки',
            items: items,
            onBack: function () {
                if (reopenParent) reopenParent();
            }
        });
    }

    function runBatchTorrServerProbe(inst, state, maxItems) {
        var L = getLampa();
        if (!state || state.destroyed || !isArray(state.rawResults)) return;

        var candidates = [];
        for (var i = 0; i < state.rawResults.length && candidates.length < maxItems; i++) {
            var el = state.rawResults[i];
            var an = analyzeTorrentElement(el);
            if (an.status !== 'verified' && an.ids && an.ids.infohash && (el.Seeders || 0) > 0) {
                candidates.push(el);
            }
        }
        if (candidates.length === 0) {
            if (L && L.Noty) L.Noty.show('Kodek: нет непроверенных раздач с активными сидами');
            return;
        }

        if (L && L.Noty) L.Noty.show('Kodek: фоновая проверка ' + candidates.length + ' раздач через TorrServer…');

        var probeQueue = createConcurrencyQueue(1);
        state.probeQueues.push(probeQueue);
        var updated = 0;
        var finished = 0;

        for (var j = 0; j < candidates.length; j++) {
            (function (target) {
                probeQueue.push(function (done) {
                    if (state.destroyed) return done();
                    probeSingleTorrentViaTorrServer(target, function (ok) {
                        finished++;
                        if (ok && !state.destroyed) {
                            updated++;
                            state.diag.torrserverEnriched++;
                            scheduleAsyncFilterRefresh(inst, state);
                        }
                        if (finished === candidates.length && !state.destroyed && L && L.Noty) {
                            L.Noty.show('Kodek: проверка завершена (обогащено ' + updated + ' из ' + candidates.length + ')');
                        }
                        done();
                    });
                });
            })(candidates[j]);
        }
    }

    function scheduleAsyncFilterRefresh(inst, state) {
        if (!inst || !state || state.destroyed) return;
        if (state.refreshTimer) clearTimeout(state.refreshTimer);
        state.refreshTimer = setTimeout(function () {
            state.refreshTimer = null;
            if (state.destroyed) return;
            applyAudioFilterNow(inst, state);
        }, 350);
    }

    // =========================================================================
    // Native Lampa Torrents & Select Integration Hooks
    // =========================================================================

    var pendingBindings = [];
    var instanceStates = [];

    function registerInstanceState(inst, state) {
        instanceStates.push({ inst: inst, state: state });
        if (instanceStates.length > 20) instanceStates.shift();
    }

    function getStateForInstance(inst) {
        for (var i = instanceStates.length - 1; i >= 0; i--) {
            if (instanceStates[i].inst === inst) return instanceStates[i].state;
        }
        return null;
    }

    function removeStateForInstance(inst) {
        for (var i = instanceStates.length - 1; i >= 0; i--) {
            if (instanceStates[i].inst === inst) {
                instanceStates.splice(i, 1);
            }
        }
    }

    function getActiveTorrentsContext() {
        var L = getLampa();
        if (!L || !L.Activity || typeof L.Activity.active !== 'function') return null;
        var act = L.Activity.active();
        if (!act || act.component !== 'torrents' || !act.activity || !act.activity.component) return null;
        var inst = act.activity.component;
        var state = getStateForInstance(inst);
        return { inst: inst, state: state };
    }

    function takePendingBinding(params) {
        for (var i = pendingBindings.length - 1; i >= 0; i--) {
            if (pendingBindings[i].params === params) {
                var found = pendingBindings[i];
                pendingBindings.splice(i, 1);
                return found;
            }
        }
        return null;
    }

    function isTorrentsFilterSelectMenu(activeObj) {
        if (!activeObj || !isArray(activeObj.items) || activeObj.items.length < 3) return false;
        var hasQuality = false;
        var hasVoice = false;
        for (var i = 0; i < activeObj.items.length; i++) {
            var it = activeObj.items[i];
            if (!it) continue;
            if (it.stype === 'quality') hasQuality = true;
            if (it.stype === 'voice') hasVoice = true;
        }
        return hasQuality && hasVoice;
    }

    /**
     * Injects «Аудиокодеки» natively into Lampa's Torrents «Фильтры» Select menu.
     */
    function handleSelectPreshow(event) {
        if (!event || !event.active) return;
        var activeObj = event.active;
        if (!isTorrentsFilterSelectMenu(activeObj)) return;

        var ctx = getActiveTorrentsContext();
        if (!ctx || !ctx.inst) return;

        var inst = ctx.inst;
        var state = ctx.state;
        var subtitle = getAudioFilterSummaryText();

        function reopenParentMenu() {
            var L = getLampa();
            if (!L || !L.Select) return;
            // Refresh our item's subtitle before reopening parent «Фильтры» menu
            for (var k = 0; k < activeObj.items.length; k++) {
                if (activeObj.items[k] && activeObj.items[k].stype === 'kodek_audio') {
                    activeObj.items[k].subtitle = getAudioFilterSummaryText();
                    break;
                }
            }
            L.Select.show(activeObj);
        }

        // Hook top-level Lampa «Сбросить» so resetting all filters also resets Audio Codecs natively
        if (!activeObj._kodekResetWrapped && typeof activeObj.onSelect === 'function') {
            var origParentOnSelect = activeObj.onSelect;
            activeObj._kodekResetWrapped = true;
            activeObj.onSelect = function (a) {
                if (a && a.reset) {
                    setDeviceProfileId('');
                    setSelectedCodecs([]);
                    setLangCouplingEnabled(false);
                }
                return origParentOnSelect.apply(this, arguments);
            };
        }

        // Update existing injected item if reopening, otherwise insert right after «Качество»
        var existingIdx = -1;
        var qualityIdx = -1;
        for (var i = 0; i < activeObj.items.length; i++) {
            var item = activeObj.items[i];
            if (!item) continue;
            if (item.stype === 'kodek_audio') existingIdx = i;
            if (item.stype === 'quality') qualityIdx = i;
        }

        var audioMenuItem = {
            title: 'Аудиокодеки',
            subtitle: subtitle,
            noselect: true,
            stype: 'kodek_audio',
            onSelect: function () {
                openAudioCodecSubmenu(inst, state, reopenParentMenu);
            }
        };

        if (existingIdx >= 0) {
            activeObj.items[existingIdx] = audioMenuItem;
        } else {
            var insertAt = qualityIdx >= 0 ? (qualityIdx + 1) : 1;
            activeObj.items.splice(insertAt, 0, audioMenuItem);
        }
    }

    function onTorrentResultsArrived(inst, state, params, data) {
        if (!state || state.destroyed || !data || !isArray(data.Results)) return;

        state.searchParams = params;
        state.dataRef = data;
        state.rawResults = data.Results.slice();
        state.diag.isJacRedResponse = !!data.jacred;
        state.diag.totalReceived = data.Results.length;

        // Priority 1: Synchronous analysis of built-in JacRed ffprobe + persistent cache lookup
        var verifiedCount = 0;
        for (var i = 0; i < state.rawResults.length; i++) {
            var an = analyzeTorrentElement(state.rawResults[i]);
            if (an.status === 'verified') verifiedCount++;
        }

        logEvent('info', 'Analyzed search results', {
            total: state.rawResults.length,
            verified: verifiedCount,
            unverified: state.rawResults.length - verifiedCount,
            isJacRed: !!data.jacred
        });

        // Optional non-blocking read-only TorrServer /ffp enrichment for unverified items
        if (verifiedCount < state.rawResults.length) {
            startAsyncEnrichment(state, function () {
                scheduleAsyncFilterRefresh(inst, state);
            });
        }
    }

    /**
     * Attaches a strictly passive, read-only observer to whichever Lampa.Parser.get is currently active.
     * Never modifies Lampa Parser settings, request parameters, URLs, or error callbacks, and stays
     * compatible even if a third-party parser plugin replaces Lampa.Parser.get after Kodek initializes.
     */
    function ensureParserObserver(L) {
        if (!L || !L.Parser || typeof L.Parser.get !== 'function') return;
        if (L.Parser.get._kodekObserver) return;

        var origParserGet = L.Parser.get;
        var observedGet = function (params, oncomplete, onerror) {
            var binding = takePendingBinding(params);
            if (!binding) {
                return origParserGet.apply(this, arguments);
            }
            return origParserGet.call(this, params, function (data) {
                if (data && isArray(data.Results)) {
                    try {
                        onTorrentResultsArrived(binding.inst, binding.state, params, data);
                    } catch (e) {
                        logEvent('error', 'Error analyzing torrent results', e && e.message);
                    }
                }
                if (oncomplete) oncomplete(data);
            }, onerror);
        };
        observedGet._kodekObserver = true;
        L.Parser.get = observedGet;
    }

    function installHooks() {
        var L = getLampa();
        if (!L || !L.Component || !L.Parser || !L.Select) {
            logEvent('error', 'Required Lampa APIs are unavailable');
            return false;
        }

        loadPersistentCache();
        injectStyles();

        // 1. Passively observe Lampa.Parser.get without touching parser settings or replacing the parser
        ensureParserObserver(L);

        // 2. Wrap Lampa's native 'torrents' component without replacing or duplicating its logic
        var OrigTorrents = L.Component.get('torrents');
        if (OrigTorrents && !OrigTorrents._kodekWrapped) {
            var WrappedTorrents = function (object) {
                var inst = new OrigTorrents(object);
                var state = {
                    searchParams: object,
                    dataRef: null,
                    rawResults: [],
                    destroyed: false,
                    refreshTimer: null,
                    queue: createConcurrencyQueue(NETWORK_CONFIG.MAX_CONCURRENT_REQUESTS),
                    probeQueues: [],
                    aborts: [],
                    diag: {
                        isJacRedResponse: false,
                        totalReceived: 0,
                        torrserverChecked: false,
                        torrserverFfpAvailable: false,
                        torrserverEnriched: 0
                    }
                };

                registerInstanceState(inst, state);

                // Wrap parse() to bind this component instance to its active Parser.get(object) request
                if (typeof inst.parse === 'function') {
                    var origParse = inst.parse;
                    inst.parse = function () {
                        ensureParserObserver(getLampa());
                        pendingBindings.push({ params: object, inst: inst, state: state });
                        if (pendingBindings.length > 20) pendingBindings.shift();
                        return origParse.apply(inst, arguments);
                    };
                }

                // Wrap sortResults() so rawResults always preserves the user's current sort order
                if (typeof inst.sortResults === 'function') {
                    var origSortResults = inst.sortResults;
                    inst.sortResults = function () {
                        if (state.dataRef && state.rawResults) {
                            state.dataRef.Results = state.rawResults;
                        }
                        var res = origSortResults.apply(inst, arguments);
                        if (state.dataRef && isArray(state.dataRef.Results)) {
                            state.rawResults = state.dataRef.Results.slice();
                        }
                        return res;
                    };
                }

                // Wrap filtred() to compose Kodek's audio codec filter seamlessly with Lampa's native filters
                // Restores dataRef.Results in finally so showResults() never hides the filter bar on 0 matches!
                if (typeof inst.filtred === 'function') {
                    var origFiltred = inst.filtred;
                    inst.filtred = function () {
                        if (state.dataRef && isArray(state.rawResults)) {
                            var selected = getSelectedCodecs();
                            var showUnv = getShowUnverified();
                            var langOpts = getCurrentLangOptions();
                            state.dataRef.Results = filterTorrentsByAudioCodecs(state.rawResults, selected, showUnv, langOpts);
                            try {
                                return origFiltred.apply(inst, arguments);
                            } finally {
                                state.dataRef.Results = state.rawResults;
                            }
                        }
                        return origFiltred.apply(inst, arguments);
                    };
                }

                // Wrap selectedFilter() to display active Audio Codec state on the main Filter button
                if (typeof inst.selectedFilter === 'function') {
                    var origSelectedFilter = inst.selectedFilter;
                    inst.selectedFilter = function () {
                        var res = origSelectedFilter.apply(inst, arguments);
                        updateFilterButtonBadge(inst);
                        return res;
                    };
                }

                // Wrap destroy() to abort all in-flight enrichment tasks and prevent memory leaks
                if (typeof inst.destroy === 'function') {
                    var origDestroy = inst.destroy;
                    inst.destroy = function () {
                        state.destroyed = true;
                        if (state.refreshTimer) {
                            clearTimeout(state.refreshTimer);
                            state.refreshTimer = null;
                        }
                        if (state.queue) state.queue.cancel();
                        for (var pi = 0; pi < state.probeQueues.length; pi++) {
                            try { state.probeQueues[pi].cancel(); } catch (e) {}
                        }
                        for (var ai = 0; ai < state.aborts.length; ai++) {
                            try { state.aborts[ai](); } catch (e) {}
                        }
                        state.aborts = [];
                        removeStateForInstance(inst);
                        flushPersistentCache();
                        return origDestroy.apply(inst, arguments);
                    };
                }

                return inst;
            };
            WrappedTorrents._kodekWrapped = true;
            L.Component.add('torrents', WrappedTorrents);
        }

        // 3. Hook Lampa.Select preshow to inject «Аудиокодеки» into the native «Фильтры» menu
        if (L.Select.listener && typeof L.Select.listener.follow === 'function') {
            L.Select.listener.follow('preshow', handleSelectPreshow);
        } else if (typeof L.Select.show === 'function' && !L.Select._kodekShowWrapped) {
            var origSelectShow = L.Select.show;
            L.Select._kodekShowWrapped = true;
            L.Select.show = function (obj) {
                try { handleSelectPreshow({ active: obj }); } catch (e) {}
                return origSelectShow.call(L.Select, obj);
            };
        }

        // 4. Hook official Lampa 'torrent' events for card badges & long-press audio track inspector
        if (L.Listener && typeof L.Listener.follow === 'function') {
            L.Listener.follow('torrent', function (e) {
                if (!e) return;
                if (e.type === 'render' && e.element && e.item) {
                    decorateTorrentCard(e.element, e.item);
                } else if (e.type === 'onlong' && e.element && isArray(e.menu)) {
                    var ctx = getActiveTorrentsContext();
                    e.menu.push({
                        title: 'Аудиодорожки (Kodek)',
                        subtitle: 'Показать фактические кодеки из ffprobe',
                        onSelect: function () {
                            showTrackInspectorModal(e.element, ctx && ctx.inst, ctx && ctx.state);
                        }
                    });
                }
            });
        }

        // 5. Register plugin metadata & public API
        try {
            if (L.Manifest && isArray(L.Manifest.plugins)) {
                L.Manifest.plugins.push({
                    type: 'other',
                    version: PLUGIN_VERSION,
                    name: PLUGIN_NAME,
                    description: 'Фильтрация торрент-раздач по фактическим аудиокодекам (ffprobe)',
                    component: PLUGIN_COMPONENT
                });
            }
        } catch (e) {}

        L.Kodek = PublicAPI;
        logEvent('info', PLUGIN_NAME + ' v' + PLUGIN_VERSION + ' initialized');
        return true;
    }

    // =========================================================================
    // Public API (for Diagnostics, Extensibility & Automated Testing)
    // =========================================================================

    var PublicAPI = {
        version: PLUGIN_VERSION,
        name: PLUGIN_NAME,
        getRegistry: function () {
            return CODEC_REGISTRY.slice();
        },
        registerCodec: function (def) {
            if (!def || !def.id || !def.title) return false;
            if (!hasOwn(CODEC_MAP, def.id)) {
                CODEC_REGISTRY.push({
                    id: def.id,
                    title: def.title,
                    short: def.short || def.title,
                    group: def.group || 'custom'
                });
                rebuildCodecMap();
            }
            if (typeof def.match === 'function') {
                CUSTOM_MATCHERS.push({ id: def.id, match: def.match });
            }
            return true;
        },
        getDeviceProfiles: function () {
            return DEVICE_PROFILES.slice();
        },
        registerDeviceProfile: function (def) {
            if (!def || !def.id || !def.title || !isArray(def.codecs)) return false;
            var entry = {
                id: def.id,
                title: def.title,
                short: def.short || def.title,
                description: def.description || '',
                codecs: def.codecs.slice()
            };
            if (hasOwn(DEVICE_PROFILE_MAP, def.id)) {
                for (var i = 0; i < DEVICE_PROFILES.length; i++) {
                    if (DEVICE_PROFILES[i].id === def.id) {
                        DEVICE_PROFILES[i] = entry;
                        break;
                    }
                }
            } else {
                DEVICE_PROFILES.push(entry);
            }
            rebuildDeviceProfileMap();
            return true;
        },
        getDeviceProfileId: getDeviceProfileId,
        getActiveDeviceProfile: getActiveDeviceProfile,
        applyDeviceProfile: applyDeviceProfile,
        getLangCouplingEnabled: getLangCouplingEnabled,
        setLangCouplingEnabled: setLangCouplingEnabled,
        getSelectedLanguages: getSelectedLanguages,
        setSelectedLanguages: setSelectedLanguages,
        normalizeTrackLanguage: normalizeTrackLanguage,
        extractInfoHash: extractInfoHash,
        normalizeDetailsUrl: normalizeDetailsUrl,
        getTorrentIdentifiers: getTorrentIdentifiers,
        classifyAudioStream: classifyAudioStream,
        analyzeFfprobeStreams: analyzeFfprobeStreams,
        analyzeTorrentElement: analyzeTorrentElement,
        passesAudioFilter: passesAudioFilter,
        filterTorrentsByAudioCodecs: filterTorrentsByAudioCodecs,
        correlateAndApplyExternalFfprobe: correlateAndApplyExternalFfprobe,
        isAudioFilterActive: isAudioFilterActive,
        getSelectedCodecs: getSelectedCodecs,
        setSelectedCodecs: setSelectedCodecs,
        getShowUnverified: getShowUnverified,
        setShowUnverified: setShowUnverified,
        getAudioFilterSummaryText: getAudioFilterSummaryText,
        getCacheStats: getCacheStats,
        clearCache: clearCodecCache,
        createConcurrencyQueue: createConcurrencyQueue,
        getDiagnostics: function () {
            var ctx = getActiveTorrentsContext();
            return {
                version: PLUGIN_VERSION,
                session: computeSessionStats(ctx && ctx.state),
                cache: getCacheStats(),
                diag: (ctx && ctx.state) ? ctx.state.diag : null,
                logs: diagLogBuffer.slice(-30)
            };
        },
        setDebug: setDebugEnabled,
        _installHooks: installHooks
    };

    // Export for Node.js test harness without breaking browser IIFE isolation
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = PublicAPI;
    }

    // Standard Lampa plugin bootstrap
    if (typeof window !== 'undefined') {
        if (window.appready) {
            installHooks();
        } else if (window.Lampa && window.Lampa.Listener && typeof window.Lampa.Listener.follow === 'function') {
            window.Lampa.Listener.follow('app', function (e) {
                if (e && e.type === 'ready') {
                    installHooks();
                }
            });
        }
    }
})();
