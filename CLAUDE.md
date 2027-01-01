# Tesseract: notes for Claude Code

Tesseract is a reference manager: an Android WebView app (`app/`), the same app as a web page (`docs/app`, built from
the app's files) and an optional network on Supabase (`supabase/`). The README describes features, setup and the
server to-do list. Owner: Sourena Soheili-Nezhad (GitHub `sourena-s`).

## Deploying the server

Deployed by hand on 23 December 2026 (every migration through `20261214100000`; functions `tesseract` and `nightowl` on
23 December, `endorse` on 15 December).
Waiting to be deployed: nothing.
*Deploy the network* (`.github/workflows/network.yml`) still skips every step and shows success: the repository lacks
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` (secrets) and `SUPABASE_PROJECT_REF` (variable). Until the owner adds
them, deploy by hand (this computer is signed in and linked to the project):

1. `supabase migration list --remote` and compare with `supabase/migrations`. Without `--remote` (or `--linked`) the
   CLI looks at the local stack, not the server.
2. Read each pending migration, then `supabase db push --remote --include-all`. They redefine functions
   (`set_profile`, `person_row` and others) and must run in order. If one fails, stop and report it; do not edit a
   migration that is already on the server.
3. `supabase functions deploy tesseract --remote`, `supabase functions deploy nightowl --remote` (the same function,
   for older apps) and `supabase functions deploy endorse --no-verify-jwt --remote`. The CLI asks the owner before
   deploying to production.
4. Do not change the secret `KEYS_SECRET`: kept AI keys and activity notes would stop opening.
5. Tick the items in the README's *To do on the server*.

## Working rules (the owner's standing instructions)

- Commit and push without asking, unless there is a real question for the owner first.
- For app changes: branch, test, push, open a PR, merge it, wait for the *Build APK* run, then give the release link
  (`https://github.com/sourena-s/Tesseract/releases/latest`).
- The old names (Eagle, Nightowl) were renamed to Tesseract on 10 December 2026: package
  `io.github.sourena_s.tesseract`, function `tesseract`, variables `TESSERACT_SUPABASE_*`, `tesseract.db`, browser
  storage `tesseract`. What remains of the old names is there on purpose: the `nightowl` function (an alias for older
  apps), the fallbacks that read `NIGHTOWL_SUPABASE_*`, `nightowl.db`, `own_uri_eagle` and the old browser storage, the
  old library files and folders (`eagle-library.json`, `Download/Nightowl`, ...) that are still read, migrations
  already on the server, and the alias and passwords inside `app/tesseract.keystore`. Do not remove those fallbacks.
- Keywords and Concepts start with a capital letter. Text in the app is short and plain.
- Two versions, Simple and Advanced (meta `app_mode`, device only; `simple()` in the views, `ui.simple()` in
  `people.js`, `body.is-simple` in `app.css`). Advanced is everything. Simple only searches papers, keeps them in the
  Personal library and sends or shares them on the network, plus a search logic of its own (the Simple subtab:
  `S.isSimple`, `S.addSimpleFollow`, `S.simpleKeywords`, `S.setSimpleOn`). In Simple the Advanced subtabs are
  frozen ("Only available in advanced mode"); in Advanced the Simple subtab is last and editable, with an on/off switch:
  anything new that is about keywords, Concepts, the search logic, AI, the reading network or other people's
  libraries must be put away in Simple (never deleted), and a tour
  step shows there only with a `simple` text. Tests: no first-start question unless `openApp({ firstRun: true })`.

## Code map

- `app/src/main/assets/www/js`: all UI and logic (`views.js` screens, built from `app/src/main/views`, `people.js` network and profile, `dom.js`
  helpers and the tesseract drawing, `store.js` SQL, `cloud.js` server calls, `lookup.js` and `online.js` the lookup
  services: every OpenAlex address is built by `TESS.online.oaUrl`, which adds the key and email). JavaScript must be pure ASCII: run
  `python3 tools/ascii_js.py` (special characters as `\uXXXX`).
- The screens' code is kept in parts in `app/src/main/views/*.js` (navigation, shared, search, adding, reference,
  tools and reading network, AI, paper boxes, Public library, dates and colours, bulk edit, asking the AI for papers, Personal library, organise, theme
  and events, keeping, browser), joined in name order into `www/js/views.js` by `python3 tools/build_views.py`. Edit
  the parts, never `views.js` itself (the tests check it).
