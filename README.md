# UmaGluer

## Shared logic and game data

The umadump import, the filters, affinity and the global-server game data come from
[`@m1qn1/uma-core`](https://github.com/m1qn1/uma-core), a Rust library compiled to WebAssembly.
[UmaOverGlued](https://github.com/m1qn1/UmaOverGlued) uses the same crate, so a change to a filter
rule or to the import is made once, in uma-core, and both apps get it with the next version.

- **In the app:** `catalog.core` (an `UmaCore`, built in `src/veterans/catalog.ts`) reads umadump
  exports (`readUmadump`) and scores veterans (`hiddenFlags`, `listAffinities`, `targetAffinity`);
  `parseFilters` / `parseTargets` read the stored filters and targets. The types (`VeteranFilter`,
  `ParentVeteran`, …) are generated from the Rust code and re-exported by `src/veterans/model.ts`
  and `filters.ts`.
- **Game data:** the loaders in `src/data/index.ts` (`loadTrainees`, `loadSkills`, `loadG1Races`, …)
  read `@m1qn1/uma-core/data/*.json`; types are in `@m1qn1/uma-core/types`. uma-core syncs the data
  from [GameTora](https://gametora.com/umamusume) daily; get new data by bumping the package
  (`npm install @m1qn1/uma-core@<version>`).
- **Portraits** stay here, in `public/portraits/`. `.github/workflows/sync-portraits.yml` runs daily
  and opens or updates one PR (`bot/portraits-sync`) when a character in the current data has no
  portrait yet. Manual: `npm run sync:portraits`.
- **Trying a local uma-core change:** in uma-core run `scripts/build-npm.sh`, then here
  `npm install --no-save --install-links ../path/to/uma-core/npm/dist` (`npm ci` goes back to the published version).

Veterans are kept newest first, matching the game's *Date acquired, descending* sort that the
*List view* tab mirrors. Imports are dated by the record's `create_time` (read as UTC when it has no
time zone). Manually added veterans, and imports without that field, are dated when they were added.

### One-time repo setup

- *Settings → Actions → General → Workflow permissions*: enable
  **Allow GitHub Actions to create and approve pull requests**.
- Optional: PRs opened with the default token don't run other workflows. To get checks or
  auto-merge on them, add a fine-grained PAT as the `DATA_SYNC_TOKEN` secret (this repo only,
  Contents + Pull requests: read & write).
