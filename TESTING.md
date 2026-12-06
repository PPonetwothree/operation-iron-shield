# Testing Checklist

Tested on 2026-11-04 in Chromium (built-in browser) at 1366×850 desktop and 768×1024 tablet viewports, plus Node 24 headless runs (`tools/headless.js`).

**Legend:** ✅ verified · **B** = browser (UI clicks or page script) · **H** = headless harness

| # | Check | How verified | Result |
|---|---|---|---|
| 1 | Scenario starts correctly | B: fresh load starts at H+00, START active, initial variables match spec (90/65/75/100/80/85/55/90/60/20), escalation stage 2 | ✅ |
| 2 | Flowchart nodes are clickable | B: clicking a node selects it and opens its context panel (purpose, variables, situation, options, branches, history); keyboard Enter/Space also works | ✅ |
| 3 | Branches change based on decisions | B/H: *Request / Flag / Delay* take the NO loop (gaps → uncertainty → request → collect); *Accept* takes YES; *Return to intelligence* and *Hold posture* use alternative edges; objectives YES/NO follow adjudication; *Revise* loops to Objectives; *Terminate/Conclude* go to AAR | ✅ |
| 4 | Decisions update simulation variables | B/H: each option's `fx` is applied and logged with a reason; the variable *Why?* modal lists every change | ✅ |
| 5 | Red Cell introduces events | H: Red plans an action every period, its profile transitions are logged, perceived activity appears in the event feed, and an Unpredictable Red triggers unscheduled injects (seen in sample seed 2026, P5–P6) | ✅ |
| 6 | White Cell adjudicates outcomes | H: asserted that `base` equals the weighted sum of the five terms in every adjudication; rationale, coverage table, incident probabilities and disputes render in the White Cell | ✅ |
| 7 | Injects can be triggered | B: manual *Trigger now* (Injects and White Cell) creates a pending inject, the badge appears, the decision resolves it, and the outcome is shown; H: all six fire automatically on schedule | ✅ |
| 8 | Timeline advances correctly | B/H: 12 periods; the clock moves H+00 → H+72; *Advance one turn* completes the current period on standing orders; selecting a period shows its decisions, events and state changes | ✅ |
| 9 | Charts update dynamically | B: Analytics renders 8 Chart.js charts from the period history; the *Data* toggle shows tables; the offline SVG fallback is exercised in headless mode | ✅ |
| 10 | AAR generates automatically | B/H: concluding creates the AAR with sections A–I, objectives, scores and five lessons, and switches to the AAR view; an interim preview also works mid-game; Markdown export works | ✅ |
| 11 | localStorage preserves progress | B: played to period 3, reloaded the page, and the same turn and 31 decisions were restored | ✅ |
| 12 | Reset clears the simulation | B: *Reset → confirm* returned to H+00 with 0 decisions, the same seed, and storage overwritten (0 decisions stored) | ✅ |
| 13 | No decorative or non-functional buttons | B: every toolbar, nav, preset, stepper, toggle, inject, event, export/import, pause, advance, reset and new-simulation control was clicked; unavailable controls are disabled with an explanation | ✅ |
| 14 | No JavaScript console errors | B: console checked after a full scripted playthrough and after visiting all 11 views — no errors | ✅ |
| 15 | Works without a backend | No network calls except the optional Chart.js CDN script. The app is served as static files with no server logic; the single-file build works. `file://` compatibility is by design (no `fetch`, no ES modules, classic `defer` scripts), but the test browser could not open `file://` pages directly, so that path was not exercised end-to-end | ✅ (file:// by design) |

## Additional checks
| Check | Result |
|---|---|
| Full playthroughs to H+72 for 8 seeds and 4 commander styles (good, random, standing orders, early termination) | ✅ `node tools/headless.js test` |
| All variables stay within 0–100; every change has a reason | ✅ asserted |
| One history snapshot per adjudicated period | ✅ asserted |
| Seeded runs are reproducible (same seed and choices → same score) | ✅ asserted |
| Early termination ends after the current period and scores unplayed periods per the methodology | ✅ asserted |
| Pause blocks decisions and advance; resume restores them | ✅ B |
| Umpire reveal is logged and counted in the AAR | ✅ B |
| Session export and import round-trip (sample-simulation.json loads) | ✅ B |
| No horizontal page overflow at 1366 px or 768 px across all views | ✅ B (measured) |
| Score differentiation: good ≈ 80, arbitrary ≈ 70, standing orders ≈ 60–68, escalatory/low-effort ≈ 38–52 | ✅ H |

## Re-running the tests
```bash
node tools/headless.js test
```

For a manual smoke test, open `index.html` → Decision Flowchart → submit decisions through one period → check the Timeline, Analytics and White Cell → reload the page to confirm it resumes.
