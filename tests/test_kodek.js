'use strict';

/**
 * Comprehensive test suite for Kodek Lampa Plugin (v1.2.0):
 * 1. ES5 syntax compatibility check (for Smart TVs: webOS, Tizen, Android TV) + zero-touch parser settings audit
 * 2. Unit tests for all 15 audio codecs, DTS variants, multi-track analysis, unknown codecs, title immunity
 * 3. Filtering Scenarios 1-4 + show/hide unverified torrents
 * 4. TV / Device Codec Profiles (LG G5 OLED 2025 no-DTS, Samsung, LG C3-G4, Apple TV, etc.)
 * 5. Toggleable Track-Level Language + Codec Coupling (RUS / ENG / OFF)
 * 6. InfoHash (Hex v1, Base32 v1, BTMH v2) & Details URL cross-API correlation
 * 7. Cache byte budget, concurrency limiter & error resilience
 * 8. Faithful Lampa runtime integration test + third-party parser compatibility & zero parser-setting access
 * 9. Real-world JacRed API payload verification (753 torrents, 2,487 audio tracks)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const https = require('https');
const vm = require('vm');

const PLUGIN_PATH = path.resolve(__dirname, '..', 'kodek.js');
const PLUGIN_SRC = fs.readFileSync(PLUGIN_PATH, 'utf8');

let passedCount = 0;
let failedCount = 0;

function test(name, fn) {
    try {
        const res = fn();
        if (res && typeof res.then === 'function') {
            return res.then(() => {
                passedCount++;
                console.log('  [PASS]', name);
            }).catch((err) => {
                failedCount++;
                console.error('  [FAIL]', name, '\n       ', err && err.stack || err);
            });
        }
        passedCount++;
        console.log('  [PASS]', name);
    } catch (err) {
        failedCount++;
        console.error('  [FAIL]', name, '\n       ', err && err.stack || err);
    }
    return Promise.resolve();
}

// =========================================================================
// Helper: Faithful Lampa Runtime Mock (modeled directly on yumata/lampa-source)
// =========================================================================

function createSubscribe() {
    const listeners = {};
    return {
        follow: function (type, fn) {
            type.split(',').forEach((t) => {
                if (!listeners[t]) listeners[t] = [];
                if (listeners[t].indexOf(fn) === -1) listeners[t].push(fn);
            });
        },
        remove: function (type, fn) {
            if (!listeners[type]) return;
            const idx = listeners[type].indexOf(fn);
            if (idx !== -1) listeners[type].splice(idx, 1);
        },
        send: function (type, event) {
            const arr = (listeners[type] || []).slice();
            arr.forEach((fn) => fn(event));
        }
    };
}

function createFakeDomElement(initialText) {
    let textVal = initialText || '';
    let classes = new Set();
    let children = [];
    const el = {
        length: 1,
        _text: () => textVal,
        _classes: () => Array.from(classes),
        _children: () => children,
        text: function (v) {
            if (arguments.length === 0) return textVal;
            textVal = String(v);
            return el;
        },
        html: function (v) {
            if (arguments.length === 0) return textVal;
            textVal = String(v);
            return el;
        },
        addClass: function (c) {
            String(c).split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
            return el;
        },
        removeClass: function (c) {
            String(c).split(/\s+/).filter(Boolean).forEach((x) => classes.delete(x));
            return el;
        },
        toggleClass: function (c, cond) {
            if (cond) classes.add(c);
            else classes.delete(c);
            return el;
        },
        hasClass: function (c) { return classes.has(c); },
        append: function (htmlStr) {
            children.push(String(htmlStr));
            return el;
        },
        remove: function () {
            children = [];
            return el;
        },
        find: function (sel) {
            if (sel === '.kodek-badge') {
                return {
                    remove: function () {
                        children = children.filter((c) => c.indexOf('kodek-badge') === -1);
                    }
                };
            }
            if (sel === '.selectbox-item__subtitle') return el;
            return el;
        }
    };
    return el;
}

function createMockLampaEnv(persistedStorage, mockParserResults, configFields) {
    const store = persistedStorage || {};
    const fields = Object.assign({
        parser_torrent_type: 'jackett',
        parser_use_link: 'one',
        jackett_url: 'https://jacred.su',
        jackett_key: '',
        jackett_url_two: '',
        jackett_key_two: ''
    }, configFields || {});

    const selectListener = createSubscribe();
    const globalListener = createSubscribe();
    const components = {};
    let currentSelect = null;
    let lastModal = null;
    let activeActivity = null;
    const notifications = [];

    // Faithful replica of Lampa's native torrents.js filtering/rendering lifecycle
    function NativeTorrentsComponent(object) {
        const self = this;
        let results = { Results: [] };
        let filtered = [];
        let filterData = {};
        let filterMenuItems = [];
        const filterPill = createFakeDomElement('');
        filterPill.addClass('hide');
        const rootElem = {
            find: function (sel) {
                if (sel === '.filter--filter > div') return filterPill;
                return createFakeDomElement('');
            }
        };

        self._debug = {
            getResults: () => results,
            getFiltered: () => filtered,
            getFilterPill: () => filterPill,
            listEmptyCalls: 0,
            emptyCalls: 0,
            renderedItems: []
        };

        self.render = function () { return rootElem; };
        self.getFilterData = function () { return filterData; };
        self.setFilterData = function (d) { filterData = d || {}; };

        self.parse = function () {
            Lampa.Parser.get(object, function (data) {
                results = data;
                self.build();
            }, function () {});
        };

        self.buildSorted = function () {
            self.sortResults('popular');
        };

        self.sortResults = function () {
            results.Results.sort((a, b) => (b.Seeders || 0) - (a.Seeders || 0));
            self.sortWithViewed();
        };

        self.sortWithViewed = function () {
            const popular = [];
            const other = [];
            results.Results.forEach((a) => {
                if (a.viewed) popular.push(a);
                else other.push(a);
            });
            results.Results = popular.concat(other);
        };

        self.buildFilterd = function () {
            filterMenuItems = [
                { title: 'Сбросить', reset: true },
                { title: 'Качество', subtitle: 'Любое', items: [{ title: 'Любое', index: 0 }, { title: '1080p', checkbox: true, index: 1 }, { title: '4k', checkbox: true, index: 2 }], noselect: true, stype: 'quality' },
                { title: 'Озвучка', subtitle: 'Любая', items: [{ title: 'Любая', index: 0 }, { title: 'Дубляж', checkbox: true, index: 1 }], noselect: true, stype: 'voice' }
            ];
            self.selectedFilter();
        };

        self.selectedFilter = function () {
            const parts = [];
            if (filterData.quality && filterData.quality.length) parts.push('Качество:' + filterData.quality.join(', '));
            if (filterData.voice && filterData.voice.length) parts.push('Озвучка:' + filterData.voice.join(', '));
            filterPill.text(parts.join(', ')).toggleClass('hide', parts.length === 0);
        };

        self.selectedSort = function () {};
        self.reset = function () { self._debug.renderedItems = []; };

        self.filtred = function () {
            const fd = self.getFilterData();
            const qua = Array.isArray(fd.quality) ? fd.quality : [];
            const voi = Array.isArray(fd.voice) ? fd.voice : [];
            const any = qua.length > 0 || voi.length > 0;
            filtered = results.Results.filter((el) => {
                if (!any) return true;
                const title = String(el.Title || '').toLowerCase();
                let pass = true;
                if (qua.length) {
                    const qHit = qua.some((q) => {
                        if (q === '1080p') return /fullhd|1080[pр]/i.test(title);
                        if (q === '4k') return /4k|uhd|2160[pр]/i.test(title);
                        return false;
                    });
                    if (!qHit) pass = false;
                }
                if (voi.length) {
                    const vHit = voi.some((v) => {
                        if (v === 'Дубляж') return /дубл|dub|\bдб\b|\bd\b/i.test(title) || (el.info && el.info.voices && el.info.voices.indexOf('Дубляж') !== -1);
                        return title.indexOf(v.toLowerCase()) !== -1;
                    });
                    if (!vHit) pass = false;
                }
                return pass;
            });
        };

        self.listEmpty = function () { self._debug.listEmptyCalls++; };
        self.empty = function () { self._debug.emptyCalls++; };

        self.showResults = function () {
            if (filtered.length) {
                self.append(filtered.slice(0, 20));
            } else {
                if (results.Results.length) self.listEmpty();
                else self.empty('Nothing found', true);
            }
        };

        self.append = function (items) {
            items.forEach((element) => {
                const ffprobeDiv = createFakeDomElement('');
                ffprobeDiv.addClass('hide');
                const cardItem = {
                    find: function (sel) {
                        if (sel === '.torrent-item__ffprobe') return ffprobeDiv;
                        return createFakeDomElement('');
                    }
                };
                Lampa.Listener.send('torrent', { type: 'render', element: element, item: cardItem });
                self._debug.renderedItems.push({ element: element, ffprobeDiv: ffprobeDiv });
            });
        };

        self.applyFilter = function () {
            self.filtred();
            self.selectedFilter();
            self.selectedSort();
            self.reset();
            self.showResults();
        };

        self.build = function () {
            self.buildSorted();
            self.buildFilterd();
            self.filtred();
            self.showResults();
        };

        self.openFilterMenu = function () {
            Lampa.Select.show({
                title: 'Фильтры',
                items: filterMenuItems,
                onBack: function () {},
                onSelect: function (a) {
                    if (a && a.reset) {
                        self.setFilterData({});
                        self.buildFilterd();
                        self.applyFilter();
                    }
                }
            });
        };

        self.start = function () { self.parse(); };
        self.destroy = function () {};
    }

    components.torrents = NativeTorrentsComponent;

    const Lampa = {
        Listener: globalListener,
        Manifest: { plugins: [] },
        Storage: {
            get: function (key, defVal) {
                if (Object.prototype.hasOwnProperty.call(store, key)) {
                    const v = store[key];
                    if (typeof v === 'string' && (v[0] === '[' || v[0] === '{')) {
                        try { return JSON.parse(v); } catch (e) { return v; }
                    }
                    return v;
                }
                if (defVal === 'true') return true;
                if (defVal === 'false') return false;
                if (typeof defVal === 'string' && (defVal[0] === '[' || defVal[0] === '{')) {
                    try { return JSON.parse(defVal); } catch (e) { return defVal; }
                }
                return defVal;
            },
            set: function (key, val) {
                store[key] = (typeof val === 'object' && val !== null) ? JSON.stringify(val) : val;
            },
            field: function (key) { return fields[key] || ''; }
        },
        Component: {
            get: function (name) { return components[name]; },
            add: function (name, ctor) { components[name] = ctor; },
            create: function (obj) { return new components[obj.component](obj); }
        },
        Parser: {
            get: function (params, oncomplete) {
                oncomplete(mockParserResults);
            }
        },
        Select: {
            listener: selectListener,
            show: function (obj) {
                currentSelect = obj;
                selectListener.send('preshow', { active: obj });
                selectListener.send('fullshow', { active: obj });
            },
            _getCurrent: function () { return currentSelect; }
        },
        Activity: {
            active: function () { return activeActivity; },
            _setActive: function (act) { activeActivity = act; }
        },
        Controller: {
            enabled: function () { return { name: 'content' }; },
            toggle: function () {}
        },
        Modal: {
            open: function (params) { lastModal = params; },
            close: function () { lastModal = null; },
            _getLast: function () { return lastModal; }
        },
        Noty: {
            show: function (msg) { notifications.push(msg); }
        },
        Torserver: {
            url: function () { return ''; }
        }
    };

    const sandbox = {
        window: { Lampa: Lampa, appready: true, location: { protocol: 'https:' } },
        Lampa: Lampa,
        $: function (html) { return { html: html, find: () => createFakeDomElement('') }; },
        console: console,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        Date: Date,
        Math: Math,
        RegExp: RegExp,
        JSON: JSON,
        Object: Object,
        Array: Array,
        String: String,
        Number: Number,
        Boolean: Boolean,
        Error: Error,
        parseInt: parseInt,
        isNaN: isNaN,
        encodeURIComponent: encodeURIComponent,
        decodeURIComponent: decodeURIComponent
    };
    sandbox.window.window = sandbox.window;

    vm.runInNewContext(PLUGIN_SRC, sandbox, { filename: 'kodek.js' });
    return { Lampa, store, notifications, sandbox };
}

function fetchJsonHttps(url) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Origin': 'http://lampa.mx',
                'Referer': 'http://lampa.mx/'
            },
            timeout: 15000
        }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => {
                resolve({ status: res.statusCode, body: body });
            });
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(new Error('HTTP timeout')); });
    });
}

// =========================================================================
// Main Test Runner
// =========================================================================

async function runAll() {
    console.log('=== 1. ES5 Smart TV Compatibility Check ===');
    await test('kodek.js parses cleanly and avoids ES6+ syntax (const/let/arrow/class/async/optional-chaining)', () => {
        // Strip comments & strings to inspect actual code tokens
        const stripped = PLUGIN_SRC
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\/\/[^\n]*/g, '')
            .replace(/'(?:\\.|[^'\\])*'/g, "''")
            .replace(/"(?:\\.|[^"\\])*"/g, '""');

        assert.strictEqual(/\b(const|let|class|async|await)\b/.test(stripped), false, 'Found ES6 keyword in kodek.js');
        assert.strictEqual(/=>/.test(stripped), false, 'Found arrow function => in kodek.js');
        assert.strictEqual(/\?\./.test(stripped), false, 'Found optional chaining ?. in kodek.js');
        assert.strictEqual(/\?\?/.test(stripped), false, 'Found nullish coalescing ?? in kodek.js');
        assert.strictEqual(/`/.test(stripped), false, 'Found template literal backtick in kodek.js');
    });

    await test('kodek.js NEVER reads, writes, or hardcodes Lampa Parser settings or external parser URLs', () => {
        const forbiddenTokens = [
            'jackett_url', 'jackett_key', 'jackett_url_two', 'jackett_key_two',
            'prowlarr_url', 'prowlarr_key', 'prowlarr_url_two', 'prowlarr_key_two',
            'parser_torrent_type', 'parser_use_link', 'parser_use', 'parse_timeout',
            'jackett_interview', 'Storage.field', 'jac.red', 'jacred.xyz', 'jacred.su',
            '/api/v2.0/', '/api/v1.0/'
        ];
        forbiddenTokens.forEach((tok) => {
            assert.strictEqual(PLUGIN_SRC.indexOf(tok), -1, 'Found forbidden parser token in kodek.js: ' + tok);
        });
    });
    const Kodek = require(PLUGIN_PATH);

    await test('Registry contains all 15 required audio codecs', () => {
        const reg = Kodek.getRegistry();
        const expectedIds = [
            'ac3', 'eac3', 'aac', 'aac_lc', 'dts', 'dts_hd_ma', 'dts_hd_hr', 'dts_x',
            'truehd', 'flac', 'opus', 'vorbis', 'pcm', 'mp3', 'mpeg_audio'
        ];
        const actualIds = reg.map((c) => c.id);
        expectedIds.forEach((id) => {
            assert.ok(actualIds.indexOf(id) !== -1, 'Missing codec id: ' + id);
        });
    });

    await test('Classifies all 15 audio codecs accurately from ffprobe streams', () => {
        const cases = [
            [{ codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', channels: 6, bit_rate: '640000' }, ['ac3']],
            [{ codec_type: 'audio', codec_name: 'eac3', sample_fmt: 'fltp', channels: 6, bit_rate: '768000' }, ['eac3']],
            [{ codec_type: 'audio', codec_name: 'aac', sample_fmt: 'fltp', channels: 2 }, ['aac']],
            [{ codec_type: 'audio', codec_name: 'aac', profile: 'LC', sample_fmt: 'fltp', channels: 2 }, ['aac', 'aac_lc']],
            [{ codec_type: 'audio', codec_name: 'aac', profile: 'HE-AAC', sample_fmt: 'fltp', channels: 2 }, ['aac']],
            [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', channels: 6, bit_rate: '1536000' }, ['dts']],
            [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p', channels: 6, bit_rate: '' }, ['dts_hd_ma']],
            [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 's16p', channels: 6, tags: { title: 'Rus DTS-HD MA' } }, ['dts_hd_ma']],
            [{ codec_type: 'audio', codec_name: 'dts', profile: 'DTS-HD HRA', sample_fmt: 'fltp', channels: 6, bit_rate: '2046000' }, ['dts_hd_hr']],
            [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', channels: 6, bit_rate: '2046000' }, ['dts_hd_hr']],
            [{ codec_type: 'audio', codec_name: 'dts', profile: 'DTS-HD MA + DTS:X', sample_fmt: 's32p', channels: 8 }, ['dts_x']],
            [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p', channels: 8, tags: { title: 'English DTS:X 7.1' } }, ['dts_x']],
            [{ codec_type: 'audio', codec_name: 'truehd', sample_fmt: 's32', channels: 8 }, ['truehd']],
            [{ codec_type: 'audio', codec_name: 'flac', sample_fmt: 's16', channels: 6 }, ['flac']],
            [{ codec_type: 'audio', codec_name: 'opus', sample_fmt: 'fltp', channels: 6 }, ['opus']],
            [{ codec_type: 'audio', codec_name: 'vorbis', sample_fmt: 'fltp', channels: 2 }, ['vorbis']],
            [{ codec_type: 'audio', codec_name: 'pcm_s24le', sample_fmt: 's32', channels: 6 }, ['pcm']],
            [{ codec_type: 'audio', codec_name: 'pcm_bluray', sample_fmt: 's16', channels: 6 }, ['pcm']],
            [{ codec_type: 'audio', codec_name: 'mp3', sample_fmt: 'fltp', channels: 2 }, ['mp3']],
            [{ codec_type: 'audio', codec_name: 'mp2', sample_fmt: 's16p', channels: 2 }, ['mpeg_audio']]
        ];
        cases.forEach(([stream, expected]) => {
            const res = Kodek.classifyAudioStream(stream);
            assert.deepStrictEqual(res.codecs, expected, 'Mismatch for ' + JSON.stringify(stream));
        });
    });

    await test('Analyzes ALL audio tracks in an MKV (not just the first track)', () => {
        const ffprobe = [
            { index: 0, codec_type: 'video', codec_name: 'hevc', width: 3840, height: 2160 },
            { index: 1, codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p', channels: 8, tags: { language: 'eng', title: 'Original DTS-HD MA' } },
            { index: 2, codec_type: 'audio', codec_name: 'truehd', sample_fmt: 's32', channels: 8, tags: { language: 'eng' } },
            { index: 3, codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', channels: 6, bit_rate: '640000', tags: { language: 'rus', title: 'Dub' } },
            { index: 4, codec_type: 'subtitle', codec_name: 'subrip' }
        ];
        const analysis = Kodek.analyzeFfprobeStreams(ffprobe);
        assert.strictEqual(analysis.status, 'verified');
        assert.strictEqual(analysis.audioTrackCount, 3);
        assert.deepStrictEqual(analysis.codecs, ['dts_hd_ma', 'truehd', 'ac3']);
        assert.strictEqual(Kodek.passesAudioFilter(analysis, ['ac3'], true), true);
        assert.strictEqual(Kodek.passesAudioFilter(analysis, ['eac3'], true), false);
    });

    await test('NEVER filters by torrent title; strictly relies on ffprobe metadata', () => {
        // Title claims AC3 + E-AC3, but actual ffprobe contains ONLY DTS!
        const deceptiveTorrent = {
            Title: 'Movie (2024) 4K HDR AC3 E-AC3 Dolby Digital 5.1',
            MagnetUri: 'magnet:?xt=urn:btih:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            ffprobe: [
                { index: 0, codec_type: 'video', codec_name: 'hevc' },
                { index: 1, codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', channels: 6, bit_rate: '1536000' }
            ]
        };
        const an1 = Kodek.analyzeTorrentElement(deceptiveTorrent);
        assert.strictEqual(an1.status, 'verified');
        assert.deepStrictEqual(an1.codecs, ['dts']);
        assert.strictEqual(Kodek.passesAudioFilter(an1, ['ac3', 'eac3'], true), false);

        // Title says AC3, but NO ffprobe exists -> must be strictly 'unverified', NEVER treated as AC3!
        const noFfprobeTorrent = {
            Title: 'Another Movie (2024) 1080p AC3 5.1',
            MagnetUri: 'magnet:?xt=urn:btih:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
        };
        const an2 = Kodek.analyzeTorrentElement(noFfprobeTorrent);
        assert.strictEqual(an2.status, 'unverified');
        assert.deepStrictEqual(an2.codecs, []);
        assert.strictEqual(Kodek.passesAudioFilter(an2, ['ac3'], false), false);
        assert.strictEqual(Kodek.passesAudioFilter(an2, ['ac3'], true), true);
    });

    await test('Unknown audio codecs are NEVER treated as automatically compatible', () => {
        const weirdTorrent = {
            Title: 'Rare Codec Release',
            MagnetUri: 'magnet:?xt=urn:btih:cccccccccccccccccccccccccccccccccccccccc',
            ffprobe: [
                { index: 0, codec_type: 'audio', codec_name: 'wmapro', channels: 6 }
            ]
        };
        const an = Kodek.analyzeTorrentElement(weirdTorrent);
        assert.strictEqual(an.status, 'verified');
        assert.deepStrictEqual(an.codecs, []);
        assert.deepStrictEqual(an.unknownCodecs, ['wmapro']);
        assert.strictEqual(Kodek.passesAudioFilter(an, ['ac3', 'eac3'], true), false);
    });

    console.log('\n=== 3. Filtering Scenarios 1-4 & Unverified Modes ===');
    const syntheticSet = [
        { id: 'ac3_only',     MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000001', ffprobe: [{ codec_type: 'audio', codec_name: 'ac3' }] },
        { id: 'eac3_only',    MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000002', ffprobe: [{ codec_type: 'audio', codec_name: 'eac3' }] },
        { id: 'dts_only',     MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000003', ffprobe: [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', bit_rate: '1536000' }] },
        { id: 'dts_ma_only',  MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000004', ffprobe: [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p' }] },
        { id: 'dts_plus_ac3', MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000005', ffprobe: [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', bit_rate: '1536000' }, { codec_type: 'audio', codec_name: 'ac3' }] },
        { id: 'unverified',   MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000006' }
    ];

    await test('Scenario 1: AC3 + E-AC3 (OR) with showUnverified=false and showUnverified=true', () => {
        const hideUnv = Kodek.filterTorrentsByAudioCodecs(syntheticSet, ['ac3', 'eac3'], false).map((x) => x.id);
        assert.deepStrictEqual(hideUnv, ['ac3_only', 'eac3_only', 'dts_plus_ac3']);

        const showUnv = Kodek.filterTorrentsByAudioCodecs(syntheticSet, ['ac3', 'eac3'], true).map((x) => x.id);
        assert.deepStrictEqual(showUnv, ['ac3_only', 'eac3_only', 'dts_plus_ac3', 'unverified']);
    });

    await test('Scenario 2: AC3 only', () => {
        const res = Kodek.filterTorrentsByAudioCodecs(syntheticSet, ['ac3'], false).map((x) => x.id);
        assert.deepStrictEqual(res, ['ac3_only', 'dts_plus_ac3']);
    });

    await test('Scenario 3: All codecs selected disables filtering (shows all torrents)', () => {
        const allIds = Kodek.getRegistry().map((c) => c.id);
        assert.strictEqual(Kodek.isAudioFilterActive(allIds), false);
        const res = Kodek.filterTorrentsByAudioCodecs(syntheticSet, allIds, false).map((x) => x.id);
        assert.strictEqual(res.length, syntheticSet.length);
    });

    await test('Scenario 4: DTS only', () => {
        const res = Kodek.filterTorrentsByAudioCodecs(syntheticSet, ['dts'], false).map((x) => x.id);
        assert.deepStrictEqual(res, ['dts_only', 'dts_plus_ac3']);
    });

    console.log('\n=== 3b. TV / Device Profiles & Toggleable RUS/ENG Language + Codec Coupling ===');
    await test('LG G5 OLED (2025) profile excludes DTS / DTS-HD MA / DTS-HD HR / DTS:X / TrueHD and keeps AC3 / E-AC3 / AAC / FLAC / Opus / PCM / MP3', () => {
        const profiles = Kodek.getDeviceProfiles();
        const lgG5 = profiles.find((p) => p.id === 'lg_oled_2025');
        assert.ok(lgG5, 'lg_oled_2025 profile missing');
        ['dts', 'dts_hd_ma', 'dts_hd_hr', 'dts_x', 'truehd'].forEach((unsupported) => {
            assert.strictEqual(lgG5.codecs.indexOf(unsupported), -1, 'LG G5 OLED must not include ' + unsupported);
        });
        ['ac3', 'eac3', 'aac', 'flac', 'opus', 'pcm', 'mp3'].forEach((supported) => {
            assert.ok(lgG5.codecs.indexOf(supported) !== -1, 'LG G5 OLED should include ' + supported);
        });
        const filteredIds = Kodek.filterTorrentsByAudioCodecs(syntheticSet, lgG5.codecs, false).map((x) => x.id);
        assert.deepStrictEqual(filteredIds, ['ac3_only', 'eac3_only', 'dts_plus_ac3']);
    });

    await test('Track-level language + codec coupling catches Russian DTS + English AC3 trap on LG G5 OLED and toggles ON/OFF cleanly', () => {
        const lgG5 = Kodek.getDeviceProfiles().find((p) => p.id === 'lg_oled_2025');
        const trapTorrent = {
            Title: 'Trap Release (RUS DTS + ENG AC3)',
            MagnetUri: 'magnet:?xt=urn:btih:1000000000000000000000000000000000000001',
            ffprobe: [
                { index: 1, codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', bit_rate: '1536000', tags: { language: 'rus', title: 'Дубляж' } },
                { index: 2, codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', bit_rate: '640000', tags: { language: 'eng', title: 'Original' } }
            ]
        };
        const goodRusTorrent = {
            Title: 'Good Release (RUS AC3 + ENG DTS-HD MA)',
            MagnetUri: 'magnet:?xt=urn:btih:1000000000000000000000000000000000000002',
            ffprobe: [
                { index: 1, codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', bit_rate: '640000', tags: { language: 'rus', title: 'Дубляж' } },
                { index: 2, codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p', tags: { language: 'eng', title: 'Original DTS-HD MA' } }
            ]
        };
        const ukrOnlyTorrent = {
            Title: 'Ukrainian Only AC3',
            MagnetUri: 'magnet:?xt=urn:btih:1000000000000000000000000000000000000003',
            ffprobe: [
                { index: 1, codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', tags: { language: 'ukr' } }
            ]
        };
        const batch = [trapTorrent, goodRusTorrent, ukrOnlyTorrent];

        // Language coupling OFF -> all 3 have AC3 somewhere so all 3 pass
        const modeOff = Kodek.filterTorrentsByAudioCodecs(batch, lgG5.codecs, false, { enabled: false, languages: ['rus'] });
        assert.strictEqual(modeOff.length, 3);

        // Language coupling ON (RUS only) -> ONLY goodRusTorrent passes! Trap (RUS DTS + ENG AC3) is HIDDEN!
        const modeRus = Kodek.filterTorrentsByAudioCodecs(batch, lgG5.codecs, false, { enabled: true, languages: ['rus'] });
        assert.deepStrictEqual(modeRus.map((x) => x.Title), ['Good Release (RUS AC3 + ENG DTS-HD MA)']);

        // Language coupling ON (ENG only) -> ONLY trapTorrent passes (has ENG AC3; goodRusTorrent's ENG is DTS-HD MA)!
        const modeEng = Kodek.filterTorrentsByAudioCodecs(batch, lgG5.codecs, false, { enabled: true, languages: ['eng'] });
        assert.deepStrictEqual(modeEng.map((x) => x.Title), ['Trap Release (RUS DTS + ENG AC3)']);

        // Language coupling ON (RUS + ENG) -> trapTorrent (ENG AC3) + goodRusTorrent (RUS AC3) pass; ukrOnly hidden!
        const modeBoth = Kodek.filterTorrentsByAudioCodecs(batch, lgG5.codecs, false, { enabled: true, languages: ['rus', 'eng'] });
        assert.strictEqual(modeBoth.length, 2);

        // Language normalization from track tags.title when tags.language is empty/und
        assert.strictEqual(Kodek.normalizeTrackLanguage('', 'Дубляж Blu-Ray'), 'rus');
        assert.strictEqual(Kodek.normalizeTrackLanguage('und', 'Original English'), 'eng');
        assert.strictEqual(Kodek.normalizeTrackLanguage('ukr', 'Дубляж'), 'ukr');
    });

    console.log('\n=== 4. Identifier Extraction, Cross-API Correlation & Concurrency ===');
    await test('Extracts Hex v1, Base32 v1 (decoded to Hex), and BTMH v2 infohashes', () => {
        // Known Base32 -> Hex check: 'MFZWIZLTOQ======' etc.; 32-char Base32 of 20 zero bytes = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
        const zeroB32 = 'magnet:?xt=urn:btih:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
        assert.strictEqual(Kodek.extractInfoHash(zeroB32), '0000000000000000000000000000000000000000');

        const hexMag = 'magnet:?xt=urn:btih:61065EA115B7CC3E8DB9FB5AB1F6F327F08BD1C9&dn=Matrix';
        assert.strictEqual(Kodek.extractInfoHash(hexMag), '61065ea115b7cc3e8db9fb5ab1f6f327f08bd1c9');

        const v2Mag = 'magnet:?xt=urn:btmh:1220' + 'ab'.repeat(32);
        assert.strictEqual(Kodek.extractInfoHash(v2Mag), 'ab'.repeat(32));
    });

    await test('Cross-API correlation matches unverified items by InfoHash and Details URL', () => {
        const raw = [
            { Title: 'Item A', MagnetUri: 'magnet:?xt=urn:btih:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }, // Base32 zero hash
            { Title: 'Item B', Details: 'https://www.rutracker.org/forum/viewtopic.php?t=5552336/' }
        ];
        const external = [
            {
                MagnetUri: 'magnet:?xt=urn:btih:0000000000000000000000000000000000000000',
                ffprobe: [{ codec_type: 'audio', codec_name: 'eac3', channels: 6 }]
            },
            {
                url: 'http://rutracker.org/forum/viewtopic.php?t=5552336',
                ffprobe: [{ codec_type: 'audio', codec_name: 'ac3', channels: 6 }]
            }
        ];
        const corr = Kodek.correlateAndApplyExternalFfprobe(raw, external, 'test_api');
        assert.strictEqual(corr.matched, 2);
        assert.strictEqual(corr.updated, 2);
        assert.deepStrictEqual(raw[0]._kodek.codecs, ['eac3']);
        assert.deepStrictEqual(raw[1]._kodek.codecs, ['ac3']);
    });

    await test('Concurrency queue enforces max concurrent tasks strictly', async () => {
        const q = Kodek.createConcurrencyQueue(2);
        let running = 0;
        let peak = 0;
        let completed = 0;
        await new Promise((resolve) => {
            for (let i = 0; i < 6; i++) {
                q.push((done) => {
                    running++;
                    if (running > peak) peak = running;
                    setTimeout(() => {
                        running--;
                        completed++;
                        done();
                        if (completed === 6) resolve();
                    }, 15);
                });
            }
        });
        assert.strictEqual(completed, 6);
        assert.strictEqual(peak, 2);
    });

    console.log('\n=== 5. Full Lampa Runtime Integration Test ===');
    const mockTorrentsPayload = {
        jacred: true,
        Results: [
            {
                Title: 'Матрица / The Matrix (1999) 1080p Дубляж [DTS only]',
                Tracker: 'rutracker',
                Seeders: 120,
                MagnetUri: 'magnet:?xt=urn:btih:1111111111111111111111111111111111111111',
                ffprobe: [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', bit_rate: '1536000', channels: 6, tags: { language: 'rus' } }]
            },
            {
                Title: 'Матрица / The Matrix (1999) 1080p Дубляж [DTS + AC3]',
                Tracker: 'rutracker',
                Seeders: 95,
                MagnetUri: 'magnet:?xt=urn:btih:2222222222222222222222222222222222222222',
                ffprobe: [
                    { codec_type: 'audio', codec_name: 'dts', sample_fmt: 's32p', channels: 6, tags: { language: 'eng' } },
                    { codec_type: 'audio', codec_name: 'ac3', sample_fmt: 'fltp', bit_rate: '640000', channels: 6, tags: { language: 'rus' } }
                ]
            },
            {
                Title: 'Матрица / The Matrix (1999) 4K UHD [E-AC3]',
                Tracker: 'rutor',
                Seeders: 200,
                MagnetUri: 'magnet:?xt=urn:btih:3333333333333333333333333333333333333333',
                ffprobe: [{ codec_type: 'audio', codec_name: 'eac3', sample_fmt: 'fltp', bit_rate: '768000', channels: 6, tags: { language: 'rus' } }]
            },
            {
                Title: 'Матрица / The Matrix (1999) DVD5 [No ffprobe]',
                Tracker: 'kinozal',
                Seeders: 10,
                MagnetUri: 'magnet:?xt=urn:btih:4444444444444444444444444444444444444444'
            }
        ]
    };

    const sharedStorage = {};

    await test('Injects «Аудиокодеки» into Фильтры, filters natively with Quality/Voice, shows badges, preserves filter bar on 0 hits, and persists across sessions', () => {
        const env = createMockLampaEnv(sharedStorage, mockTorrentsPayload);
        const Lampa = env.Lampa;

        const compObj = { component: 'torrents', search: 'Matrix', movie: { id: 603, title: 'Матрица', original_title: 'The Matrix' }, page: 1 };
        const inst = Lampa.Component.create(compObj);
        Lampa.Activity._setActive({ component: 'torrents', activity: { component: inst } });
        inst.start();

        // Initially all 4 torrents shown (sorted by Seeders desc)
        assert.strictEqual(inst._debug.getFiltered().length, 4);

        // Verify card badges: unverified item carries «Не проверено», verified carries codec badge
        const unvRendered = inst._debug.renderedItems.find((r) => r.element.Title.indexOf('No ffprobe') !== -1);
        assert.ok(unvRendered.ffprobeDiv._children().some((c) => c.indexOf('Не проверено') !== -1), 'Missing «Не проверено» badge');
        const eac3Rendered = inst._debug.renderedItems.find((r) => r.element.Title.indexOf('[E-AC3]') !== -1);
        assert.ok(eac3Rendered.ffprobeDiv._children().some((c) => c.indexOf('E-AC3') !== -1), 'Missing E-AC3 badge');

        // Open native Фильтры menu -> verify Аудиокодеки is injected
        inst.openFilterMenu();
        const filterMenu = Lampa.Select._getCurrent();
        const audioItem = filterMenu.items.find((i) => i.title === 'Аудиокодеки' && i.stype === 'kodek_audio');
        assert.ok(audioItem, '«Аудиокодеки» item was not injected into Фильтры menu');
        assert.strictEqual(audioItem.subtitle, 'Любой (фильтр отключён)');

        // Open «Аудиокодеки» submenu
        audioItem.onSelect();
        const submenu = Lampa.Select._getCurrent();
        assert.strictEqual(submenu.title, 'Аудиокодеки');
        const ac3Toggle = submenu.items.find((i) => i.kodek_id === 'ac3');
        const eac3Toggle = submenu.items.find((i) => i.kodek_id === 'eac3');
        const unvToggle = submenu.items.find((i) => i.title === 'Показывать непроверенные раздачи');
        assert.ok(ac3Toggle && ac3Toggle.checkbox, 'AC3 checkbox missing');
        assert.ok(eac3Toggle && eac3Toggle.checkbox, 'E-AC3 checkbox missing');
        assert.strictEqual(unvToggle.checked, true, 'Show unverified should default to true');

        // Select AC3 and E-AC3 -> DTS-only hidden, DTS+AC3 preserved, E-AC3 preserved, Unverified shown (default)
        ac3Toggle.checked = true; ac3Toggle.onCheck(ac3Toggle);
        eac3Toggle.checked = true; eac3Toggle.onCheck(eac3Toggle);
        let titles = inst._debug.getFiltered().map((x) => x.Title);
        assert.strictEqual(titles.length, 3);
        assert.ok(!titles.some((t) => t.indexOf('[DTS only]') !== -1), 'DTS-only torrent must be hidden');
        assert.ok(titles.some((t) => t.indexOf('[DTS + AC3]') !== -1), 'Mixed DTS+AC3 torrent must be kept');
        assert.ok(titles.some((t) => t.indexOf('[E-AC3]') !== -1), 'E-AC3 torrent must be kept');
        assert.ok(titles.some((t) => t.indexOf('[No ffprobe]') !== -1), 'Unverified must be shown by default');

        // Filter button pill displays active codec filter
        assert.strictEqual(inst._debug.getFilterPill().hasClass('hide'), false);
        assert.ok(inst._debug.getFilterPill().text().indexOf('AC3') !== -1);

        // Toggle "Показывать непроверенные раздачи" OFF -> hides unverified
        unvToggle.checked = false; unvToggle.onCheck(unvToggle);
        titles = inst._debug.getFiltered().map((x) => x.Title);
        assert.strictEqual(titles.length, 2);
        assert.ok(!titles.some((t) => t.indexOf('[No ffprobe]') !== -1), 'Unverified must be hidden when toggled off');

        // Combine with native Lampa Quality filter ('1080p') -> only [DTS + AC3] (1080p) remains!
        inst.setFilterData({ quality: ['1080p'] });
        inst.applyFilter();
        titles = inst._debug.getFiltered().map((x) => x.Title);
        assert.strictEqual(titles.length, 1);
        assert.ok(titles[0].indexOf('[DTS + AC3]') !== -1);
        assert.ok(inst._debug.getFilterPill().text().indexOf('Качество:1080p') !== -1);
        assert.ok(inst._debug.getFilterPill().text().indexOf('Аудио: AC3, E-AC3') !== -1);

        // Zero-match filter case (e.g. Opus only, hide unverified) -> calls listEmpty(), NEVER empty()!
        inst.setFilterData({});
        Lampa.Kodek.setSelectedCodecs(['opus']);
        inst.applyFilter();
        assert.strictEqual(inst._debug.getFiltered().length, 0);
        assert.strictEqual(inst._debug.listEmptyCalls, 1, 'Must call listEmpty() to preserve filter bar');
        assert.strictEqual(inst._debug.emptyCalls, 0, 'Must NOT call empty() which hides filter bar');

        // Test Diagnostics Modal & API
        const diagBtn = submenu.items.find((i) => i.title === 'Диагностика Kodek');
        assert.ok(diagBtn, 'Diagnostics menu item missing');
        diagBtn.onSelect();
        assert.ok(Lampa.Modal._getLast(), 'Diagnostics modal did not open');
        const diagObj = Lampa.Kodek.getDiagnostics();
        assert.strictEqual(diagObj.session.total, 4);
        assert.strictEqual(diagObj.session.verified, 3);
        assert.strictEqual(diagObj.session.unverified, 1);

        // Restore AC3 + E-AC3 for session persistence test, then destroy component
        Lampa.Kodek.setSelectedCodecs(['ac3', 'eac3']);
        Lampa.Kodek.setShowUnverified(false);
        inst.destroy();

        // Simulate fresh Lampa session (brand new JS sandbox with same persisted storage!)
        const env2 = createMockLampaEnv(sharedStorage, mockTorrentsPayload);
        assert.deepStrictEqual(Array.from(env2.Lampa.Kodek.getSelectedCodecs()), ['ac3', 'eac3']);
        assert.strictEqual(env2.Lampa.Kodek.getShowUnverified(), false);
        const inst2 = env2.Lampa.Component.create({ component: 'torrents', search: 'Matrix', movie: { id: 603, title: 'Матрица' }, page: 1 });
        env2.Lampa.Activity._setActive({ component: 'torrents', activity: { component: inst2 } });
        inst2.start();
        // Persisted filter applies automatically on startup of new session!
        assert.strictEqual(inst2._debug.getFiltered().length, 2);

        // Verify TV profile picker (LG G5 OLED) + toggleable RUS/ENG language coupling in live Lampa UI!
        inst2.openFilterMenu();
        const fMenu2 = env2.Lampa.Select._getCurrent();
        const audioItem2 = fMenu2.items.find((i) => i.stype === 'kodek_audio');
        audioItem2.onSelect();
        const sub2 = env2.Lampa.Select._getCurrent();
        const tvRow = sub2.items.find((i) => i.kodek_action === 'device_profile');
        assert.ok(tvRow, '«Профиль телевизора» menu item missing');
        tvRow.onSelect();
        const tvMenu = env2.Lampa.Select._getCurrent();
        const lgG5Item = tvMenu.items.find((i) => i.kodek_profile_id === 'lg_oled_2025');
        assert.ok(lgG5Item, 'LG G5 OLED preset missing in TV profile submenu');
        lgG5Item.onSelect();
        assert.strictEqual(env2.Lampa.Kodek.getDeviceProfileId(), 'lg_oled_2025');
        assert.ok(inst2._debug.getFilterPill().text().indexOf('LG G5/C5') !== -1, 'Pill must show LG G5/C5 profile');

        // Turn ON Language + Codec coupling (RUS) inside submenu
        const subAfterTv = env2.Lampa.Select._getCurrent();
        const langSwitch = subAfterTv.items.find((i) => i.kodek_action === 'lang_coupling');
        assert.ok(langSwitch && langSwitch.checkbox, 'Language coupling checkbox missing');
        langSwitch.checked = true;
        langSwitch.onCheck(langSwitch);
        assert.strictEqual(env2.Lampa.Kodek.getLangCouplingEnabled(), true);
        assert.ok(inst2._debug.getFilterPill().text().indexOf('RUS') !== -1, 'Pill must show RUS when language coupling is ON');

        // Turn OFF Language + Codec coupling
        langSwitch.checked = false;
        langSwitch.onCheck(langSwitch);
        assert.strictEqual(env2.Lampa.Kodek.getLangCouplingEnabled(), false);

        inst2.destroy();
    });

    await test('Zero-touch guarantee: never reads/writes Lampa Parser settings, sends 0 parser HTTP requests, and works seamlessly with third-party parser plugins', async () => {
        const storageWrites = [];
        const storageFieldCalls = [];
        const requestedUrls = [];
        const env = createMockLampaEnv({}, mockTorrentsPayload);
        const origSet = env.Lampa.Storage.set;
        env.Lampa.Storage.set = function (k, v) {
            storageWrites.push(k);
            return origSet.apply(this, arguments);
        };
        env.Lampa.Storage.field = function (k) {
            storageFieldCalls.push(k);
            throw new Error('Kodek must never call Lampa.Storage.field(' + k + ')');
        };
        env.Lampa.Reguest = function () {
            this.timeout = function () {};
            this.clear = function () {};
            this.native = function (url) { requestedUrls.push(url); };
            this.silent = this.native;
        };

        // 1. Standard configured parser run + diagnostics + filter toggles
        const inst = env.Lampa.Component.create({ component: 'torrents', search: 'Matrix', movie: { id: 603, title: 'Матрица', original_title: 'The Matrix' }, page: 1 });
        env.Lampa.Activity._setActive({ component: 'torrents', activity: { component: inst } });
        inst.start();
        env.Lampa.Kodek.setSelectedCodecs(['ac3', 'eac3']);
        inst.applyFilter();
        const diag = env.Lampa.Kodek.getDiagnostics();
        assert.strictEqual(diag.version, '1.2.0');
        assert.strictEqual(diag.session.total, 4);
        await new Promise((r) => setTimeout(r, 40));

        assert.strictEqual(storageFieldCalls.length, 0, 'Must NEVER call Lampa.Storage.field');
        assert.strictEqual(requestedUrls.length, 0, 'Must NEVER fire unsolicited HTTP requests to external parsers');
        assert.ok(storageWrites.every((k) => k.indexOf('kodek_') === 0), 'Storage.set must ONLY touch kodek_* keys, got: ' + storageWrites.join(', '));
        inst.destroy();

        // 2. Third-party parser plugin replaces Lampa.Parser.get AFTER Kodek initialized
        let thirdPartyCalls = 0;
        let globalSearchArgs = null;
        env.Lampa.Parser.get = function (params, oncomplete, onerror) {
            thirdPartyCalls++;
            if (params && params.from_search) {
                globalSearchArgs = params;
                return oncomplete({ Results: [{ Title: 'Global Result' }] });
            }
            if (params && params.simulateError) {
                return onerror('Custom parser error');
            }
            return oncomplete({
                Results: [
                    { Title: 'Custom Parser AC3', Tracker: 'custom', Seeders: 50, MagnetUri: 'magnet:?xt=urn:btih:6666666666666666666666666666666666666666', ffprobe: [{ codec_type: 'audio', codec_name: 'ac3', channels: 6 }] },
                    { Title: 'Custom Parser DTS', Tracker: 'custom', Seeders: 40, MagnetUri: 'magnet:?xt=urn:btih:7777777777777777777777777777777777777777', ffprobe: [{ codec_type: 'audio', codec_name: 'dts', sample_fmt: 'fltp', bit_rate: '1536000', channels: 6 }] }
                ]
            });
        };

        env.Lampa.Kodek.setSelectedCodecs(['ac3']);
        env.Lampa.Kodek.setShowUnverified(false);
        const inst3 = env.Lampa.Component.create({ component: 'torrents', search: 'Custom', movie: { id: 777, title: 'Custom' }, page: 1 });
        env.Lampa.Activity._setActive({ component: 'torrents', activity: { component: inst3 } });
        inst3.start();
        assert.strictEqual(thirdPartyCalls, 1);
        assert.strictEqual(inst3._debug.getFiltered().length, 1, 'Must filter results from third-party parser installed after Kodek');
        assert.strictEqual(inst3._debug.getFiltered()[0].Title, 'Custom Parser AC3');
        inst3.destroy();

        // Non-torrents call (e.g. Global Search) must pass through untouched
        let globalResult = null;
        env.Lampa.Parser.get({ search: 'test', from_search: true }, (d) => { globalResult = d; }, () => {});
        assert.ok(globalSearchArgs && globalResult && globalResult.Results.length === 1);

        // Error callback from active parser must pass through untouched
        let capturedErr = '';
        env.Lampa.Parser.get({ search: 'fail', simulateError: true }, () => {}, (e) => { capturedErr = e; });
        assert.strictEqual(capturedErr, 'Custom parser error');
    });

    console.log('\n=== 6. Real-World Verification on JacRed Responses (753 Torrents, jacred.su compatible format) ===');
    const snapshotPath = path.resolve(__dirname, 'fixtures', 'jacred_live_snapshot.json');
    const snapshotData = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

    const realReport = {
        timestamp: new Date().toISOString(),
        source: 'JacRed Jackett JSON API (/api/v2.0/indexers/all/results, jacred.su compatible schema)',
        totals: {
            torrents: 0,
            verified: 0,
            unverified: 0,
            audioTracks: 0,
            dtsOnlyHiddenByAc3Eac3: 0,
            mixedDtsAndAc3Preserved: 0,
            lgG5RusPassedStrict: 0,
            lgG5RusHiddenTrapCount: 0
        },
        searches: []
    };

    for (const label of Object.keys(snapshotData)) {
        const items = snapshotData[label];
        await test('Real JacRed API payload filtering & LG G5 + RUS verification: ' + label + ' (' + items.length + ' torrents)', () => {
            const payload = { jacred: true, Results: items.map((x) => Object.assign({}, x)) };
            const env = createMockLampaEnv({}, payload);
            const Lampa = env.Lampa;
            const inst = Lampa.Component.create({ component: 'torrents', search: label, movie: { id: 1, title: label }, page: 1 });
            Lampa.Activity._setActive({ component: 'torrents', activity: { component: inst } });
            inst.start();

            const baseDiag = Lampa.Kodek.getDiagnostics().session;
            assert.ok(baseDiag.verified > 0, 'Expected verified ffprobe torrents');

            // Scenario 1: AC3 + E-AC3 (OR)
            Lampa.Kodek.setSelectedCodecs(['ac3', 'eac3']);
            Lampa.Kodek.setShowUnverified(false);
            inst.applyFilter();
            const s1Strict = inst._debug.getFiltered().slice();
            s1Strict.forEach((item) => {
                const an = Lampa.Kodek.analyzeTorrentElement(item);
                assert.strictEqual(an.status, 'verified');
                assert.ok(an.codecs.indexOf('ac3') !== -1 || an.codecs.indexOf('eac3') !== -1, 'Non-AC3/EAC3 slipped through!');
            });

            Lampa.Kodek.setShowUnverified(true);
            inst.applyFilter();
            const s1WithUnv = inst._debug.getFiltered().slice();
            assert.strictEqual(s1WithUnv.length, s1Strict.length + baseDiag.unverified);

            // Scenario 2: AC3 only
            Lampa.Kodek.setSelectedCodecs(['ac3']);
            Lampa.Kodek.setShowUnverified(false);
            inst.applyFilter();
            const s2Ac3 = inst._debug.getFiltered().slice();
            s2Ac3.forEach((item) => {
                assert.ok(Lampa.Kodek.analyzeTorrentElement(item).codecs.indexOf('ac3') !== -1);
            });

            // Scenario 3: All 15 codecs -> filter disabled -> all torrents shown
            Lampa.Kodek.setSelectedCodecs(Lampa.Kodek.getRegistry().map((c) => c.id));
            Lampa.Kodek.setShowUnverified(false);
            inst.applyFilter();
            assert.strictEqual(inst._debug.getFiltered().length, items.length);

            // Scenario 4: DTS only
            Lampa.Kodek.setSelectedCodecs(['dts']);
            Lampa.Kodek.setShowUnverified(false);
            inst.applyFilter();
            const s4Dts = inst._debug.getFiltered().slice();
            s4Dts.forEach((item) => {
                assert.ok(Lampa.Kodek.analyzeTorrentElement(item).codecs.indexOf('dts') !== -1);
            });

            // Scenario 5 (v1.1.0): LG G5 OLED profile + RUS language coupling ON vs OFF
            Lampa.Kodek.applyDeviceProfile('lg_oled_2025');
            Lampa.Kodek.setShowUnverified(false);
            Lampa.Kodek.setLangCouplingEnabled(false);
            inst.applyFilter();
            const lgG5AnyLangCount = inst._debug.getFiltered().length;

            Lampa.Kodek.setSelectedLanguages(['rus']);
            Lampa.Kodek.setLangCouplingEnabled(true);
            inst.applyFilter();
            const lgG5RusStrict = inst._debug.getFiltered().slice();
            const lgG5HiddenByLang = lgG5AnyLangCount - lgG5RusStrict.length;
            assert.ok(lgG5HiddenByLang >= 0);
            if (label === 'Breaking Bad (TV)') {
                assert.ok(lgG5HiddenByLang >= 8, 'Breaking Bad must filter out the 8+ RUS-DTS / ENG-AC3 trap torrents on LG G5 OLED');
            }
            Lampa.Kodek.setLangCouplingEnabled(false);
            Lampa.Kodek.applyDeviceProfile('');

            // Audit DTS-only hidden vs mixed DTS+AC3/EAC3 preserved
            let dtsOnlyHidden = 0;
            let mixedDtsAc3Kept = 0;
            const dtsOnlyExamples = [];
            const mixedExamples = [];

            payload.Results.forEach((item) => {
                const an = Lampa.Kodek.analyzeTorrentElement(item);
                if (an.status !== 'verified') return;
                const hasAnyDts = an.codecs.some((c) => c === 'dts' || c === 'dts_hd_ma' || c === 'dts_hd_hr' || c === 'dts_x');
                const hasAc3OrEac3 = an.codecs.indexOf('ac3') !== -1 || an.codecs.indexOf('eac3') !== -1;
                if (hasAnyDts && !hasAc3OrEac3) {
                    dtsOnlyHidden++;
                    if (dtsOnlyExamples.length < 3) dtsOnlyExamples.push({ title: item.Title.slice(0, 90), codecs: an.codecs });
                }
                if (hasAnyDts && hasAc3OrEac3) {
                    mixedDtsAc3Kept++;
                    if (mixedExamples.length < 3) mixedExamples.push({ title: item.Title.slice(0, 90), codecs: an.codecs });
                }
            });

            realReport.totals.torrents += baseDiag.total;
            realReport.totals.verified += baseDiag.verified;
            realReport.totals.unverified += baseDiag.unverified;
            realReport.totals.audioTracks += baseDiag.totalAudioTracks;
            realReport.totals.dtsOnlyHiddenByAc3Eac3 += dtsOnlyHidden;
            realReport.totals.mixedDtsAndAc3Preserved += mixedDtsAc3Kept;
            realReport.totals.lgG5RusPassedStrict += lgG5RusStrict.length;
            realReport.totals.lgG5RusHiddenTrapCount += lgG5HiddenByLang;

            const entry = {
                label: label,
                total: baseDiag.total,
                verified: baseDiag.verified,
                verifiedPct: baseDiag.verifiedPct,
                unverified: baseDiag.unverified,
                totalAudioTracks: baseDiag.totalAudioTracks,
                ac3OrEac3Strict: s1Strict.length,
                ac3OrEac3WithUnverified: s1WithUnv.length,
                ac3OnlyStrict: s2Ac3.length,
                dtsCoreOnlyStrict: s4Dts.length,
                lgG5AnyLangStrict: lgG5AnyLangCount,
                lgG5RusStrict: lgG5RusStrict.length,
                lgG5HiddenByLangCoupling: lgG5HiddenByLang,
                dtsOnlyHiddenByAc3Eac3: dtsOnlyHidden,
                mixedDtsAndAc3Preserved: mixedDtsAc3Kept,
                codecCounts: baseDiag.codecCounts,
                dtsOnlyExamples: dtsOnlyExamples,
                mixedExamples: mixedExamples
            };
            realReport.searches.push(entry);

            console.log(
                '        ', label,
                '| total:', entry.total,
                '| verified:', entry.verified + ' (' + entry.verifiedPct + '%)',
                '| LG G5 (any/RUS):', entry.lgG5AnyLangStrict + '/' + entry.lgG5RusStrict,
                '| hidden by RUS coupling:', entry.lgG5HiddenByLangCoupling
            );
            inst.destroy();
        });
    }

    if (process.argv.indexOf('--live') !== -1) {
        console.log('\n=== 7. Optional Fresh Live HTTP Check (--live) ===');
        await test('Live HTTP GET https://jacred.su/api/v1.0/conf', async () => {
            const confRes = await fetchJsonHttps('https://jacred.su/api/v1.0/conf');
            assert.strictEqual(confRes.status, 200);
            const confJson = JSON.parse(confRes.body);
            assert.ok(confJson && typeof confJson === 'object');
            console.log('         Live /api/v1.0/conf =>', JSON.stringify(confJson));
        });
    }

    const reportPath = path.resolve(__dirname, 'live_test_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(realReport, null, 2), 'utf8');

    console.log('\n=======================================================');
    console.log('TEST SUMMARY: ' + passedCount + ' passed, ' + failedCount + ' failed');
    console.log('Live report saved to:', reportPath);
    console.log('=======================================================');

    if (failedCount > 0) {
        process.exit(1);
    }
}

runAll().catch((err) => {
    console.error('Fatal test runner error:', err);
    process.exit(1);
});
