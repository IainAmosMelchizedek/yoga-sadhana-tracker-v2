# Yoga Sadhana Tracker

Yoga Sadhana Tracker is an installable, offline-capable web application for recording Shambhavi Mahamudra, Isha Kriya, and Sodarshan Chakra Kriya sessions. The Home dashboard continues to count only Shambhavi and Isha sessions in its totals, practice days, 40-day cycles, nine-cycle journey, status, and mandala. Each practice tab has its own tracking and statistics. Guided practice audio is available when connected to the internet; session recording and the rest of the app work offline after the first visit.

## Requirements

- Node.js LTS, version 24 or newer
- npm (included with Node.js)

## Run locally

```sh
npm install
npm run dev
```

Run the unit tests, strict TypeScript check, and production build with:

```sh
npm test
npm run typecheck
npm run build
```

The production files are written to `dist/`. To check the installable app in a browser, serve that directory over HTTP; service workers do not run from `file://`.

## Analytics, privacy, and search metadata

The app and `privacy.html` include the Google tag manager script ID `GTM-5S6WGXX9` and Microsoft Clarity project ID `zpmkhfaozv` in their document heads. Analytics snippets live in each HTML page. The tracker continues to operate if these third-party scripts are blocked or unavailable; Workbox uses `NetworkOnly` for both analytics script URLs and does not precache them.

The separate Privacy page is linked from the footer and is also precached as a static page for offline access. Session notes, edit notes, recent-session lists, and commitment history carry `data-clarity-mask="true"`; these personal practice records must never be shown in Clarity recordings. Do not remove or move the masking attributes from these elements.

The Vite build injects About panel HTML from `src/content/about.ts` so the page includes that content before JavaScript executes. The build also generates `sitemap.xml` with the tracker and Privacy page URLs and the build date. The public IndexNow key is `9ccc4cd355fa8609cbf0ae2cd5d63adc`, stored in `public/9ccc4cd355fa8609cbf0ae2cd5d63adc.txt`. After a successful Pages deployment, the `indexnow` workflow job checks that the key file is reachable and submits both page URLs to IndexNow; a failed ping is reported as a warning and does not fail deployment. IndexNow notifies Bing and the search engines it powers, along with services such as Yandex and Seznam. Google does not participate in IndexNow.

One-time owner steps: add `https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/` to Google Search Console and Bing Webmaster Tools, then submit `https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/sitemap.xml` in each service. Do not add `robots.txt` to this repository: search engines read that file from the domain root (`https://iainamosmelchizedek.github.io/robots.txt`), which this repository does not control.

## Project structure

```text
src/
  domain/       Pure session, date, progress, mandala, commitment, duplicate, and CSV logic
  content/      Practice guidance and track timetable content
  storage/      Repository interface, local implementation, migration, validation
  sync/         Future sync-provider interface and no-op default
  ui/           DOM rendering and application event handlers
  styles/       Theme and responsive layout
  main.ts       Application entry point
public/
  audio/        Guided MP3 files; never precached
  icon.svg      Original app icon
tests/          Vitest unit tests
.github/workflows/deploy.yml
```

`index.html` is the small Vite entry page. The interface uses plain TypeScript and DOM APIs without a UI framework.

## Storage and migration

Sessions and commitments are held in the browser's local storage as one versioned document under `yogaSadhanaV2:data`:

```json
{ "schemaVersion": 2, "sessions": [], "commitments": [] }
```

Each session has a UUID (or its retained legacy identifier), practice, local date and datetime, practice fields, created/updated timestamps, and a nullable deletion timestamp. Sodarshan sessions additionally record a 16-, 32-, or 62-minute length and whether they were guided or manual. Commitments store their length, day count, local start date, timestamps, early-ending timestamp, and soft-deletion timestamp. Only one commitment can be active at a time. Deleting a session creates a soft-delete record for future sync; deleted records do not appear in counts, session lists, streaks, CSV exports, or the mandala.

On first open, a saved schema-version 1 document is migrated to version 2 without changing any existing session fields, and an empty commitments list is added. Version 1 JSON backups are migrated the same way when restored; version 2 backups include commitments. On the first launch without a versioned document, the app reads the prototype keys `yogaSadhana_shambhavi` and `yogaSadhana_isha`. It drops seeded demo sessions only when the old numeric ID is below 1,000,000 and its date is between 2025-11-15 and 2025-12-26 inclusive. Remaining valid sessions are converted to schema version 2. The original keys are never changed or deleted and remain as a backup. A migration flag prevents legacy data from being imported again.

Practice-specific CSV downloads retain their established Shambhavi and Isha columns and add a Sodarshan export. **Export All Data** includes all three practices. **Download backup** exports the complete schema-version 2 JSON document, including soft-deleted sessions and commitments. **Restore backup** asks for confirmation, validates a version 1 or version 2 document, and replaces the current data only when valid. Keep backup files somewhere safe; browser local storage belongs to that browser profile and device.

## Offline support and audio

Vite builds the app with a service worker through `vite-plugin-pwa`. The first online visit precaches the application shell so the installed app can reopen and record sessions offline. MP3 files live under `public/audio/` and are excluded from precaching because they are large; guided audio playback requires an internet connection and the app explains when audio cannot load offline. Sodarshan tracks use `sodarshan-16-minutes.mp3`, `sodarshan-32-minutes.mp3`, and `sodarshan-62-minutes.mp3`. To rebuild them, use `tools/audio/build_sodarshan_tracks.py`; source stems are kept outside this repository, and the owner rebuilds and commits the MP3 files.

## Deployment

The GitHub Actions workflow runs for every push to `main` and for manual `workflow_dispatch` runs. It installs the lockfile with `npm ci`, runs the TypeScript check and Vitest suite, builds the app, and deploys `dist/` to GitHub Pages. Deployment occurs only after the check, tests, and build all succeed.

For the repository's one-time Pages setup, open **Settings → Pages** and set **Source** to **GitHub Actions**. The Vite base path is configured for `https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/`.

## Future synchronization

The UI depends on the `SessionRepository` and `SyncProvider` interfaces rather than accessing browser storage. `LocalStorageRepository` is the active single-device implementation. A future server-backed provider can implement `SyncProvider.push(changes)`, `pull(since)`, and `status()` to upload changed records and deletion tombstones, fetch remote changes after a cursor, and report availability; commitments will sync the same way as sessions in the future. `NoSync` is the current no-op implementation; the UI does not expose sync controls.
