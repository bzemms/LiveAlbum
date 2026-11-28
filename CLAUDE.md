# LiveAlbum: instructions for Claude

A family photo album on a 3D globe, with a walkable 3D street for each place. Static Vite site
(deployed on Vercel), with Supabase for accounts and private albums. UI text is in Hebrew (RTL).

## The rule: every change goes through review, tests and the README, then gets merged

After every code change, before calling the work done, do all four, in this order:

1. **Code review.** Review the diff for bugs: run the `/code-review` skill on the change, or,
   where it isn't available, review the diff yourself line by line. Fix what it finds, or say
   why a finding doesn't apply.
2. **Tests.**
   - `npm test`: unit tests (Node's built-in runner, `tests/*.test.js`). Must pass.
   - `npm run build`: must build without errors.
   - `npm run test:smoke`: for any change to what the visitor sees or does (the globe, the street,
     panels, loading). Opens the app in a headless browser, goes down to the street, opens the
     character panel, walks and comes back. Look at the screenshots in `tests/screens/`.
   - Add or update a unit test for the logic you changed. For a bug fix, the test should fail on
     the old code and pass on the new one; check that it does.
   - Supabase access rules: `supabase/tests/rls_test.sql` (see `supabase/README.md`) when the
     schema or policies change.
3. **README.** Update `README.md` (in Hebrew) so it describes what the app does now: new
   features, changed behaviour, new commands or settings. Backend changes go in
   `supabase/README.md`.
4. **Merge.** Once 1–3 pass: commit, push the session's branch, and merge it into the default
   branch `claude/clever-bell-hrid04` (which Vercel deploys) and push that too. If the default
   branch moved on, merge it in first, resolve conflicts, and run the tests again before pushing.
   If any test fails, don't merge: report it instead.

In the final message, report each of the four: what the review found, the test results
(numbers, and anything that failed or was skipped), what changed in the README, and the merge
(the commit now on the default branch).

## Branches

- The default branch, which Vercel deploys, is `claude/clever-bell-hrid04`. There is no `main`.
- Work on the session's branch, and merge into the default branch as step 4 of the rule above.

## Layout

- `src/main.js`: globe, timeline, photo viewer, going down to the street.
- `src/street/street.js`: the 3D street scene (map, venue, photos, hall, camera, input, loop).
- `src/street/osm.js`, `tiles.js`: map data (OpenFreeMap vector tiles, Overpass fallback).
- `src/street/terrain.js`: elevation (AWS Terrarium tiles).
- `src/street/buildings.js`, `dressing.js`: building facades and roofs; roads, sidewalks, cars.
- `src/street/character.js`: the visitor's character and the customisation panel.
- `src/street/placetype.js`: what kind of place a spot is (city, beach, nature, event…).
- `src/cloud.js`, `supabase/`: accounts, albums, storage, sharing.
