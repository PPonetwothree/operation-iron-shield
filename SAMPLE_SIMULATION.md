# Sample Completed Simulation — Seed 2026

`sample-simulation.json` is a complete 12-period session played by the deliberate heuristic commander in `tools/headless.js`. To explore it in the app, open **White Cell → Import session JSON** and select the file. The flowchart, timeline, analytics, umpire view and AAR then reflect this run. `SAMPLE_AAR.md` is its exported After-Action Review.

Regenerate it with:

```bash
node tools/headless.js sample 2026
```

## Result
**Composite 83.2 / 100 (Proficient).** Five of six objectives were achieved; O5 (sustainability) was missed with resources at 30. Average mission effectiveness was 80.9. Escalation peaked at stage 3 and ended at stage 2. There were no civilian incidents and no constraint breaches. All 18 intelligence judgements were correct, and Red's profile was anticipated correctly in 7 of 12 periods.

| Component | Score |
|---|---:|
| Decision-making | 74.3 |
| Intelligence management | 86.6 |
| Resource management | 78.9 |
| Mission effectiveness | 80.9 |
| Civilian protection | 94.0 |
| Escalation management | 87.9 |

## Period by period
Red truth is shown from the umpire view (hidden from Blue during play). ME is mission effectiveness and DQ is decision quality.

| Period | Red profile (truth) | Red action (truth) | Blue key decisions | Injects | ME | Readiness / Resources / Escalation |
|---|---|---|---|---|---:|---|
| P1 H+00–06 | Opportunistic | UAV reconnaissance | Balanced intent; accept intel; threat moderate; Red assessed Opportunistic ✓; airspace priority; defensive reserves | — | 83.9 | 89 / 95 / 21 |
| P2 H+06–12 | Opportunistic | Activity surge | Same posture | INJ01 Intelligence Discrepancy → *Verify* (imagery report was right) | 69.2 | 85 / 80 / 27 |
| P3 H+12–18 | Unpredictable | Activity surge | Threat high ✓; Red assessed Persistent ✗ | — | 79.7 | 79 / 69 / 35 |
| P4 H+18–24 | Unpredictable | Boundary probing | Accept intel; threat moderate; airspace priority retained | INJ02 Communication Disruption → *Contingency procedures* (deliberate interference) | 76.3 | 75 / 62 / 37 |
| P5 H+24–30 | Unpredictable | Activity surge | Threat moderate ✗ | INJ03 Unidentified aircraft → *Identify* (Red probe); unscheduled INJ01 → *Verify* | 81.2 | 71 / 52 / 42 |
| P6 H+30–36 | Unpredictable | Electronic interference | Threat low ✗ | Unscheduled INJ03 → *Identify* (civil aircraft — positive ID avoided escalation) | 79.4 | 69 / 45 / 40 |
| P7 H+36–42 | Unpredictable | Boundary probing | Resources < 45 → force-preservation priority and contingency (held) reserve | INJ04 Logistics Constraint → *Reprioritise* | 81.3 | 74 / 38 / 39 |
| P8 H+42–48 | Opportunistic | Boundary probing | Reduced operational exposure added (resources < 40) | INJ05 Civilian Infrastructure Alert → *Coordinate with civil authorities* (genuine incident; impact limited) | 88.5 | 79 / 36 / 38 |
| P9 H+48–54 | Opportunistic | Electronic interference | Preservation posture held; readiness recovers through the held reserve | — | 77.5 | 85 / 36 / 38 |
| P10 H+54–60 | Opportunistic | Boundary probing | — | INJ06 Diplomatic Intervention → *Recommend de-escalation* (Red sought to exploit the pause) | 84.6 | 95 / 36 / 28 |
| P11 H+60–66 | Opportunistic | UAV reconnaissance | — | — | 87.0 | 100 / 36 / 27 |
| P12 H+66–72 | Opportunistic | Deceptive movements | Conclude operation | — | 81.8 | 99 / 30 / 26 |

## What the run illustrates
- **Verification pays.** Both intelligence discrepancies were verified. The first time, the *lower-rated* imagery report proved correct, so accepting the higher-rated report would have scored 35 instead of 80.
- **Positive identification protects civilians.** The second unidentified track was a civil aircraft. Escalating without identification would have recorded a constraint breach and raised escalation.
- **Unpredictable Red is hard to read.** During the four Unpredictable periods, Blue's profile and threat calls were frequently wrong. This is where most of the decision-quality loss occurred.
- **Sustainment is the binding constraint.** An airspace priority with a large alert reserve, plus inject costs, drew resources from 100 to 36 by H+48. Switching to force preservation, a held reserve and reduced exposure stabilised them and lifted readiness back to 99, but resources finished at 30, just short of the O5 threshold of 35.
- **De-escalation still helped when Red was opportunistic.** Recommending de-escalation cut escalation by 10 points even though Red exploited the pause (−5 infrastructure, +8 Red activity). The trade-off is visible in the timeline.
- **Latency was the most frequent penalty.** The cycle overran six staff hours in 9 of 12 periods (17.6 h in total), mostly because of inject handling and verification. The AAR identifies this as the top lesson.
