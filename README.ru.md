<p align="center">
  <a href="README.ru.md"><img src="https://img.shields.io/badge/%D1%8F%D0%B7%D1%8B%D0%BA-%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-6D4AFF?style=for-the-badge&labelColor=211F36" alt="Русский (текущий)"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/%D1%8F%D0%B7%D1%8B%D0%BA-English-6B7280?style=for-the-badge&labelColor=211F36" alt="English"></a>
  <img src="https://img.shields.io/badge/%D0%B2%D0%B5%D1%80%D1%81%D0%B8%D1%8F-1.1.0-F48C68?style=for-the-badge&labelColor=211F36" alt="Версия 1.1.0">
</p>

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR" width="150"></a>
  <br>
  <strong>Поддержать автора</strong> — можно угостить кофе: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a><br>
  <sub>Поддержка добровольная: плагин остаётся бесплатным и полностью рабочим без неё.</sub>
</p>

<p align="center">
  <img src="assets/cover.svg" alt="Kodek — фильтр аудиокодеков торрентов Lampa по данным ffprobe JacRed" width="100%">
</p>

<h1 align="center">Kodek для Lampa</h1>

<p align="center">
  Нативный фильтр <strong>«Аудиокодеки»</strong> в поиске торрентов Lampa на базе реальных метаданных <code>ffprobe</code> из JacRed (<code>jacred.su</code>).<br>
  Выберите свой телевизор (например, <strong>LG G5 OLED</strong> без поддержки DTS), при желании включите связку с <strong>русской / английской озвучкой</strong> — неподходящие раздачи скроются автоматически.
</p>

<p align="center">
  <strong>Создатель: Hanatos</strong> · <strong>Версия 1.1.0</strong> · <a href="CHANGELOG.ru.md">История изменений</a> · <a href="https://github.com/iHanatos/kodek-lampa">GitHub</a>
</p>

## Установка через CUB

В CUB откройте **«Мои плагины» → «Добавить новый плагин»** и укажите:

| Поле | Значение |
| --- | --- |
| Название | `Kodek` |
| Адрес | `https://ihanatos.github.io/kodek-lampa/kodek.js` |
| Профиль | `Общий` или нужный профиль Lampa |

Сохраните плагин. На Android TV или Smart TV войдите в тот же аккаунт CUB (**Настройки → Синхронизация**), затем откройте **Настройки → Расширения → Установленные из CUB**, включите **Kodek** и перезапустите Lampa.

> `https://ihanatos.github.io/kodek-lampa/kodek.js` — рекомендуемая постоянная ссылка установки: GitHub Pages отдаёт файл напрямую (`HTTP 200`) с заголовком `Access-Control-Allow-Origin: *`, поэтому в «Расширениях» Lampa отображается зелёный статус **`200 Рабочий`** на всех браузерах и Smart TV, а обновления из `main` подтягиваются автоматически.
> Альтернативные ссылки:
> - Фиксированная версия через jsDelivr CDN: `https://cdn.jsdelivr.net/gh/iHanatos/kodek-lampa@v1.1.0/kodek.js` (также отображается как `200 Рабочий`)
> - Прямой файл релиза GitHub: `https://github.com/iHanatos/kodek-lampa/releases/latest/download/kodek.js` *(сам скрипт загружается и работает, но в браузерной Lampa экран «Расширения» показывает `404 Ошибка`, так как редирект GitHub Releases не отдаёт CORS-заголовок для XHR-проверки)*

**Без профиля CUB:** в Lampa откройте **Настройки → Расширения → Добавить плагин**, вставьте `https://ihanatos.github.io/kodek-lampa/kodek.js` и подтвердите. Если плагин ещё не включён, включите его и перезапустите Lampa.

## Настройка парсера в Lampa

Отдельный экран настроек не создаётся — управление полностью встроено в привычный интерфейс поиска торрентов Lampa, а настройки TorrServer и воспроизведение не затрагиваются.

Убедитесь, что в **Lampa → Настройки → Парсер** указано:
- **Тип парсера:** `Jackett`
- **Ссылка:** `https://jacred.su` (или `jacred.su`, либо адрес вашего собственного экземпляра JacRed с включённым модулем `tracks` / `ffprobe`)

## Использование

