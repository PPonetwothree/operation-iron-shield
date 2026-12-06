# OPERATION IRON SHIELD — Air Warfare Wargaming Decision-Making Simulator

A browser-based, turn-based wargame in which **you are the Blue Force air commander** in a fictional 72-hour airspace security crisis between State A (Blue) and State B (Red). It is built for educational wargaming, decision-making training, operational-research teaching and academic demonstration.

The core of the simulator is an **interactive decision flowchart**. Each six-hour period is one full decision cycle: intelligence → common operational picture → threat and risk assessment → commander's decision → priorities and allocation → execution → White Cell adjudication → evaluation → continue, revise or terminate. Every decision changes the simulation state, and every outcome comes with an explained rationale.

> All locations, forces, capabilities and events are fictional and abstract. The simulation models decision-making under uncertainty at a strategic level. It contains no real-world targeting, tactics or operational data.

---

## Running it

| Option | How |
|---|---|
| **Open directly** | Double-click `index.html`. No server, build step, API key or backend is needed. |
| **Single file** | Open `iron-shield-standalone.html`, which has the CSS and JS inlined. |
| **Local server (optional)** | `python -m http.server 8765` in this folder, then open http://localhost:8765 |

Chart.js is loaded from the jsDelivr CDN for the analytics charts. **When you are offline the app still works fully**: the charts fall back to built-in SVG renderings, and every chart has a *Data* table.

Progress is saved automatically to `localStorage` in your browser. **Reset** restarts the same scenario (same seed). **New simulation** lets you choose a new seed, the initial Red profile and the inject settings.

### Requirements
Any current desktop or tablet browser (Chrome, Edge, Firefox or Safari). Node.js is needed only for the optional tooling below.

---

## Project files

| File | Purpose |
|---|---|
| `index.html` | Application shell |
| `styles.css` | Command-and-control interface styling (dark navy, slate, Blue/Red/White cell colours) |
| `script.js` | The complete simulation: scenario config, Red Cell engine, fog of war, flowchart, decision logic, adjudication, injects, analytics and AAR |
| `iron-shield-standalone.html` | Single-file build (generated) |
| `scenario.json` | Scenario configuration: inventories, variables, weights, objectives, Red profiles and actions, injects, events and scoring (generated from the embedded config) |
| `sample-simulation.json` | A complete 12-period session. Load it from **White Cell → Import session JSON** |
| `SAMPLE_AAR.md` | The After-Action Review produced by that sample session |
| `SAMPLE_SIMULATION.md` | Period-by-period narrative of the sample session |
| `DECISION_ENGINE.md` | How the decision engine, Red Cell, fog of war, adjudication and scoring work |
| `TESTING.md` | Testing checklist with results |
| `tools/headless.js` | Headless test harness. It also regenerates the sample and scenario.json |
| `tools/build-standalone.js` | Rebuilds the single-file version |

```bash
node tools/headless.js test
```
```bash
node tools/headless.js sample 2026
```
```bash
node tools/headless.js scenario
```
```bash
node tools/build-standalone.js
```

> `scenario.json` documents the configuration embedded at the top of `script.js` (section 1). The app reads the embedded copy so that it can run from `file://`, where browsers block `fetch()`. To change the scenario, edit `SCENARIO` in `script.js` and then regenerate the JSON.

---

## How to play

1. **Command Dashboard**: the situation, all ten variables (click **Why?** on any variable for its full change log), the escalation ladder, objectives and the event feed.
2. **Decision Flowchart**: the central feature. Drag to pan, scroll to zoom, and click any node to open its panel, which shows the purpose, relevant variables, the situation, the available decisions with their immediate consequences and time cost, the branches and the node's history. Submit the decision for the **active** node, and the flow advances and highlights the path taken.
   - Node states: **Pending** (grey), **Active** (blue), **Completed** (green), **Failed** (red), **Reassessment required** (amber).
   - Toolbar: zoom in and out, fit to screen, reset view, highlight completed path, decision history, alternative branches, and auto-acknowledge for information-only nodes.
3. **Intelligence**: the abstract COP map, the reports feed (with reliability, delays and flags), intelligence gaps, uncertainty and the Red estimate.
4. **Mission Management**: build a draft allocation with steppers or presets and choose the mission categories. You see coverage against *estimated* Red pressure and a sustainment forecast. Commit the draft at the *Allocate Available Resources* node.
5. **Blue Cell**: the active decision card, the five commander decision cards (intelligence assessment, priorities, allocation, risk, continuation), pending injects and recent decisions.
6. **Red Cell**: the five behaviour profiles and Blue's perceived picture. A logged **umpire reveal** shows ground truth (this breaks the fog of war and is recorded in the AAR).
7. **White Cell**: the transparent adjudication and its rationale, pause/resume, advance turn, manual injects, predefined events, weather and Red-profile overrides, variable adjustments, review of decisions and disputes, and session import/export.
8. **Event Injects**: the six injects, triggered automatically or manually, with their decisions and outcomes.
9. **Timeline**: the twelve six-hour periods with effectiveness, decisions, injects, resource and readiness changes; select a period to review it. **Advance one turn** completes the current period using *standing orders*.
10. **Analytics**: eight charts plus summary statistics, each with an underlying data table.
11. **After-Action Review**: generated automatically at the end, with sections A–I, objective results, a transparent scoring methodology and a Markdown export. An interim preview is available at any time.

### Time pressure
Each period gives you **six staff hours**. Every decision costs time (shown on each option). If you exceed six hours, the White Cell applies a **latency penalty** (−2 effectiveness per hour over) and Red gains the initiative.

### Constraints
Civilian safety and lawful command authority are explicit constraints. Escalatory responses taken without positive identification, or beyond defensive posture without referral to the national command authority, are recorded as **constraint breaches** and reduce the civilian protection score.

---

## Design principles
- **No decision is automatically optimal.** Decision quality depends on hidden ground truth and on the current state. For example, requesting more intelligence is wise when the picture is wrong and wasteful when it is right.
- **Fog of war.** Blue sees estimates with error bands. Reports can be missed, misclassified, deceptive or delayed by a period.
- **Transparency.** Every variable change is logged with its reason and source, every adjudication shows its formula and modifiers, and the AAR documents how each score is calculated.
- **Escalation never rises automatically.** It moves only in response to Red actions, Blue intent and posture, incidents, civilian-safety events, communication failures and diplomatic initiatives, and there is an explicit de-escalation pathway.
