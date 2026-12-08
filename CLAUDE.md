# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A browser-only research tool that re-implements the PLS-SEM algorithms of SmartPLS 4 so results can be computed, inspected and compared from a CSV/Excel survey file. It is used for research, not commercial purposes. Describe it as a research re-implementation of SmartPLS algorithms, not as a "clone" or "copy". UI text, comments, docs and commit-facing explanations to the user are in Vietnamese.

Correctness against SmartPLS is the main goal. Before changing any calculation, read:
- `docs/SMARTPLS-FORMULAS.md` — formula reference for every SmartPLS algorithm, with sources tagged [Doc] (smartpls.com), [Primer] (Hair et al., 3rd ed.) or [Lit] (original papers, not verified against SmartPLS output).
- `docs/SMARTPLS4-AUDIT.md` — what the app already matches, deliberate deviations, and what is unsupported.
- `docs/LUAT-DONG-ANH-HUONG.md`, `docs/VI-DU-DONG-ANH-HUONG.md` — formula audit results and the per-row influence rules with worked examples.

Nothing has been checked against an actual SmartPLS export on the same data; say so when reporting a match.

## Commands

No build step, no package.json, no dependencies to install.

```bash
node --test tests/numerics.test.js                                   # all tests
node --test --test-name-pattern="moderation" tests/numerics.test.js  # one test by name
python3 -m http.server 8765                                          # serve for the browser (config in .claude/launch.json)
```

The page also works opened directly from disk (`index.html`). Reading `.xlsx` needs SheetJS from a CDN (or `assets/lib/xlsx.full.min.js`); CSV and Excel export work offline. After editing a script, browsers may keep the old file: reload bypassing the cache.

## Architecture

**No modules.** Every file is an IIFE that attaches to the global `window.PTSL` namespace; `index.html` loads them with plain `<script>` tags in dependency order (core → data → model → analysis → ui → export → `app.js`). ES modules are avoided because browsers block them on `file://`. A new file must be added to `index.html` in the right position. `src/core/namespace.js` loads first and defines `P.state` (all app state) and `P.util` (`$`, `esc`, `toast`, number formatting, `C(v, cls)` table-cell helper).

**Files that run in Node too.** `core/stats.js`, `core/distributions.js`, `analysis/bootstrap.js` and `analysis/rowcheck.js` export via `module.exports` when available, so the tests `require` them directly; `data/csv-parser.js` is loaded in tests through `vm`. Keep these four free of DOM access.

**Two PLS engines that must agree.**
- `stats.plsAlgorithm(data, blocks, paths, opts)` works on raw columns and returns the full result (scores, loadings, weights, quality, HTMT, VIF, structural with β/R²/f²). Used for the main run, row check and leave-one-out.
- `bootstrap.plsCorr(R, blocks, paths, opts)` works on the indicator correlation matrix only and is used for every bootstrap resample and jackknife sample because it is much faster.
Tests assert both give identical loadings, weights, β and R² (1e-8). Any change to the algorithm, HTMT or moderation must be made in both places.

**Model representation.** `blocks: [{ name, items }]`, `paths: [[from, to]]`, and `mods: [[M, X, Y]]` (M moderates X → Y). The text syntax is parsed by `model/model-parser.js` (`P.parseStructure`, `P.splitPathLine`): `A: A1, A2`, `A, B -> C`, `M * X -> Y`. Moderation automatically adds X → Y and M → Y (as SmartPLS 4 does). `P.readModel()` returns `{ blocks, paths, mods, plsOpts }` with `plsOpts.mods` carried into both engines. The canvas (`model/canvas.js`) has no model of its own: it reads and writes the two textareas `#model` and `#paths` through hooks passed in `P.canvas.init(...)` from `app.js`.

**Moderation (two-stage).** Stage 1 is the main-effects model (measurement results come from here). Stage 2 re-regresses only the moderated dependent constructs on their predictors plus the unstandardized product of stage-1 scores (`stats.modRegression`, `bootstrap.applyMods`). Interaction terms are keyed `"M x X → Y"` and live in `structural[j].interactions`.

**Result flow.** `P.compute()` (`analysis/fit.js`) runs PLS and stores `state.result` plus `state.sig = P.currentSig()` (a signature of model text, options and excluded rows). Any cached result (`state.boot`, `state.scan`) is valid only while its `sig` equals the current one (`P.isStale()`, `P.bootFresh()`). `analysis/tables.js` builds `state.tables` as `{ key, title, sections: [{ title, head, rows, note }] }`; `ui/measures.js` renders sections and the measure buttons (`P.MEASURES`); Excel export and copy-to-clipboard consume the same section objects. Bootstrap tables are built separately in `ui/bootstrap-view.js` (`P.bootTables`, grouped by `views`).

**Bootstrap.** `bootstrap.run` resamples rows with a seeded RNG (`mulberry32`), keeps per-sample row counts, runs a full leave-one-out jackknife (needed for BCa acceleration and for `influence()`), and summarizes with `summarize()`. Defaults follow SmartPLS 4: 10,000 samples, percentile CI, two-tailed, α = 0.05, fixed seed, no sign changes (`opts.signChange = 'construct'` is optional). HTMT bounds follow the general test options. p-values use Student t with df = B − 1 (unverified against SmartPLS).

**Row check.** Two rule layers: quality rules (straight-lining, within-scale inconsistency, Mahalanobis D², missing share) in `analysis/rowcheck.js` may justify excluding a response; influence measures (leave-one-out changes, bootstrap `influence()`) are for inspection only. The UI and docs deliberately say not to exclude rows just because they weaken results — keep that framing.

**Row identity.** `state.rows` holds all file rows; `state.excluded` holds excluded indices; `P.buildData` returns `rowIds` mapping analysis rows back to file rows. The Excel row number shown to users is `rowId + 2` (row 1 is the header).

## Conventions

- Match SmartPLS 4 defaults and terminology (Original sample (O), Sample mean (M), STDEV, T statistics, P values). When a SmartPLS detail is unpublished, pick a reasonable choice, document it in `docs/SMARTPLS4-AUDIT.md`, and state it to the user as unverified.
- Each new formula or engine change gets a test in `tests/numerics.test.js`, preferably against an independent calculation (hand-solved normal equations, a Primer example, or the other engine).
- Sample datasets at the repo root (`du_lieu_mau.csv`, `du_lieu_thu_nghiem.csv`, `data_test.csv`, `data_test_kho.csv`) are the test fixtures; construct prefixes are TC, CL, HL, TT, DSD, NTR, RR, YD.