1. Откройте карточку любого фильма или сериала и перейдите в раздел **«Торренты»**.
2. Нажмите кнопку **«Фильтры»** (или стрелку «Вправо» на пульте).
3. Выберите пункт **«Аудиокодеки»** (расположен нативно рядом с «Качество» и «Озвучка»).
4. В открывшемся меню доступны:
   - **Профиль телевизора:** выберите модель ТВ (например, **LG OLED 2025–2026 (G5 / C5 / B5 / M5)**) — плагин сам отметит поддерживаемые телевизором кодеки и скроет раздачи с неподдерживаемыми (DTS / DTS-HD MA / DTS:X / TrueHD).
   - **Связка с языком озвучки (включаемый / выключаемый режим):** включите переключатель **«Учитывать язык озвучки (связка с кодеком)»** и выберите **Русский (RUS)** и/или **Английский (ENG)**. В этом режиме плагин проверяет, что **поддерживаемый кодек есть именно на дорожке выбранного языка** (раздача, где русская дорожка в DTS, а AC3 только на английском, будет скрыта для LG G5 OLED + RUS). Выключайте режим в любой момент для фильтрации только по кодекам.
   - **Переключатели 15 аудиокодеков** с подсчётом числа проверенных раздач, а также кнопки **«Выбрать все»** и **«Сбросить выбор»**.
   - **Показывать непроверенные раздачи** — режим обработки раздач без метаданных `ffprobe` (по умолчанию **включён**; выключите для строгой фильтрации).
   - **Допроверить непроверенные (TorrServer /ffp)** — опциональная ручная проверка заголовков файлов через настроенный TorrServer (без скачивания видео целиком, с `save_to_db: false` и последующей очисткой).
   - **Диагностика Kodek** — открывает окно диагностики (статус JacRed, покрытие `ffprobe`, профиль ТВ, связка с языком, сопоставление между API, гистограмма кодеков, состояние фильтра и кэша).
5. **Долгое нажатие (удержание OK / ПКМ)** на любой раздаче → **«Аудиодорожки (Kodek)»** открывает полный список аудиодорожек контейнера с пометками `[✓]` / `[✕]` по текущему фильтру.

## Встроенные профили телевизоров и устройств

Выбор профиля автоматически применяет поддерживаемые кодеки устройства (расширяется через `Lampa.Kodek.registerDeviceProfile`):

| Профиль телевизора / устройства | Поддерживаемые кодеки | Исключаемые кодеки |
| --- | --- | --- |
| **LG OLED 2025–2026 (G5 / C5 / B5 / M5)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA, DTS-HD HR, DTS:X, TrueHD |
| **LG OLED / NanoCell 2020–2022 (CX–G2)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA, DTS-HD HR, DTS:X, TrueHD |
| **LG OLED 2023–2024 (C3 / G3 / C4 / G4)** | AC3, E-AC3, AAC, AAC-LC, DTS, DTS-HD MA/HR, DTS:X, FLAC, Opus, Vorbis, PCM, MP3, MPEG | TrueHD (встроенный плеер) |
| **Samsung Smart TV (Tizen 2018–2026)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA/HR, DTS:X, TrueHD, MKV Opus |
| **Sony Bravia (Google TV / Android TV)** | Dolby (AC3/E-AC3), семейство DTS, AAC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | TrueHD (динамики ТВ) |
| **Hisense / TCL / Philips (ТВ без DTS)** | AC3, E-AC3, AAC, AAC-LC, FLAC, Opus, Vorbis, PCM, MP3, MPEG | DTS, DTS-HD MA/HR, DTS:X, TrueHD |
| **Apple TV 4K (tvOS — встроенный плеер)** | AC3, E-AC3, AAC, AAC-LC, FLAC, PCM, MP3, MPEG | Семейство DTS, TrueHD, Opus, Vorbis |
| **Только Dolby Digital (AC3 / E-AC3)** | AC3, E-AC3 | Остальные (строгая совместимость по ARC / оптике) |
| **Android TV + Ресивер / Саундбар (все)** | Все 15 кодеков (отключает фильтрацию по кодекам) | Нет |

## Список аудиокодеков и логика фильтрации (ИЛИ / OR)

Все 15 кодеков можно комбинировать вручную (и расширять через `Lampa.Kodek.registerCodec`):
`AC3 (Dolby Digital)` · `E-AC3 (Dolby Digital Plus)` · `AAC` · `AAC-LC` · `DTS` · `DTS-HD MA` · `DTS-HD HR` · `DTS:X` · `TrueHD (Dolby TrueHD)` · `FLAC` · `Opus` · `Vorbis` · `PCM` · `MP3` · `MPEG Audio`.

