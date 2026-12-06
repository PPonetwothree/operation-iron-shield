# Decision Engine & Scoring Model

This document explains how OPERATION IRON SHIELD turns decisions into outcomes. All of the numbers below are in `script.js`, and the configurable values are mirrored in `scenario.json`.

---

## 1. The decision cycle

One **turn** is one six-hour period, and there are twelve turns covering H+00 to H+72. Each turn walks through the flowchart:

```
Assess situation → Collect intelligence → Develop COP → Is intelligence sufficient?
   NO  → Identify gaps → Assess uncertainty → Request information → (back to Collect)
   YES → Threat environment → Opposing capabilities → Own force availability → Operational risk
→ Commander Decision Point (proceed | return to intelligence | hold posture)
→ Priorities → Allocation → Mission categories → Execution
→ Engine processes events & injects → White Cell adjudication → Update state → Evaluate
→ Objectives achieved?
   NO  → Reassess → Remaining resources → Constraints → Continue | Revise | Reallocate | Terminate
   YES → Strategic position → Force readiness → Next period | Conclude
→ After-Action Review → END
```

`Define Operational Objectives` runs in the first period, and again only if the commander chooses **Revise objectives**.

Node types:

| Type | Behaviour |
|---|---|
| `decision` | Options are shown with their immediate effects, time cost and notes. Each choice is scored for quality. |
| `info` | An acknowledgement only. These can be auto-acknowledged (toolbar toggle, on by default). |
| `action` | Start, Execute or Generate AAR. Not scored. |
| `gate` | The Engine node. It blocks until every pending inject has been decided. |

Every option defines:
- `fx(s)`: immediate, deterministic variable changes (previewed as chips).
- `time`: staff hours consumed.
- `q(s)`: a decision-quality score (0–100) and a reason. It is evaluated against **hidden ground truth** and the current state, and is revealed only after adjudication.
- `apply(s)`: state changes such as intent, priority, allocation or intelligence flags.
- `next` and `status`: the branch taken and the node's resulting state (completed or reassessment required).

### Standing orders ("Advance turn")
This completes the current period by repeating your previous choice at each node. Where there is no previous choice, or the previous choice was a loop, delay or termination, it uses a conservative default. Standing-order decisions take no staff time but score **10 points lower**, and any pending inject **expires** with its no-decision penalty.

---

## 2. Simulation variables

| Variable | Initial | Main drivers |
|---|---:|---|
| Blue operational readiness | 90 | −(committed multirole / 24) × 8 × posture factor; + reserve recovery (alert 0.25, held 0.6 per aircraft); posture (surge −3, maintain +5); + logistics (1.2 × available/4); −0.5 per overrun hour |
| Blue intelligence confidence | 65 | ISR tasking (+2 / +5 / +10), verification, flags; ageing −5 per period (−7 above 75) |
| Blue coordination | 75 | COP fusion, re-tasking friction (−3), comms disruption, Red EW, adjudicated outcome ±2 |
| Blue resource availability | 100 | −mission consumption; +1.8 per available logistics unit |
| Infrastructure protection | 80 | −0.25 × infrastructure coverage gap; +3 recovery when covered (+1 above 85); −10 per civilian incident |
| Blue force morale | 85 | (ME − 60)/6; surge fatigue −2; latency −2; incidents −4 |
| Red activity level | 55 | Red profile target (moves halfway each period); Blue delays +3; Blue effectiveness ≥ 70 → −3; coverage gaps → +3 |
| Red operational readiness | 90 | −6 × action intensity; +2 rest (+8 on stand-down) |
| Situational awareness | 60 | Assessment, fusion, surveillance coverage/25; decay −4 (−7 above 75) |
| Escalation level | 20 | Red action, intent, alert posture, incidents (+6 civil, +3 airspace), de-escalation (−2 calm, −1 effective measured defence, −10 diplomatic) |

Every change is recorded as `{period, time, variable, Δ, before, after, reason, source}`, and you can view the log with **Why?** on the dashboard.

---

## 3. Coverage and pressure

