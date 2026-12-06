# UmaGluer

## Game data

`src/data/generated/` holds global-server trainees, skills, G1 races, affinity groups and the spark
ids used by umadump exports, pulled from [GameTora](https://gametora.com/umamusume). Don't edit these
files by hand.

- **Automatic:** `.github/workflows/sync-data.yml` runs daily. When the global data changed it
  opens or updates one PR (`bot/gametora-sync`); merging it deploys the site.
- **Manual:** `npm run sync:data`, or *Actions → Sync game data → Run workflow*.
- **In the app:** import loaders from `src/data/index.ts` (`loadTrainees`, `loadSkills`,
  `loadG1Races`, `loadAffinityGroups`, …). Types are in `src/data/types.ts`.

The sync script (`scripts/sync-gametora.ts`) fails instead of opening a PR if a dataset looks
broken or shrinks by more than 10%. Set `ALLOW_SHRINK=1` to accept an expected drop. A new
racetrack shows up as `Track <id>` with a warning; add its name to `TRACK_NAMES`.

### umadump import

*Import from JSON* reads the veteran list exported by
[Werseter/umadump](https://github.com/Werseter/umadump) (`trained_chara_data.json`) or
[rockisch/umadump](https://github.com/rockisch/umadump) (`data.json`); the parser is
`src/veterans/umadump.ts`. Sparks are decoded with `spark-factors.json` (from GameTora's factor list).
G1 wins come from the veterans' win saddles via `win-saddles.json`, which the sync builds from the
`G1_SADDLES` table in the sync script, since GameTora doesn't publish saddles. When the game adds a G1
saddle, add it there; until then, that win is left out of imports.

Veterans are kept newest first, matching the game's *Date acquired, descending* sort that the
*List view* tab mirrors. Imports are dated by the record's `create_time` (read as UTC when it has no
time zone). Manually added veterans, and imports without that field, are dated when they were added.

### One-time repo setup

- *Settings → Actions → General → Workflow permissions*: enable
  **Allow GitHub Actions to create and approve pull requests**.
- Optional: PRs opened with the default token don't run other workflows. To get checks or
  auto-merge on them, add a fine-grained PAT as the `DATA_SYNC_TOKEN` secret (this repo only,
  Contents + Pull requests: read & write).