- **Логика ИЛИ по всем аудиодорожкам:** если в MKV есть `DTS-HD MA` и `AC3`, раздача проходит фильтр `AC3`.
- **Связка с языком озвучки (вкл/выкл):** при включённом `RUS` в файле должна быть хотя бы одна дорожка, которая **одновременно** имеет язык `RUS` **и** поддерживаемый кодек.
- **Выбраны все 15 кодеков** (или не выбран ни один при выключенной связке с языком): фильтрация отключена, показываются все раздачи.
- **Неизвестные кодеки** (например, `wmapro`) не считаются автоматически совместимыми.
- Раздачи без `ffprobe` помечаются бейджем **«Не проверено»** прямо на карточке.
- Профиль ТВ, кодеки, связка с языком и режим непроверенных сохраняются между сеансами в `Lampa.Storage` и работают совместно с фильтрами «Качество», «Озвучка», «HDR», «Dolby Vision», «Субтитры», «Сезон», «Трекер», «Год», «3D» и сортировкой.

## Архитектура API JacRed (`jacred.su`) и приоритет источников

Проверено по исходному коду `immisterio/jacred-fdb`, странице подключения `https://jacred.su/connect`, `yumata/lampa-source` и продакшн-сборке `http://lampa.mx/app.min.js`:

- **Актуальный адрес JacRed для Lampa:** `https://jacred.su` (или `jacred.su`; для личных API-ключей также используется `https://api.jacred.su`; согласно `https://jacred.su/connect`, обычное подключение Lampa работает через `https://jacred.su`).
- **Jackett JSON API (`GET /api/v2.0/indexers/{status}/results`):** основной эндпоинт, который штатно использует Lampa — возвращает массив `ffprobe: ffStream[]` из `TracksDB` прямо внутри ответа (~82–98% раздач).
- **Native API (`GET /api/v1.0/torrents`):** в стандартном `immisterio/jacred-fdb` (`TorrentQueryService.cs`) не возвращает `ffprobe`; плагин проверяет его только на кастомных self-hosted экземплярах и запоминает неподдерживаемые хосты, чтобы не делать лишних запросов.

**Приоритет источников метаданных:**
1. Готовые метаданные `ffprobe` напрямую из ответа Jackett API JacRed (0 доп. запросов).
2. Асинхронное обогащение через резервный JacRed API (если основной парсер Lampa — не JacRed, например Prowlarr/TorrServer, либо задан второй парсер `jackett_url_two`) с сопоставлением по **BitTorrent InfoHash** (Hex v1, Base32→Hex, BTMH v2) и нормализованному `Details` URL; дублирующие запросы к уже опрошенному хосту исключены.
3. Опциональный TorrServer `/ffp/{hash}/{id}`: автоматическая read-only проверка для раздач, уже находящихся в TorrServer пользователя, и ручная проверка заголовка контейнера без скачивания видео целиком.

## Результаты тестирования на реальных ответах JacRed (753 раздачи)

Проверка выполнена на **753 реальных раздачах** (2 487 аудиодорожек) в формате Jackett JSON API JacRed (`/api/v2.0/indexers/all/results`):

| Поисковый запрос | Всего | С `ffprobe` | Не проверено | Аудиодорожек | AC3 \| E-AC3 (строго / +непров.) | LG G5 OLED (любой язык) | LG G5 OLED + RUS | Скрыто связкой RUS | Скрыто DTS-only (AC3+E-AC3) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The Matrix (1999) | 132 | 113 (86%) | 19 | 603 | 101 / 120 | 109 | 75 | 34 | 3 |
| Dune: Part Two (2024) | 165 | 159 (96%) | 6 | 654 | 145 / 151 | 157 | 101 | 56 | 0 |
| Oppenheimer (2023) | 127 | 124 (98%) | 3 | 381 | 101 / 104 | 124 | 77 | 47 | 0 |
| Breaking Bad (TV) | 193 | 167 (87%) | 26 | 495 | 123 / 149 | 154 | 81 | 73 | 13 |
| Interstellar (2014) | 136 | 112 (82%) | 24 | 354 | 98 / 122 | 107 | 57 | 50 | 5 |
| **Итого** | **753** | **675 (89.6%)** | **78 (10.4%)** | **2 487** | **568 / 646** | **651** | **391** | **260** | **21** |

В выборке *Breaking Bad* **8 реальных раздач** имели русскую дорожку **только в DTS** при наличии английского AC3/E-AC3 — при включении **LG G5 OLED + RUS** все 8 были автоматически отфильтрованы, чтобы на ТВ не включалась «немая» русская дорожка.

Запуск всех 23 автотестов (ES5-совместимость, профили ТВ, связка RUS/ENG, классификация 15 кодеков, симуляция Lampa, сохранение между сеансами и 753 реальные раздачи):