- After changing app files, run `python3 tools/build_web.py` to rebuild `docs/app` (the tests check it).
- Font sizes: only the scale in `app.css` (`var(--fs-xs)` 12px ... `var(--fs-xxl)` 24px; `--fs-input` 16px for fields).
- Activity notes (`app/src/main/views/06-suggestions.js`; the store's `track`, `usageRows`, the `usage` table): what is done
  with papers is noted through `track(kind, ref, extra)` (with every keyword an AI service offers for a paper, added or
  turned down) and, by the owner's decision, only kept, to be used only for suggesting keywords and search logic
  tailored to the member: show nothing of it, hint
  at nothing, and change or order nothing from it. The Suggestions screen in that part is put away (no menu; the tests
  open it through `TESS.views.openSuggestions`; threshold 200 papers). The notes are in the device's backup file (last in
  `fullBackup`'s text) but not in the account's library copy (`backupWithoutNotes`); `keepNotes` (the keeping part) sends
  them apart, once a day, to `save_notes`, where the server encrypts them with `KEYS_SECRET` (`kept_notes`).
  The switch is in the Account dialog (`people.js`, `.notes-switch`; without an account under Export and settings);
  `usage_off` is in the backup's settings, so off follows the account.
- Asking the AI for papers (a search starting with `/api`): the panel is `08-ask-library.js`, the requests are
  `TESS.tagger.findPapers` (batches, halving, waiting, the next service). PDFs are put into the request by the bridge
  (`aiPostFiles`), so they never pass through JavaScript; `pdfFullText` gives the text for services that take no PDF.
- Asking the AI about chosen papers: the window is `08-ask-papers.js` (opened by `view.askAbout` from the choosing bar), the request
  `TESS.tagger.askPapers`; it and `findPapers` share `readPapers`. The Public library's cards are choosable for this only.
- The filters of both libraries: `filterDrawer` in `08-filter-drawer.js` (over the papers, or docked in the left column of a wide
  screen, `placeChips`); there is no split screen any more. `openDrawer` is a step for Back (`depthNow` in the browser part).
- A preprint's published version: `offerPublished` (`08-published.js`) is called where a paper is opened, edited or added; the
  search is `TESS.records.findPublished`, the merge `S.intoPublished`. What was answered is in the setting `published_asks`.
- `supabase/migrations`: one new migration per server change; a changed SQL function is redefined in full there.
- `supabase/functions/tesseract` (and its alias `nightowl`), `_shared/core.mjs`: the server function.
- `web-tests/mock-bridge.js`: stands in for the Java layer and the server in browser tests. Keep it in step with
  server changes.

## Tests

```
npm test                                          # check its exit code, not only its output
node supabase/tests/functions.test.mjs
sh supabase/tests/run.sh                          # needs a local Postgres (PGHOST, PGPORT, PGUSER)
node web-tests/shared-library.test.js             # Playwright; also follow-requests, people-tab, chip-boxes, chip-windows, journal-filter, organise-parallel, organise-actions, ai-test, logic-all, swipe-panel, profile-feed, feed-states, reading-network, deep-scan, speed-safety, web-safety, developer-invite, devices, account-sync, account-switch, account-emails, export-profile, tour, feed-relogic, review-fixes, quiet-ai, share-search, aliases, keywords-file, organise-tidy, logic-build, carry-words, search-online, find-chips, concept-drop, repo-chips, kw-drop, tree, paper-links, profile-scan, simple-mode, simple-logic, invite-domains, stars, next-visit, suggestions, search-kw-sync, chip-logic, feed-logic, look, preprints, steady, bulk-edit, ask-library, published, ask-papers
```

The older browser tests (`ui`, `people`, `ribbon`, `tags` and others) already fail on main; see the README's *Later*.
