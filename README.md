# Yoga Sadhana Tracker

Yoga Sadhana Tracker is an installable, offline-capable web application for recording Shambhavi Mahamudra and Isha Kriya sessions. Its dashboard shows practice totals, consecutive-day streaks, progress through 40-day cycles and a nine-cycle journey, plus a 40-day mandala. Guided practice audio is available when connected to the internet; session recording and the rest of the app work offline after the first visit.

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

## Project structure

```text
src/
  domain/       Pure session, date, progress, mandala, duplicate, and CSV logic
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

Sessions are held in the browser's local storage as one versioned document under `yogaSadhanaV2:data`:

```json
{ "schemaVersion": 1, "sessions": [] }
```

Each session has a UUID (or its retained legacy identifier), practice, local date and datetime, practice fields, created/updated timestamps, and a nullable deletion timestamp. Deleting a session creates a soft-delete record for future sync; deleted records do not appear in counts, session lists, streaks, CSV exports, or the mandala.

On the first launch without a v2 document, the app reads the prototype keys `yogaSadhana_shambhavi` and `yogaSadhana_isha`. It drops seeded demo sessions only when the old numeric ID is below 1,000,000 and its date is between 2025-11-15 and 2025-12-26 inclusive. Remaining valid sessions are converted to schema version 1. The original keys are never changed or deleted and remain as a backup. A migration flag prevents legacy data from being imported again.

The three CSV downloads retain the prototype columns. **Download backup** exports the complete JSON document, including soft-deleted records. **Restore backup** asks for confirmation, validates the document, and replaces the current v2 data only when valid. Keep backup files somewhere safe; browser local storage belongs to that browser profile and device.

## Offline support and audio

Vite builds the app with a service worker through `vite-plugin-pwa`. The first online visit precaches the application shell so the installed app can reopen and record sessions offline. MP3 files live under `public/audio/` and are excluded from precaching because they are large; guided audio playback requires an internet connection and the app explains when audio cannot load offline.

## Deployment

The GitHub Actions workflow runs for every push to `main` and for manual `workflow_dispatch` runs. It installs the lockfile with `npm ci`, runs the TypeScript check and Vitest suite, builds the app, and deploys `dist/` to GitHub Pages. Deployment occurs only after the check, tests, and build all succeed.

For the repository's one-time Pages setup, open **Settings → Pages** and set **Source** to **GitHub Actions**. The Vite base path is configured for `https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/`.

## Future synchronization

The UI depends on the `SessionRepository` and `SyncProvider` interfaces rather than accessing browser storage. `LocalStorageRepository` is the active single-device implementation. A future server-backed provider can implement `SyncProvider.push(changes)`, `pull(since)`, and `status()` to upload changed records and deletion tombstones, fetch remote changes after a cursor, and report availability. `NoSync` is the current no-op implementation; the UI does not expose sync controls.