```bash
node tests/test_kodek.js
```

## Известные ограничения

- **Отсутствие поля `profile` в `ffStream` у JacRed:** `Models/Tracks/ffStream.cs` не передаёт `profile` из вывода `ffprobe`. Для AAC используйте переключатель **`AAC`** (а **`AAC-LC`** срабатывает при наличии `profile: "LC"` из TorrServer `/ffp` или тегов дорожки). **`DTS-HD MA`** достоверно определяется по целочисленному `sample_fmt` декодера FFmpeg DCA (`s16p`/`s32p`, 100% корреляция на 488 реальных DTS-дорожках) и тегам дорожки; **`DTS:X`** без `profile` определяется по тегам аудиопотока контейнера или через TorrServer `/ffp`.
- **Непроверенные раздачи (~10%):** у старых, редких или DVD-раздач в `TracksDB` отсутствуют данные `ffprobe`; они честно помечаются как **«Не проверено»** и не фильтруются по названию.
- **Дорожки без языковых тегов:** при включённой **связке с языком** аудиодорожки без ISO-тега `tags.language` и без узнаваемого языка в `tags.title` не считаются `RUS`/`ENG`; выключите связку с языком, если нужно учитывать и неподписанные дорожки.
- **CORS при HTTPS → HTTP TorrServer:** браузерная HTTPS-версия Lampa может блокировать запросы к локальному HTTP TorrServer (на Android TV через нативный HTTP-клиент Lampa и на HTTP-версии этого ограничения нет).
- **Сериалы:** JacRed анализирует один видеофайл раздачи (обычно первую серию).

## Платформы и приватность

- **Чистый ES5 (`kodek.js`):** без внешних библиотек, подходит для Android TV, LG webOS (включая LG G5 / webOS 25), Samsung Tizen, Apple TV, десктопа и браузеров.
- **Никаких личных данных:** нет телеметрии, токенов и сторонних серверов аналитики; профиль ТВ, настройки фильтра, язык и кэш хранятся локально в `Lampa.Storage` на вашем устройстве.

## Лицензия и дисклеймер

Kodek бесплатен для личного использования; распространение готового файла `kodek.js` без изменений разрешено. Авторские права на исходный код принадлежат Ханатосу; копирование, изменение, создание форков и публикация производных сборок требуют письменного разрешения автора через [issues](https://github.com/iHanatos/kodek-lampa/issues). Плагин не связан с Lampa, JacRed и TorrServer. Полный текст соглашения — в файле [LICENSE](LICENSE).

## Поддержать автора

Поддержка добровольная: плагин бесплатный, без неё ничего не меняется и ничего не отключается.

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR-код для поддержки автора" width="180"></a>
  <br>
  <a href="https://www.donationalerts.com/r/hanatos">https://www.donationalerts.com/r/hanatos</a>
</p>

## Файлы

- [`kodek.js`](kodek.js) — готовый плагин (устанавливается через CUB или напрямую в Lampa).
- [`LICENSE`](LICENSE) — лицензионное соглашение и дисклеймер (русский и английский).
- [`assets/cover.svg`](assets/cover.svg) · [`assets/cover-en.svg`](assets/cover-en.svg) — русский и английский баннеры репозитория.
- [`tests/test_kodek.js`](tests/test_kodek.js) — автотесты (unit, интеграция с Lampa, ответы JacRed).
- [`tests/fixtures/jacred_live_snapshot.json`](tests/fixtures/jacred_live_snapshot.json) · [`tests/live_test_report.json`](tests/live_test_report.json) — тестовая выборка JacRed и отчёт проверки.
- [`CHANGELOG.md`](CHANGELOG.md) · [`CHANGELOG.ru.md`](CHANGELOG.ru.md) — история изменений (английский / русский).
- [`README.md`](README.md) · [`README.ru.md`](README.ru.md) — документация (английский / русский).

---

<p align="center">
  Создатель: <a href="https://github.com/iHanatos">Hanatos</a> · <a href="https://github.com/iHanatos/kodek-lampa">github.com/iHanatos/kodek-lampa</a><br>
  Поддержать автора: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a> (добровольно)<br>
  <sub>Kodek бесплатен, но код плагина защищён авторским правом автора: чтобы изменять его или выпускать свои сборки, нужно его разрешение (<a href="LICENSE">LICENSE</a>). Код предоставляется как есть, без гарантий. Kodek не связан с Lampa, JacRed и TorrServer.</sub>
</p>
