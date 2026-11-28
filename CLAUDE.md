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
     character panel, walks and comes back, on a desktop screen and on iPhone screens.
   - **Always check how it looks on iPhone screens.** The smoke test runs every step on an iPhone SE
     (375×667), iPhone 15 Pro (393×659), iPhone 15 Pro Max (430×739) and an iPhone held sideways
     (734×343), with Safari's visible area, touch and the joystick, and fails if anything scrolls
     sideways, leaves the screen or overlaps another control. Passing is not enough: open the
     iPhone screenshots in `tests/screens/` (`iphone-*-*.png`) and look at them, and fix anything
     cramped, cut off or hard to tap. New screens or panels go into the smoke test's steps and
     layout checks. It runs in Chromium, so say so when something may behave differently in
     Safari itself (for example the address bar, safe areas or video).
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
(numbers, anything that failed or was skipped, and what the iPhone screenshots showed), what changed in the README, and the merge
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
- `src/street/layout.js`: phone vs. computer layout queries, shared by the CSS and the code.
- `tests/`: unit tests (`*.test.js`) and the browser smoke test (`smoke.mjs`, desktop and iPhones).
- `src/cloud.js`, `supabase/`: accounts, albums, storage, sharing.