**Blue coverage** (0–100) in four areas is computed from the assets assigned to the *selected* mission categories:

```
airspace = (7·DCA + 2.5·QRA + 12·AWACS + tanker bonus + 1.5·alert reserve) × air × coord
airbase  = (6·QRA + 1·DCA + 1·alert reserve) × air × coord + 16·GBAD(base) × coord
infra    = 8·infra-CAP × air × coord + 18·GBAD(infra) × coord
surv     = (22·AWACS + 16·recce + 4·escort) × air × coord
air   = 0.6 + 0.4 × weather suitability / 100
coord = 0.7 + 0.004 × coordination
```

Multipliers then apply for intent (deterrence airspace ×1.10, restraint ×0.92), priority (prioritised area ×1.15, preservation all ×0.93, readiness all ×0.96), threat posture, reduced exposure (×0.93), injects, and correct anticipation of Red behaviour (×1.06).

**Red pressure** = the action's pressure vector × (0.55 + activity/100) × (0.6 + Red readiness/225).

**Gap** = max(0, pressure − coverage) for each area. **Gap score** = 0.35·airspace + 0.2·airbase + 0.3·infra + 0.15·surv.

---

## 4. Red Cell (hidden)

Each period begins with Red planning:

1. **Profile transition** (weighted probabilities, logged):
   - Red readiness < 45 → Cautious (60%)
   - Blue coverage < 50 or Blue readiness < 55 → Opportunistic (45%)
   - Escalation ≥ 55 with Red readiness ≥ 60 → Persistent (35%)
   - De-escalatory with escalation > 45 → Cautious (35%)
   - 8% random shift to Unpredictable, which reverts after 2 or more periods
   - A genuine diplomatic de-escalation can shift Red to De-escalatory (75%)
2. **Activity** moves halfway to the profile target: Cautious 40, Opportunistic 55 + gap bonus, Persistent 68, De-escalatory 25, Unpredictable random 20–80.
3. **Action** is drawn from the profile's weighted table. An Opportunistic Red adds weight to the action that exploits Blue's weakest area last period. It finds the right area only as often as its intelligence confidence allows; otherwise it picks at random. Red stands down when its resources fall below 35.

Actions are abstract: boundary probing, activity surge, electronic interference, UAV reconnaissance, pressure toward the infrastructure region, stand-down, and ambiguous or deceptive movements.

---

## 5. Fog of war

Collection rolls three probabilities:

```
P(detect)        = 0.30 + 0.004·SA + 0.002·surveillance coverage + bonus      (0.10–0.95)
P(misclassify)   = (100 − intel)/220 − 0.5·bonus (+0.15 if deceptive)          (0.03–0.55)
P(timely)        = 0.45 + intel/200 + bonus                                    (0.30–0.97)
```

The bonus comes from the collection option (0, 0.1 or 0.2) and from additional requests (0.2–0.3, plus 0.1 if the prioritised gap is the right one). The picture is **accurate** only if Red's action is detected, correctly classified and reported on time. Late reports arrive in the next period. Deceptive actions may produce an extra false report. Blue's estimate of Red activity carries an error band of ±(100 − SA)/4, which widens when the picture is wrong and is biased toward the misreported action.

Accuracy is never shown to Blue during play. It affects the quality of the intelligence assessment decision and the adjudication: if Blue accepts an inaccurate picture, the intelligence term is multiplied by 0.6.

---

## 6. White Cell adjudication

```
Mission Effectiveness = (DQ × 0.30) + (RR × 0.25) + (IC × 0.20) + (CO × 0.15) + (ES × 0.10)
                        + coverage modifier + latency modifier + variance
```

| Term | Definition |
|---|---|
| DQ – Decision quality | Mean quality of all scored decisions this period, including injects |
| RR – Resource readiness | 0.6 × readiness + 0.4 × resources |
| IC – Intelligence confidence | Intel confidence; × 0.6 if an inaccurate picture was accepted |
| CO – Coordination | Coordination |
| ES – Environmental suitability | Weather: clear 92, scattered 80, haze 62, storm 42 |
| Coverage modifier | −1.0 × gap score, or +3 when there are no gaps |
| Latency modifier | −2 per staff hour beyond 6 |
| Variance | (U₁ + U₂ − 1) × (4 + (100 − IC)/8); lower confidence gives wider outcomes |

Area effectiveness = ME + 0.4 × (coverage − pressure).

**Incidents (weighted probabilities):**
- Civilian infrastructure disruption: P = 1.2 × infra gap/100 (+0.08 if ME < 45), × 0.6 with a held reserve of 3 or more.
- Unintercepted airspace incursion: P = airspace gap/90, × 0.7 with a held reserve.

**Disputes:** Blue may dispute an adjudication, which costs 1 staff hour. If the variance was below −3 (outside tolerance), the White Cell resets it to 0 and recalculates. Otherwise the ruling stands. Disputes and their results are logged.

**Period objectives achieved** = ME ≥ 60 with no civilian infrastructure incident. This decides the YES/NO branch.

ME bands: ≥ 75 Decisive · ≥ 60 Effective · ≥ 45 Partially effective · < 45 Ineffective.

---

## 7. Injects

Six scripted injects (INJECT 01–06) fire at H+06, H+18, H+24, H+36, H+42 and H+54 when automatic injects are on. The White Cell can trigger any of them at any time, and an Unpredictable Red occasionally triggers extra intelligence-discrepancy or unidentified-aircraft injects. Each inject has:

- description, time, reliability (%) and operational significance;
- a hidden ground truth drawn from weighted probabilities (INJECT 06's truth depends on Red's actual profile);
- options with immediate effects, staff-time cost, a quality score by truth, and outcome effects by truth;
- a no-decision penalty that applies if the inject expires at the end of the period.

Six random events (weather front, AWACS fault, partner intelligence, maintenance backlog, civil air-traffic surge, logistics convoy) occur with 30% probability each period and can also be triggered manually.

---

## 8. Scoring model (After-Action Review)

| Component | Weight | Formula |
|---|---:|---|
| Decision-making | 0.20 | Mean White Cell quality of all scored decisions |
| Intelligence management | 0.15 | 60 × judgement accuracy + 20 × gap-resolution rate + 0.2 × final intel confidence |
| Resource management | 0.15 | 40 × share of periods with reserve ≥ 3 + 0.3 × final resources + 30 × share of periods with gap score < 6 |
| Mission effectiveness | 0.20 | Mean ME; if ended early, each unplayed period counts 55 if escalation stage ≤ 2, otherwise 0 |
| Civilian protection | 0.15 | 0.6 × final infrastructure + 0.25 × (100 − 25 per civilian incident) + 0.15 × (100 − 34 per constraint breach) |
| Escalation management | 0.15 | 100 − 0.45 × peak − 0.45 × final escalation + 9, +10 if de-escalation was recommended |

**Composite** = weighted sum, out of 100. Grades: ≥ 85 Outstanding · ≥ 72 Proficient · ≥ 60 Competent · ≥ 45 Developing · < 45 Unsatisfactory.

### Scenario objectives
| ID | Objective | Criterion |
|---|---|---|
| O1 | Protect sovereign airspace | Mean airspace effectiveness ≥ 60 |
| O2 | Maintain airbase availability | Final readiness ≥ 60 |
| O3 | Safeguard civilian infrastructure | Final infrastructure ≥ 70 and no civilian incident |
| O4 | Control escalation | Final stage ≤ 3 and peak ≤ 4 |
| O5 | Preserve sustainability | Final resources ≥ 35 |
| O6 | Sustain defence through the crisis | Reach H+72, or conclude early at stage ≤ 2 |

### Calibration (headless runs)
| Commander style | Typical composite |
|---|---:|
| Deliberate, state-aware heuristic commander | 79–83 |
| Varied / arbitrary choices | 69–74 |
| Standing orders only after period 1 | 60–68 |
| Escalatory, low-effort choices | 38–52 |

Run `node tools/headless.js test` to reproduce these figures.
