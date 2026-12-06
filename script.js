/* =========================================================================
   OPERATION IRON SHIELD — Air Warfare Wargaming Decision-Making Simulator
   Educational, fictional and abstract. Vanilla JavaScript, no backend.

   Module layout (single file, sectioned):
     1. Scenario configuration (mirrored in scenario.json)
     2. Utilities & seeded RNG
     3. State management & persistence
     4. Derived calculations (availability, coverage, pressure, consumption)
     5. Red Cell behaviour engine
     6. Intelligence & fog of war
     7. Flowchart geometry
     8. Decision definitions (per flowchart node)
     9. Decision processing & navigation
    10. Turn engine (execution, adjudication, state update)
    11. Inject & event engine
    12. Standing-orders turn advance
    13. After-Action Review generator
    14. UI rendering (shell, views, flowchart, charts, modals)
    15. Event handling & initialisation
   ========================================================================= */
(function () {
'use strict';

/* =========================================================================
   1. SCENARIO CONFIGURATION
   ========================================================================= */
const SCENARIO = {
  id: 'operation-iron-shield',
  name: 'OPERATION IRON SHIELD',
  version: '1.0.0',
  classification: 'UNCLASSIFIED // FICTIONAL TRAINING SCENARIO',
  description: 'Two fictional neighbouring countries, State A (Blue) and State B (Red), are experiencing escalating geopolitical tensions over the disputed Varn Highlands. An airspace security crisis has developed. Blue Force must protect its sovereign airspace, keep its airbases operationally available and safeguard critical civilian infrastructure across a 72-hour crisis window while keeping escalation under control.',
  durationHours: 72,
  turnHours: 6,
  turns: 12,
  clockStart: { day: 1, hour: 6 },
  constraints: [
    'Civilian safety: positive identification is required before any escalatory response; protection of civilians and civilian infrastructure takes precedence.',
    'Lawful command authority: any action beyond a defensive posture requires referral to the national command authority.',
    'Proportionality: Blue responses must be defensive and proportionate to the assessed threat.',
    'Abstraction: all forces, locations and capabilities are fictional game resources, not real-world specifications.'
  ],
  locations: {
    blueState: 'State A', redState: 'State B', disputed: 'Varn Highlands',
    blueBases: [
      { id: 'kestrel', name: 'Kestrel Air Base', x: 170, y: 110 },
      { id: 'harrow', name: 'Harrow Air Base', x: 120, y: 265 },
      { id: 'tamsin', name: 'Tamsin Air Base', x: 250, y: 205 }
    ],
    infrastructure: [
      { id: 'lumen', name: 'Lumen Grid Station', x: 255, y: 80 },
      { id: 'celdra', name: 'Port Celdra', x: 70, y: 330 },
      { id: 'arvel', name: 'Arvel Water Works', x: 245, y: 315 }
    ]
  },
  blueInventory: [
    { key: 'mr', label: 'Multirole aircraft', qty: 24 },
    { key: 'awacs', label: 'AWACS aircraft', qty: 2 },
    { key: 'tanker', label: 'Tanker aircraft', qty: 2 },
    { key: 'recce', label: 'Reconnaissance aircraft', qty: 2 },
    { key: 'gbad', label: 'Ground-based air defence units', qty: 4 },
    { key: 'log', label: 'Logistics support units', qty: 4 }
  ],
  redInventory: [
    { key: 'mr', label: 'Multirole aircraft', qty: 30 },
    { key: 'strike', label: 'Strike aircraft', qty: 12 },
    { key: 'aewc', label: 'AEW&C aircraft', qty: 1 },
    { key: 'ew', label: 'Electronic warfare support units', qty: 2 },
    { key: 'gbad', label: 'Ground-based air defence units', qty: 3 },
    { key: 'uav', label: 'Reconnaissance UAVs', qty: 6 }
  ],
  variables: {
    readiness:    { label: 'Blue operational readiness',   short: 'Readiness',       init: 90, polarity: 1,  side: 'blue',  drivers: 'Sortie-generation tempo, generation posture (surge / sustain / maintain), reserves, logistics availability and decision latency.' },
    intel:        { label: 'Blue intelligence confidence', short: 'Intel confidence', init: 65, polarity: 1,  side: 'blue',  drivers: 'ISR tasking, information ageing (−5 per period, −7 above 75), verification, flagged reports and intelligence injects.' },
    coord:        { label: 'Blue coordination',            short: 'Coordination',    init: 75, polarity: 1,  side: 'blue',  drivers: 'COP fusion, re-tasking friction, communications disruption, Red electronic interference and contingency procedures.' },
    resources:    { label: 'Blue resource availability',   short: 'Resources',       init: 100, polarity: 1, side: 'blue',  drivers: 'Mission consumption, ISR surges and logistics resupply (1.8 per available logistics unit per period).' },
    infra:        { label: 'Infrastructure protection',    short: 'Infrastructure',  init: 80, polarity: 1,  side: 'blue',  drivers: 'Infrastructure coverage versus Red pressure, civilian alerts and coordination with civil authorities.' },
    morale:       { label: 'Blue force morale',            short: 'Morale',          init: 85, polarity: 1,  side: 'blue',  drivers: 'Mission outcomes, surge fatigue, decision latency and unchallenged incidents.' },
    redActivity:  { label: 'Red activity level',           short: 'Red activity',    init: 55, polarity: -1, side: 'red',   drivers: 'Red behaviour profile, Blue deterrent effect, diplomatic initiatives and Blue decision delays.' },
    redReadiness: { label: 'Red operational readiness',    short: 'Red readiness',   init: 90, polarity: -1, side: 'red',   drivers: 'Red activity intensity and rest periods.' },
    sa:           { label: 'Situational awareness',        short: 'Situational aw.', init: 60, polarity: 1,  side: 'blue',  drivers: 'Assessment depth, COP fusion, surveillance coverage and decay (−4 per period, −7 above 75).' },
    escalation:   { label: 'Escalation level',             short: 'Escalation',      init: 20, polarity: -1, side: 'white', drivers: 'Red actions, Blue intent and posture, incidents, civilian safety events, communication failures and diplomatic initiatives.' }
  },
  adjudicationWeights: { decisionQuality: 0.30, resourceReadiness: 0.25, intelConfidence: 0.20, coordination: 0.15, environment: 0.10 },
  escalationStages: [
    { n: 1, name: 'Normal monitoring', min: 0 },
    { n: 2, name: 'Heightened vigilance', min: 17 },
    { n: 3, name: 'Airspace security crisis', min: 34 },
    { n: 4, name: 'Sustained military confrontation', min: 50 },
    { n: 5, name: 'Severe regional escalation', min: 67 },
    { n: 6, name: 'Strategic crisis', min: 84 }
  ],
  objectives: [
    { id: 'O1', title: 'Protect sovereign airspace', criterion: 'Average airspace-defence effectiveness ≥ 60 across executed periods' },
    { id: 'O2', title: 'Maintain airbase operational availability', criterion: 'Final Blue operational readiness ≥ 60' },
    { id: 'O3', title: 'Safeguard critical civilian infrastructure', criterion: 'Final infrastructure protection ≥ 70 and no civilian infrastructure incident' },
    { id: 'O4', title: 'Control escalation', criterion: 'Final escalation stage ≤ 3 and peak stage ≤ 4' },
    { id: 'O5', title: 'Preserve force sustainability', criterion: 'Final resource availability ≥ 35' },
    { id: 'O6', title: 'Sustain defence through the crisis window', criterion: 'Reach H+72, or conclude early with escalation at stage ≤ 2' }
  ],
  weather: [
    { id: 'clear', label: 'Clear', suit: 92, p: 0.42 },
    { id: 'scattered', label: 'Scattered cloud', suit: 80, p: 0.26 },
    { id: 'haze', label: 'Low cloud / haze', suit: 62, p: 0.20 },
    { id: 'storm', label: 'Storm front', suit: 42, p: 0.12 }
  ],
  missions: [
    { id: 'dca', label: 'Defensive counter-air patrol', assets: 'Multirole (DCA)', allocKeys: ['dca'] },
    { id: 'qra', label: 'Quick reaction alert', assets: 'Multirole (QRA)', allocKeys: ['qra'] },
    { id: 'infraCap', label: 'Infrastructure protection patrol', assets: 'Multirole (infrastructure)', allocKeys: ['infra'] },
    { id: 'aew', label: 'Airborne early-warning orbit', assets: 'AWACS', allocKeys: ['awacs'] },
    { id: 'isr', label: 'ISR collection', assets: 'Reconnaissance + escorts', allocKeys: ['recce', 'escort'] },
    { id: 'aar', label: 'Air-to-air refuelling support', assets: 'Tanker', allocKeys: ['tanker'] },
    { id: 'gbadBase', label: 'GBAD airbase defence posture', assets: 'GBAD (airbases)', allocKeys: ['gbadBase'] },
    { id: 'gbadInfra', label: 'GBAD infrastructure coverage', assets: 'GBAD (infrastructure)', allocKeys: ['gbadInfra'] }
  ],
  allocationPresets: {
    surveillance: { label: 'Surveillance-weighted', dca: 6, qra: 4, infra: 3, escort: 4, awacs: 2, tanker: 1, recce: 2, gbadBase: 2, gbadInfra: 2, reserveMode: 'alert' },
    reserves:     { label: 'Defensive reserves',    dca: 5, qra: 4, infra: 3, escort: 1, awacs: 1, tanker: 1, recce: 1, gbadBase: 2, gbadInfra: 2, reserveMode: 'alert' },
    airbase:      { label: 'Airbase protection',    dca: 5, qra: 8, infra: 2, escort: 1, awacs: 1, tanker: 1, recce: 1, gbadBase: 3, gbadInfra: 1, reserveMode: 'alert' },
    contingency:  { label: 'Contingency reserve',   dca: 4, qra: 3, infra: 2, escort: 1, awacs: 1, tanker: 1, recce: 1, gbadBase: 2, gbadInfra: 2, reserveMode: 'held' }
  },
  redProfiles: {
    'Cautious':      { desc: 'Prioritises force preservation; limited, low-risk activity.', objective: 'Preserve Red force while monitoring Blue responsiveness', activityTarget: 40, weights: { probe: 3, uavrecon: 3, standdown: 3, ew: 1, feint: 1 } },
    'Opportunistic': { desc: 'Responds to perceived Blue vulnerabilities.', objective: 'Exploit perceived gaps in Blue defensive coverage', activityTarget: 55, weights: { probe: 2, surge: 1, ew: 2, uavrecon: 2, infra: 2, feint: 1 } },
    'Persistent':    { desc: 'Maintains pressure over multiple periods.', objective: 'Sustain pressure on Blue force generation and endurance', activityTarget: 68, weights: { probe: 3, surge: 3, ew: 2, infra: 2 } },
    'De-escalatory': { desc: 'Reduces simulated activity.', objective: 'Signal restraint while preserving negotiating options', activityTarget: 25, weights: { standdown: 5, uavrecon: 2, probe: 1 } },
    'Unpredictable': { desc: 'Introduces uncertain events and ambiguity.', objective: 'Create ambiguity to degrade Blue decision-making', activityTarget: null, weights: { probe: 2, surge: 1, ew: 2, uavrecon: 1, infra: 1, standdown: 1, feint: 3 } }
  },
  redActions: {
    probe:     { label: 'Boundary probing activity', desc: 'Abstract patrol activity near the disputed boundary testing Blue responsiveness.', pressure: { airspace: 50, airbase: 15, infra: 10, surv: 20 }, intensity: 0.80, esc: 2 },
    surge:     { label: 'Large-scale air activity surge', desc: 'A broad increase in Red air activity across the region.', pressure: { airspace: 75, airbase: 40, infra: 35, surv: 30 }, intensity: 1.15, esc: 5 },
    ew:        { label: 'Electronic interference', desc: 'Abstract interference degrading Blue sensors and communications.', pressure: { airspace: 30, airbase: 15, infra: 10, surv: 65 }, intensity: 0.90, esc: 2, coordHit: 4 },
    uavrecon:  { label: 'UAV reconnaissance sweeps', desc: 'Red reconnaissance UAVs gather information on Blue posture.', pressure: { airspace: 30, airbase: 20, infra: 25, surv: 35 }, intensity: 0.60, esc: 1, confGain: 8 },
    infra:     { label: 'Pressure toward infrastructure region', desc: 'Activity concentrated toward the region containing Blue civilian infrastructure.', pressure: { airspace: 35, airbase: 10, infra: 70, surv: 20 }, intensity: 1.00, esc: 4 },
    standdown: { label: 'Reduced activity / stand-down', desc: 'Red reduces activity, possibly to rest forces or signal restraint.', pressure: { airspace: 10, airbase: 10, infra: 10, surv: 10 }, intensity: 0.25, esc: -3 },
    feint:     { label: 'Ambiguous / deceptive movements', desc: 'Movements intended to create ambiguity about Red intent.', pressure: { airspace: 45, airbase: 25, infra: 20, surv: 30 }, intensity: 0.70, esc: 1, deceptive: true }
  },
  injects: [
    {
      id: 'INJ01', code: 'INJECT 01', title: 'Intelligence Discrepancy', scheduledTurn: 1, reliability: 55, significance: 'High', intelEvent: true,
      description: 'Two intelligence reports on the disputed sector disagree. A signals summary (source rating B) indicates Red strike aircraft relocating toward forward airfields; an imagery report (source rating C) assesses the same airfields as hosting routine training.',
      truths: [{ id: 'sigint', p: 0.5, label: 'The signals report was correct (relocation underway)' }, { id: 'imagery', p: 0.5, label: 'The imagery report was correct (routine training)' }],
      options: [
        { id: 'accept', label: 'Accept the higher-rated (signals) assessment', desc: 'Act on the B-rated report without further verification.', time: 0.25, effects: { intel: 3 }, quality: { default: 60, byTruth: { sigint: 78, imagery: 35 } }, correctFor: ['sigint'],
          outcomes: { sigint: { effects: { sa: 4 }, note: 'The accepted report was accurate; Blue gained early warning.' }, imagery: { effects: { intel: -8, escalation: 2 }, note: 'The accepted report was wrong; Blue raised its alert posture unnecessarily and confidence fell when the error emerged.' } } },
        { id: 'verify', label: 'Verify — task collection to resolve the discrepancy', desc: 'Commit collection effort and time to establish which report is correct.', time: 2, effects: { resources: -3, intel: 6, sa: 3 }, quality: { default: 80 }, correctFor: ['sigint', 'imagery'], specials: ['gapResolved'],
          outcomes: { any: { note: 'Verification resolved the discrepancy at the cost of time and collection effort.' } } },
        { id: 'flag', label: 'Flag uncertainty and brief both assessments', desc: 'Present both assessments with explicit confidence levels; no commitment.', time: 0.5, effects: { intel: -3, coord: 3 }, quality: { default: 70 }, correctFor: ['sigint', 'imagery'],
          outcomes: { any: { note: 'The uncertainty was managed explicitly; planning used hedged assumptions.' } } }
      ],
      noDecision: { effects: { intel: -5, coord: -3 }, note: 'The discrepancy was never resolved and both reports circulated without guidance.' }
    },
    {
      id: 'INJ02', code: 'INJECT 02', title: 'Communication Disruption', scheduledTurn: 3, reliability: 85, significance: 'High',
      description: 'The primary command data link between the Air Operations Centre and two airbases becomes intermittent. The cause is undetermined (technical fault or deliberate interference).',
      truths: [{ id: 'technical', p: 0.6, label: 'Technical fault' }, { id: 'interference', p: 0.4, label: 'Deliberate interference' }],
      options: [
        { id: 'maintain', label: 'Maintain operations on the degraded network', desc: 'Accept degraded coordination to keep tempo.', time: 0, effects: { coord: -8 }, quality: { default: 50, byTruth: { interference: 35 } },
          outcomes: { interference: { effects: { coord: -6, escalation: 2 }, note: 'Interference persisted; coordination degraded further and misunderstandings raised tension.' }, technical: { note: 'The fault cleared after three hours; tempo was maintained at reduced coordination.' } } },
        { id: 'pause', label: 'Pause non-essential decisions until restored', desc: 'Wait for the network to recover before committing further decisions.', time: 3, effects: { coord: -2, readiness: -2 }, quality: { default: 58 },
          outcomes: { any: { note: 'The pause protected coordination but consumed decision time in this period.' } } },
        { id: 'contingency', label: 'Switch to contingency coordination procedures', desc: 'Move to pre-planned alternate communications and liaison procedures.', time: 1, effects: { coord: -3, resources: -2 }, quality: { default: 80 },
          outcomes: { any: { effects: { coord: 2 }, note: 'Contingency procedures restored coordination quickly.' } } }
      ],
      noDecision: { effects: { coord: -10, escalation: 2 }, note: 'No guidance was issued; units improvised and coordination collapsed temporarily.' }
    },
    {
      id: 'INJ03', code: 'INJECT 03', title: 'Unexpected Airspace Activity', scheduledTurn: 4, reliability: 45, significance: 'Critical',
      description: 'An unidentified aircraft is tracked entering a monitored region near the boundary. It is not responding on standard frequencies and its flight profile is ambiguous.',
      truths: [{ id: 'civil', p: 0.55, label: 'Civil aircraft with a radio/transponder fault' }, { id: 'uav', p: 0.30, label: 'Red reconnaissance UAV' }, { id: 'probe', p: 0.15, label: 'Red airspace probe' }],
      constraint: 'Civilian safety: positive identification is required before any escalatory response. Lawful authority: escalation beyond defensive posture requires the national command authority.',
      options: [
        { id: 'identify', label: 'Request identification (QRA to identify and shadow)', desc: 'Launch quick-reaction aircraft to positively identify and shadow the track.', time: 0.5, effects: { resources: -2, readiness: -1 }, quality: { default: 80, byTruth: { civil: 85, uav: 80, probe: 78 } },
          outcomes: { civil: { effects: { escalation: -1 }, note: 'Identified as a civil aircraft with a radio fault and escorted safely.' }, uav: { effects: { sa: 4, intel: 3 }, note: 'Identified as a Red reconnaissance UAV; its presence was documented.' }, probe: { effects: { escalation: 1, morale: 2 }, note: 'Identified as a Red probe, which withdrew after being shadowed.' } } },
        { id: 'monitor', label: 'Monitor with surveillance assets only', desc: 'Track the aircraft without launching assets.', time: 0, effects: {}, quality: { default: 55, byTruth: { civil: 70, uav: 55, probe: 35 } },
          outcomes: { probe: { effects: { escalation: 3, infra: -3, morale: -3 }, note: 'The probe went unchallenged and Red judged Blue unresponsive.' }, uav: { effects: {}, specials: ['redConf:8'], note: 'The UAV completed its collection unchallenged.' }, civil: { note: 'The civil aircraft regained contact and left the region.' } } },
        { id: 'escalate', label: 'Escalate to heightened defensive readiness', desc: 'Raise the defensive alert state across the sector.', time: 0.5, effects: { readiness: -3, escalation: 5 }, quality: { default: 50, byTruth: { civil: 30, uav: 50, probe: 65 } },
          outcomes: { civil: { effects: { escalation: 3 }, specials: ['breach'], note: 'Raising alert against an unidentified civil aircraft without identification risked civilian safety (constraint breach).' }, uav: { note: 'Heightened readiness deterred further UAV activity but raised tension.' }, probe: { effects: { morale: 2 }, note: 'Heightened readiness deterred the probe.' } } },
        { id: 'refer', label: 'Refer to the national command authority', desc: 'Refer the situation upward and await direction.', time: 1.5, effects: { coord: 2 }, quality: { default: 65, byTruth: { civil: 72, uav: 68, probe: 55 } },
          outcomes: { probe: { effects: { morale: -2 }, note: 'Referral was lawful but slow; the probe withdrew before direction arrived.' }, any: { note: 'The referral was handled within lawful authority.' } } }
      ],
      noDecision: { effects: { escalation: 3, morale: -3 }, specials: ['breach'], note: 'No decision was taken on an unidentified track — a failure of the identification constraint.' }
    },
    {
      id: 'INJ04', code: 'INJECT 04', title: 'Logistics Constraint', scheduledTurn: 6, reliability: 90, significance: 'Moderate',
      description: 'One tanker aircraft and one logistics support unit become unavailable for 12 hours due to a maintenance and supply-chain fault.',
      onTrigger: { unavail: { tanker: 1, log: 1 }, turns: 2 },
      truths: [{ id: 'fact', p: 1, label: 'Confirmed constraint' }],
      options: [
        { id: 'reprioritise', label: 'Reprioritise resources to sustain core missions', desc: 'Shift stocks and support to keep planned missions running.', time: 1, effects: { resources: -4, coord: 2 }, quality: { default: 72 } },
        { id: 'reduce', label: 'Reduce planned activity this period', desc: 'Accept reduced coverage to protect readiness and stocks.', time: 0.5, effects: { readiness: 3, morale: -2 }, specials: ['covAll:0.9'], quality: { default: 62 } }
      ],
      noDecision: { effects: { readiness: -4, resources: -3 }, note: 'Units absorbed the shortfall without direction, wasting effort.' }
    },
    {
      id: 'INJ05', code: 'INJECT 05', title: 'Civilian Infrastructure Alert', scheduledTurn: 7, reliability: 50, significance: 'Critical',
      description: 'Civil authorities at the Lumen Grid Station report a potential security incident and request support. Details are incomplete.',
      truths: [{ id: 'real', p: 0.45, label: 'A genuine security incident' }, { id: 'false', p: 0.55, label: 'A false alarm' }],
      constraint: 'Civilian safety takes precedence; coordinate with civil authorities, who retain primacy for civilian security incidents.',
      options: [
        { id: 'reassess', label: 'Reassess priorities toward infrastructure protection', desc: 'Shift coverage toward infrastructure this period.', time: 1, effects: { infra: 6, readiness: -2 }, specials: ['cov:infra:1.15'], quality: { default: 65, byTruth: { real: 80, false: 55 } } },
        { id: 'coordinate', label: 'Coordinate with civilian authorities', desc: 'Establish a joint assessment with the civil authorities.', time: 1, effects: { coord: 4, infra: 3 }, quality: { default: 80, byTruth: { real: 78, false: 82 } },
          outcomes: { real: { effects: { infra: -4 }, note: 'The joint response limited the impact of a genuine incident.' }, false: { note: 'The joint assessment quickly confirmed a false alarm.' } } },
        { id: 'both', label: 'Reassess priorities and coordinate with civil authorities', desc: 'Do both: shift coverage and coordinate jointly (most time-intensive).', time: 2, effects: { infra: 8, coord: 3, readiness: -2 }, specials: ['cov:infra:1.15'], quality: { default: 75, byTruth: { real: 88, false: 62 } } },
        { id: 'monitor', label: 'Monitor only', desc: 'Await further information before acting.', time: 0, effects: {}, quality: { default: 45, byTruth: { real: 25, false: 65 } },
          outcomes: { real: { effects: { infra: -12, escalation: 4 }, specials: ['civInc'], note: 'A genuine incident developed without support — a civilian infrastructure incident.' }, false: { note: 'The alert proved false.' } } }
      ],
      noDecision: { effects: { infra: -8, escalation: 2 }, specials: ['civInc'], note: 'The civil authorities received no response; the incident was handled late.' }
    },
    {
      id: 'INJ06', code: 'INJECT 06', title: 'Diplomatic Intervention', scheduledTurn: 9, reliability: 70, significance: 'High', truthMode: 'redProfile',
      description: 'A neutral third-party state proposes a 24-hour mutual reduction in air activity near the disputed region, mediated by an international organisation.',
      truths: [{ id: 'genuine', p: 0.65, label: 'Red reciprocates the initiative' }, { id: 'exploit', p: 0.35, label: 'Red seeks to exploit a Blue pause' }],
      truthByProfile: { 'Cautious': 0.75, 'Opportunistic': 0.4, 'Persistent': 0.45, 'De-escalatory': 0.92, 'Unpredictable': 0.55 },
      options: [
        { id: 'maintain', label: 'Maintain current posture', desc: 'Neither endorse nor reject; keep the current defensive posture.', time: 0, effects: { morale: 1 }, quality: { default: 60, byTruth: { genuine: 50, exploit: 75 } },
          outcomes: { genuine: { effects: { escalation: 2 }, note: 'A de-escalation opportunity was not taken up.' }, exploit: { note: 'The unchanged posture denied Red any opportunity.' } } },
        { id: 'reassess', label: 'Reassess objectives in light of the initiative', desc: 'Review objectives while keeping options open.', time: 1.5, effects: { coord: 2, escalation: -3 }, quality: { default: 70 } },
        { id: 'deescalate', label: 'Recommend de-escalation to the national authority', desc: 'Recommend acceptance of the mutual reduction.', time: 1, effects: { escalation: -10, readiness: 3 }, specials: ['deesc'], quality: { default: 75, byTruth: { genuine: 88, exploit: 50 } },
          outcomes: { genuine: { effects: { escalation: -5, redActivity: -10 }, specials: ['redShift:De-escalatory:0.75'], note: 'Red reciprocated; activity fell and tension eased.' }, exploit: { effects: { infra: -5, redActivity: 8 }, note: 'Red exploited the pause before returning to the initiative.' } } }
      ],
      noDecision: { effects: { escalation: 3 }, note: 'The diplomatic initiative lapsed without a Blue response.' }
    }
  ],
  randomEvents: [
    { id: 'wx', title: 'Weather front moves in', text: 'A storm front reduces environmental suitability for this period.', effects: {}, specials: ['weather:storm'], sev: 'amber' },
    { id: 'awacsFault', title: 'AWACS technical fault', text: 'One AWACS aircraft is unavailable for the next period.', effects: { sa: -3 }, specials: ['unavail:awacs:1:1'], sev: 'amber' },
    { id: 'allyIntel', title: 'Partner intelligence sharing', text: 'A partner nation shares a relevant assessment.', effects: { intel: 5, sa: 3 }, sev: 'green' },
    { id: 'maint', title: 'Maintenance backlog', text: 'Unscheduled maintenance reduces generation capacity.', effects: { readiness: -4 }, sev: 'amber' },
    { id: 'civAir', title: 'Civil air-traffic surge', text: 'Heavy civil traffic in a monitored corridor increases identification workload.', effects: { sa: -3, coord: -2 }, sev: 'amber' },
    { id: 'logArrive', title: 'Logistics convoy arrives', text: 'A resupply convoy arrives ahead of schedule.', effects: { resources: 5 }, sev: 'green' }
  ],
  intelGapPool: [
    { id: 'intent', text: 'Red strategic intent for the next 12 hours', links: ['probe', 'surge', 'standdown', 'feint'] },
    { id: 'strike', text: 'Readiness and disposition of Red strike aircraft', links: ['surge', 'infra'] },
    { id: 'ew', text: 'Status of Red electronic warfare support units', links: ['ew'] },
    { id: 'uav', text: 'Tasking of Red reconnaissance UAVs', links: ['uavrecon', 'infra'] },
    { id: 'aewc', text: 'Red AEW&C orbit status', links: ['surge', 'probe'] },
    { id: 'feint', text: 'Whether reported Red movements are deceptive', links: ['feint'] },
    { id: 'infraint', text: 'Red interest in the civilian infrastructure region', links: ['infra', 'uavrecon'] },
    { id: 'gbad', text: 'Red ground-based air defence posture', links: ['standdown', 'probe'] }
  ],
  scoring: {
    composite: { decision: 0.20, intel: 0.15, resource: 0.15, mission: 0.20, civil: 0.15, escalation: 0.15 },
    meBands: { decisive: 75, effective: 60, partial: 45 }
  }
};
const RA = SCENARIO.redActions;
const VAR_KEYS = Object.keys(SCENARIO.variables);
const RED_VARS = ['redActivity', 'redReadiness'];

/* =========================================================================
   2. UTILITIES & SEEDED RNG
   ========================================================================= */
const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;
const rnd0 = v => Math.round(v);
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(r1(v));
const deepCopy = o => JSON.parse(JSON.stringify(o));

let S = null; // simulation state

function rand() { // mulberry32 seeded PRNG stored in state for reproducibility
  S.rng = (S.rng + 0x6D2B79F5) | 0;
  let t = S.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pickWeighted(weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
  return entries[entries.length - 1][0];
}
function stageOf(e) {
  let st = SCENARIO.escalationStages[0];
  for (const s of SCENARIO.escalationStages) if (e >= s.min) st = s;
  return st;
}
function statusOf(k, v) {
  const meta = SCENARIO.variables[k];
  if (k === 'escalation') { const st = stageOf(v); return { label: 'Stage ' + st.n, cls: st.n <= 2 ? 'st-strong' : st.n === 3 ? 'st-degraded' : 'st-critical' }; }
  if (meta.polarity < 0) {
    if (v >= 70) return { label: 'High', cls: 'st-critical' };
    if (v >= 45) return { label: 'Elevated', cls: 'st-degraded' };
    if (v >= 25) return { label: 'Moderate', cls: 'st-adequate' };
    return { label: 'Low', cls: 'st-strong' };
  }
  if (v >= 75) return { label: 'Strong', cls: 'st-strong' };
  if (v >= 60) return { label: 'Adequate', cls: 'st-adequate' };
  if (v >= 45) return { label: 'Degraded', cls: 'st-degraded' };
  return { label: 'Critical', cls: 'st-critical' };
}
function barClass(k, v) {
  const c = statusOf(k, v).cls;
  return c === 'st-strong' ? 'green' : c === 'st-adequate' ? '' : c === 'st-degraded' ? 'amber' : 'red';
}
function periodLabel(t) { return `H+${String(t * 6).padStart(2, '0')}–H+${String(t * 6 + 6).padStart(2, '0')}`; }
function clockH() { return S.turn * 6 + Math.min(6, S.hoursUsed); }
function clockLabel(h = clockH()) {
  const abs = SCENARIO.clockStart.hour + h;
  const day = SCENARIO.clockStart.day + Math.floor(abs / 24);
  const hh = Math.floor(abs % 24), mm = Math.round((abs % 1) * 60);
  return `D${day} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function hLabel(h) { return 'H+' + String(Math.floor(h)).padStart(2, '0'); }

/* =========================================================================
   3. STATE MANAGEMENT & PERSISTENCE
   ========================================================================= */
const STORE_KEY = 'ironShield.session.v1';
const UI_KEY = 'ironShield.ui.v1';
const UI = { view: 'dashboard', sel: {}, flowSelected: null, vb: null, showAlt: true, highlight: false, showHistory: false, umpire: false, tlSel: null, chartData: {}, modal: null, aarPreview: null, rpOpen: false };

function freshCtx() {
  return {
    loops: 0, cmdReturn: false, gaps: [], focusGap: null,
    intel: { rolled: false, detected: false, misclass: false, timely: false, accurate: false, reported: null, bonus: 0, accepted: false, flagged: false },
    mods: { cov: { airspace: 1, airbase: 1, infra: 1, surv: 1 }, consMul: 1 },
    threatCat: null, profileCorrect: null, engine: null, adj: null, deltas: null, applied: false, objAchieved: null,
    allocChanged: false
  };
}
function allMissions(v = true) { return Object.fromEntries(SCENARIO.missions.map(m => [m.id, v])); }

function newState(opts = {}) {
  const seed = (opts.seed != null && opts.seed !== '') ? (parseInt(opts.seed, 10) | 0) : Math.floor(Math.random() * 1e9);
  const st = {
    v: 1, seed, rng: seed, createdAt: new Date().toISOString(),
    settings: { autoInjects: opts.autoInjects !== false, autoInfo: opts.autoInfo !== false, initialProfile: opts.profile || 'random' },
    status: 'running', paused: false, turn: 0, hoursUsed: 0,
    vars: Object.fromEntries(VAR_KEYS.map(k => [k, SCENARIO.variables[k].init])),
    perceived: { redActivity: 55, redReadiness: 85, band: 14, basis: 'Pre-crisis estimate' },
    intent: null, priority: null, posture: 'sustain', threatAssessed: null, profileAssessed: null,
    alloc: Object.assign({}, SCENARIO.allocationPresets.reserves), draftAlloc: null,
    missions: allMissions(true), draftMissions: allMissions(true), reallocFree: false,
    unavail: { mr: 0, awacs: 0, tanker: 0, recce: 0, gbad: 0, log: 0 }, restores: [],
    red: { profile: null, prevProfile: null, resources: 100, confidence: 60, objective: '', plan: null, history: [], profileLog: [], unpredictableTurns: 0 },
    weather: null, weatherOverride: null,
    nodes: {}, active: 'start', cyclePath: [], lastChoice: {},
    ctx: freshCtx(), reports: [], delayed: [],
    injects: [], fired: {},
    decisions: [], changes: [], events: [], adjudications: [], history: [], interventions: [],
    stats: { reassess: 0, intelCorrect: 0, intelTotal: 0, gapsOpened: 0, gapsResolved: 0, gapsUnresolved: 0, disputes: 0, umpireViews: 0, breaches: 0, civInc: 0, airInc: 0, deesc: 0, delays: 0, overruns: 0, overrunHours: 0, profileCorrect: 0, profileTotal: 0, threatCorrect: 0, threatTotal: 0, reserveTurns: 0, efficientTurns: 0, consumed: 0, maxEsc: 20, standing: 0, objMet: 0, objMissed: 0 },
    aar: null, endedEarly: false, nodeActivatedAt: Date.now()
  };
  S = st;
  st.draftAlloc = Object.assign({}, st.alloc);
  FLOW.forEach(n => { st.nodes[n.id] = 'pending'; });
  st.nodes.start = 'active';
  const profiles = ['Cautious', 'Opportunistic', 'Persistent'];
  st.red.profile = (opts.profile && opts.profile !== 'random') ? opts.profile : profiles[Math.floor(rand() * profiles.length)];
  st.red.profileLog.push({ turn: 0, from: null, to: st.red.profile, reason: 'Initial Red behaviour profile' });
  st.history.push(snapshot(true));
  beginTurn();
  logEvent('Scenario initialised. Blue Force assumes the defensive mission at H+00.', 'info', 'White Cell');
  return st;
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ }
}
function saveUI() {
  try { localStorage.setItem(UI_KEY, JSON.stringify({ view: UI.view, showAlt: UI.showAlt, highlight: UI.highlight, vb: UI.vb })); } catch (e) { }
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const st = JSON.parse(raw); if (st && st.v === 1 && st.vars && st.nodes) S = st; }
    const u = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
    if (u) Object.assign(UI, { view: u.view || 'dashboard', showAlt: u.showAlt !== false, highlight: !!u.highlight, vb: u.vb || null });
  } catch (e) { S = null; }
  return !!S;
}

function logEvent(text, sev = 'info', source = 'System', extra = {}) {
  S.events.push(Object.assign({ turn: S.turn, h: r1(clockH()), text, sev, source }, extra));
}

function applyDelta(k, d, reason, source) {
  if (!d || isNaN(d)) return 0;
  if (k === 'redResources' || k === 'redConfidence') {
    const key = k === 'redResources' ? 'resources' : 'confidence';
    S.red[key] = clamp(r1(S.red[key] + d));
    return d;
  }
  if (!(k in S.vars)) return 0;
  const before = S.vars[k];
  const after = clamp(r1(before + d));
  S.vars[k] = after;
  const delta = r1(after - before);
  if (delta !== 0) S.changes.push({ turn: S.turn, h: r1(clockH()), k, delta, before, after, reason, source });
  if (k === 'escalation') S.stats.maxEsc = Math.max(S.stats.maxEsc, after);
  return delta;
}
function addHours(h, reason) {
  if (!h) return;
  S.hoursUsed = r1(S.hoursUsed + h);
}

/* =========================================================================
   4. DERIVED CALCULATIONS
   ========================================================================= */
function available(s = S) {
  const postureAdj = s.posture === 'surge' ? 3 : s.posture === 'maintain' ? -3 : 0;
  return {
    mr: Math.max(0, Math.floor(24 * Math.min(1, s.vars.readiness / 95)) + postureAdj - s.unavail.mr),
    awacs: Math.max(0, 2 - s.unavail.awacs), tanker: Math.max(0, 2 - s.unavail.tanker), recce: Math.max(0, 2 - s.unavail.recce),
    gbad: Math.max(0, 4 - s.unavail.gbad), log: Math.max(0, 4 - s.unavail.log)
  };
}
function committedMR(a) { return a.dca + a.qra + a.infra + a.escort; }
function reserveCount(s, a = s.alloc) { return Math.max(0, available(s).mr - committedMR(a)); }
function fitAlloc(s, a) {
  const av = available(s); const x = Object.assign({}, a);
  ['awacs', 'tanker', 'recce'].forEach(k => { x[k] = clamp(x[k] | 0, 0, av[k]); });
  ['dca', 'qra', 'infra', 'escort', 'gbadBase', 'gbadInfra'].forEach(k => { x[k] = Math.max(0, x[k] | 0); });
  while (x.gbadBase + x.gbadInfra > av.gbad) { if (x.gbadInfra >= x.gbadBase && x.gbadInfra > 0) x.gbadInfra--; else x.gbadBase--; }
  const order = ['escort', 'infra', 'qra', 'dca'];
  let guard = 0;
  while (committedMR(x) > av.mr && guard++ < 200) {
    const k = order.find(o => x[o] > (o === 'dca' ? 0 : 1)) || order.find(o => x[o] > 0);
    if (!k) break; x[k]--;
  }
  if (!x.reserveMode) x.reserveMode = 'alert';
  return x;
}
function allocValid(s, a) {
  const av = available(s); const errs = [];
  if (committedMR(a) > av.mr) errs.push(`Multirole commitments (${committedMR(a)}) exceed available aircraft (${av.mr}).`);
  ['awacs', 'tanker', 'recce'].forEach(k => { if (a[k] > av[k]) errs.push(`${k.toUpperCase()} allocation exceeds availability (${av[k]}).`); });
  if (a.gbadBase + a.gbadInfra > av.gbad) errs.push(`GBAD allocation exceeds available units (${av.gbad}).`);
  return errs;
}
function weatherSuit(s = S) { return s.weather ? s.weather.suit : 85; }

function coverage(s = S, a = s.alloc, m = s.missions, opts = {}) {
  const on = k => (m[k] ? 1 : 0);
  const dca = a.dca * on('dca'), qra = a.qra * on('qra'), inf = a.infra * on('infraCap'), escort = a.escort * on('isr');
  const awacs = a.awacs * on('aew'), recce = a.recce * on('isr'), tanker = a.tanker * on('aar');
  const gb = a.gbadBase * on('gbadBase'), gi = a.gbadInfra * on('gbadInfra');
  const res = reserveCount(s, a); const alertRes = a.reserveMode === 'alert' ? res : 0;
  const air = 0.6 + 0.4 * weatherSuit(s) / 100;
  const cf = 0.7 + s.vars.coord * 0.004;
  const tankerBonus = tanker >= 1 ? Math.min(dca, 8) * (1.2 + (tanker >= 2 ? 0.5 : 0)) : 0;
  const C = {
    airspace: (dca * 7 + qra * 2.5 + awacs * 12 + tankerBonus + alertRes * 1.5) * air * cf,
    airbase: (qra * 6 + dca * 1 + alertRes * 1) * air * cf + gb * 16 * cf,
    infra: inf * 8 * air * cf + gi * 18 * cf,
    surv: (awacs * 22 + recce * 16 + escort * 4) * air * cf
  };
  const mul = { airspace: 1, airbase: 1, infra: 1, surv: 1 };
  const all = f => Object.keys(mul).forEach(k => { mul[k] *= f; });
  if (s.intent === 'deterrence') mul.airspace *= 1.10;
  if (s.intent === 'restraint') mul.airspace *= 0.92;
  if (s.priority === 'airspace') mul.airspace *= 1.15;
  if (s.priority === 'infra') { mul.infra *= 1.15; mul.airspace *= 0.95; }
  if (s.priority === 'preserve') all(0.93);
  if (s.priority === 'readiness') all(0.96);
  if (!opts.planning) {
    const c = s.ctx;
    if (c.threatCat === 'high' && s.threatAssessed === 'high') all(1.05);
    if (s.threatAssessed === 'low') all(0.95);
    if (c.riskMode === 'reduce') all(0.93);
    Object.keys(mul).forEach(k => { mul[k] *= c.mods.cov[k]; });
    if (opts.withAnticipation && c.profileCorrect) all(1.06);
  }
  Object.keys(C).forEach(k => { C[k] = clamp(r1(C[k] * mul[k])); });
  return C;
}
function pressureFor(actionId, activity, readiness) {
  const a = RA[actionId]; const f = (0.55 + activity / 100) * (0.6 + readiness / 225);
  const P = {}; Object.keys(a.pressure).forEach(k => { P[k] = clamp(r1(a.pressure[k] * f)); });
  return P;
}
function truePressure(s = S) { return pressureFor(s.red.plan.action, s.vars.redActivity, s.vars.redReadiness); }
function perceivedPressure(s = S) {
  const rep = s.ctx.intel.reported;
  if (rep) return pressureFor(rep, s.perceived.redActivity, s.perceived.redReadiness);
  const f = (0.5 + s.perceived.redActivity / 110);
  return { airspace: clamp(r1(45 * f)), airbase: clamp(r1(20 * f)), infra: clamp(r1(25 * f)), surv: clamp(r1(30 * f)) };
}
function trueThreat(s = S) {
  const T = s.vars.redActivity * RA[s.red.plan.action].intensity;
  return { T: r1(T), cat: T < 30 ? 'low' : T < 55 ? 'moderate' : 'high' };
}
function consumption(s = S, a = s.alloc, m = s.missions) {
  const on = k => (m[k] ? 1 : 0);
  const res = reserveCount(s, a); const alertRes = a.reserveMode === 'alert' ? res : 0;
  let c = a.dca * on('dca') * 0.5 + a.qra * on('qra') * 0.2 + a.infra * on('infraCap') * 0.4 + a.escort * on('isr') * 0.4
    + a.awacs * on('aew') * 1.2 + a.tanker * on('aar') * 1.0 + a.recce * on('isr') * 0.8
    + (a.gbadBase * on('gbadBase') + a.gbadInfra * on('gbadInfra')) * 0.3 + alertRes * 0.15;
  let mult = 1;
  if (s.posture === 'surge') mult *= 1.3;
  if (s.posture === 'maintain') mult *= 0.75;
  if (s.priority === 'preserve') mult *= 0.8;
  if (s.ctx.riskMode === 'reduce') mult *= 0.85;
  mult *= s.ctx.mods.consMul;
  return r1(c * mult);
}
function gapsOf(C, P) { const g = {}; Object.keys(P).forEach(k => { g[k] = r1(Math.max(0, P[k] - C[k])); }); return g; }
function gapScore(g) { return g.airspace * 0.35 + g.airbase * 0.2 + g.infra * 0.3 + g.surv * 0.15; }
function blueCapIndex(v) { return r1(v.readiness * 0.4 + v.resources * 0.3 + v.coord * 0.15 + v.morale * 0.15); }
function redCapIndex(act, rdy, res) { return r1(rdy * 0.5 + res * 0.3 + act * 0.2); }

/* =========================================================================
   5. RED CELL BEHAVIOUR ENGINE (hidden from Blue)
   ========================================================================= */
function setRedProfile(to, reason) {
  const r = S.red;
  if (r.profile === to) return;
  r.profileLog.push({ turn: S.turn, from: r.profile, to, reason });
  r.prevProfile = r.profile; r.profile = to; r.unpredictableTurns = 0;
}
function redProfileTransition() {
  const s = S, r = s.red, v = s.vars;
  const lastAdj = s.adjudications[s.adjudications.length - 1];
  const lastCovAvg = lastAdj ? avg(Object.values(lastAdj.C)) : 70;
  if (r.profile === 'Unpredictable') {
    r.unpredictableTurns++;
    if (r.unpredictableTurns >= 2 && rand() < 0.5) { setRedProfile(r.prevProfile && r.prevProfile !== 'Unpredictable' ? r.prevProfile : 'Opportunistic', 'Unpredictable phase ended'); return; }
  }
  if (v.redReadiness < 45 && r.profile !== 'Cautious' && rand() < 0.6) return setRedProfile('Cautious', `Red readiness low (${rnd0(v.redReadiness)}) — force preservation`);
  if ((lastCovAvg < 50 || v.readiness < 55) && r.profile !== 'Opportunistic' && r.profile !== 'De-escalatory' && rand() < 0.45) return setRedProfile('Opportunistic', `Red perceives Blue vulnerability (coverage ${rnd0(lastCovAvg)}, readiness ${rnd0(v.readiness)})`);
  if (v.escalation >= 55 && v.redReadiness >= 60 && r.profile !== 'Persistent' && rand() < 0.35) return setRedProfile('Persistent', `High escalation (${rnd0(v.escalation)}) with Red readiness intact`);
  if (r.profile === 'De-escalatory' && v.escalation > 45 && rand() < 0.35) return setRedProfile('Cautious', 'De-escalation stalled as tension rose');
  if (rand() < 0.08 && r.profile !== 'Unpredictable') return setRedProfile('Unpredictable', 'Random shift to an unpredictable posture');
}
function redPlan() {
  const s = S, r = s.red, v = s.vars;
  if (s.turn > 0) redProfileTransition();
  const prof = SCENARIO.redProfiles[r.profile];
  let target = prof.activityTarget == null ? 20 + rand() * 60 : prof.activityTarget;
  if (r.profile === 'Opportunistic') {
    const lastAdj = s.adjudications[s.adjudications.length - 1];
    if (lastAdj) target += Math.min(20, gapScore(lastAdj.gap) * 0.6);
  }
  const dAct = (target - v.redActivity) * 0.5;
  applyDelta('redActivity', r1(dAct), `Red ${r.profile} behaviour trend (target ≈ ${rnd0(target)})`, 'Red Cell');
  const w = Object.assign({}, prof.weights);
  if (r.profile === 'Opportunistic') {
    const lastAdj = s.adjudications[s.adjudications.length - 1];
    if (lastAdj) {
      const C = lastAdj.C;
      let weakest = Object.keys(C).sort((a, b) => C[a] - C[b])[0];
      if (rand() > r.confidence / 100) weakest = ['airspace', 'infra', 'surv', 'airbase'][Math.floor(rand() * 4)];
      const map = { airspace: 'probe', airbase: 'surge', infra: 'infra', surv: 'ew' };
      w[map[weakest]] = (w[map[weakest]] || 0) + 4;
    }
  }
  if (r.resources < 35) { w.standdown = (w.standdown || 0) + 3; w.surge = 0; }
  const action = pickWeighted(w);
  r.objective = prof.objective;
  r.plan = { action, turn: s.turn };
  r.history.push({ turn: s.turn, action, profile: r.profile, activity: v.redActivity });
}

/* =========================================================================
   6. INTELLIGENCE & FOG OF WAR
   ========================================================================= */
function genGaps() {
  const s = S, pool = SCENARIO.intelGapPool, act = s.red.plan.action;
  const n = 1 + (s.vars.intel < 60 ? 1 : 0) + (s.vars.sa < 55 ? 1 : 0) + (rand() < 0.4 ? 1 : 0);
  const linked = pool.filter(g => g.links.includes(act));
  const chosen = [];
  if (linked.length && rand() < 0.7) chosen.push(linked[Math.floor(rand() * linked.length)]);
  const rest = pool.filter(g => !chosen.includes(g));
  while (chosen.length < Math.min(3, n)) { const i = Math.floor(rand() * rest.length); chosen.push(rest.splice(i, 1)[0]); }
  s.ctx.gaps = chosen.map(g => ({ id: g.id, text: g.text, linked: g.links.includes(act), resolved: false }));
  s.stats.gapsOpened += s.ctx.gaps.length;
}
function survCoverageEst() { return coverage(S, S.alloc, S.missions, { planning: true }).surv; }
function rollIntel(bonus) {
  const s = S, c = s.ctx.intel, v = s.vars, act = s.red.plan.action;
  c.bonus = r1(c.bonus + bonus);
  const b = c.bonus;
  const pDetect = clamp(0.30 + v.sa * 0.004 + survCoverageEst() * 0.002 + b, 0.1, 0.95);
  const pMis = clamp((100 - v.intel) / 220 - b * 0.5 + (RA[act].deceptive ? 0.15 : 0), 0.03, 0.55);
  const pTimely = clamp(0.45 + v.intel / 200 + b, 0.3, 0.97);
  const detected = rand() < pDetect;
  const misclass = rand() < pMis;
  const timely = rand() < pTimely;
  const others = Object.keys(RA).filter(k => k !== act);
  const reported = detected ? (misclass ? others[Math.floor(rand() * others.length)] : act) : null;
  const accurateNow = detected && !misclass && timely;
  const wasAccurate = c.accurate;
  c.rolled = true; c.detected = detected || c.detected; c.misclass = misclass; c.timely = timely;
  c.accurate = wasAccurate || accurateNow;
  const reliability = clamp(rnd0(v.intel * 0.6 + v.sa * 0.3 + (rand() * 20 - 10) + b * 40));
  const relLabel = reliability >= 75 ? 'B — usually reliable' : reliability >= 55 ? 'C — fairly reliable' : 'D — not usually reliable';
  if (detected) {
    const rep = { id: `R${s.reports.length + s.delayed.length + 1}`, turn: s.turn, h: r1(clockH()), action: reported, label: RA[reported].label, reliability, relLabel, delayed: false, flagged: false, truth: !misclass, source: bonus >= 0.25 ? 'Dedicated collection' : 'ISR / AEW tasking' };
    if (timely) { s.reports.push(rep); if (!wasAccurate || accurateNow) c.reported = reported; }
    else { rep.delayed = true; s.delayed.push(rep); }
  }
  if (RA[act].deceptive && rand() < 0.5) {
    const fake = others[Math.floor(rand() * others.length)];
    s.reports.push({ id: `R${s.reports.length + s.delayed.length + 1}`, turn: s.turn, h: r1(clockH()), action: fake, label: RA[fake].label, reliability: clamp(rnd0(40 + rand() * 30)), relLabel: 'D — not usually reliable', delayed: false, flagged: false, truth: false, source: 'Unconfirmed open-source report' });
  }
  if (c.accurate && !c.reported) c.reported = act;
  const band = r1((100 - v.sa) / 4 * (c.accurate ? 0.6 : 1.2));
  let bias = 0;
  if (c.reported && c.reported !== act) bias = (RA[c.reported].intensity - RA[act].intensity) * 30;
  s.perceived = {
    redActivity: clamp(r1(v.redActivity + bias + (rand() * 2 - 1) * band)),
    redReadiness: clamp(r1(v.redReadiness + (rand() * 2 - 1) * band)),
    band: Math.max(3, rnd0(band)),
    basis: c.reported ? `Based on report: ${RA[c.reported].label}` : 'No timely detection this period — estimate extrapolated'
  };
  return { pDetect, pMis, pTimely };
}
function intelUncertainty() { return r1(100 - (S.vars.intel * 0.6 + S.vars.sa * 0.4)); }

/* =========================================================================
   7. FLOWCHART GEOMETRY
   ========================================================================= */
const FLOW = [
  { id: 'start', label: 'START', shape: 'term', x: 420, y: 60, phase: 'Initiation' },
  { id: 'obj', label: 'Define Operational Objectives', x: 420, y: 150, phase: 'Initiation' },
  { id: 'assess', label: 'Assess Battlefield Situation', x: 420, y: 240, phase: 'Intelligence' },
  { id: 'collect', label: 'Collect Intelligence & Surveillance Data', x: 420, y: 330, phase: 'Intelligence' },
  { id: 'cop', label: 'Develop Common Operational Picture', x: 420, y: 420, phase: 'Intelligence' },
  { id: 'suff', label: 'Is Intelligence Sufficient?', shape: 'diamond', x: 420, y: 535, phase: 'Intelligence' },
  { id: 'gaps', label: 'Identify Intelligence Gaps', x: 160, y: 535, phase: 'Intelligence loop' },
  { id: 'uncert', label: 'Assess Uncertainty', x: 160, y: 432, phase: 'Intelligence loop' },
  { id: 'request', label: 'Request Additional Information', x: 160, y: 330, phase: 'Intelligence loop' },
  { id: 'threat', label: 'Assess Threat Environment', x: 420, y: 650, phase: 'Assessment' },
  { id: 'redcap', label: 'Evaluate Opposing Capabilities', x: 420, y: 740, phase: 'Assessment' },
  { id: 'own', label: 'Evaluate Own Force Availability', x: 420, y: 830, phase: 'Assessment' },
  { id: 'risk', label: 'Assess Operational Risks', x: 420, y: 920, phase: 'Assessment' },
  { id: 'cmd', label: 'Commander Decision Point', shape: 'hex', x: 760, y: 150, phase: 'Command' },
  { id: 'prio', label: 'Determine Mission Priorities', x: 760, y: 250, phase: 'Planning' },
  { id: 'alloc', label: 'Allocate Available Resources', x: 760, y: 340, phase: 'Planning' },
  { id: 'missions', label: 'Select Mission Categories', x: 760, y: 430, phase: 'Planning' },
  { id: 'exec', label: 'Mission Execution', x: 760, y: 520, phase: 'Execution' },
  { id: 'engine', label: 'Simulation Engine Processes Events', x: 760, y: 610, phase: 'Execution' },
  { id: 'white', label: 'White Cell Adjudication', x: 760, y: 700, phase: 'Adjudication' },
  { id: 'update', label: 'Update Battlefield State', x: 760, y: 790, phase: 'Adjudication' },
  { id: 'eval', label: 'Evaluate Mission Effectiveness', x: 760, y: 880, phase: 'Evaluation' },
  { id: 'objach', label: 'Were Objectives Achieved?', shape: 'diamond', x: 760, y: 995, phase: 'Evaluation' },
  { id: 'reassess', label: 'Reassess the Situation', x: 500, y: 1100, phase: 'Reassessment' },
  { id: 'remain', label: 'Examine Remaining Resources', x: 500, y: 1190, phase: 'Reassessment' },
  { id: 'constraints', label: 'Evaluate Operational Constraints', x: 500, y: 1280, phase: 'Reassessment' },
  { id: 'cont', label: 'Continue, Revise or Terminate?', shape: 'diamond', x: 500, y: 1395, phase: 'Reassessment' },
  { id: 'strat', label: 'Evaluate Strategic Position', x: 1020, y: 1100, phase: 'Consolidation' },
  { id: 'readiness', label: 'Assess Remaining Force Readiness', x: 1020, y: 1190, phase: 'Consolidation' },
  { id: 'another', label: 'Another Cycle Required?', shape: 'diamond', x: 1020, y: 1300, phase: 'Consolidation' },
  { id: 'aar', label: 'Generate After-Action Review', x: 760, y: 1510, phase: 'Review' },
  { id: 'end', label: 'END', shape: 'term', x: 760, y: 1600, phase: 'Review' }
];
const FLOW_BY_ID = Object.fromEntries(FLOW.map(n => [n.id, n]));
const EDGES = [
  { from: 'start', to: 'obj', pts: [[420, 82], [420, 123]] },
  { from: 'obj', to: 'assess', pts: [[420, 177], [420, 213]] },
  { from: 'assess', to: 'collect', pts: [[420, 267], [420, 303]] },
  { from: 'collect', to: 'cop', pts: [[420, 357], [420, 393]] },
  { from: 'cop', to: 'suff', pts: [[420, 447], [420, 485]] },
  { from: 'suff', to: 'threat', pts: [[420, 585], [420, 623]], label: 'YES', lx: 432, ly: 608, cls: 'yes' },
  { from: 'suff', to: 'gaps', pts: [[315, 535], [255, 535]], label: 'NO', lx: 285, ly: 527, cls: 'no', kind: 'branch' },
  { from: 'gaps', to: 'uncert', pts: [[160, 508], [160, 459]] },
  { from: 'uncert', to: 'request', pts: [[160, 405], [160, 357]] },
  { from: 'request', to: 'collect', pts: [[255, 330], [325, 330]], kind: 'loop', label: 'Re-collect', lx: 262, ly: 320 },
  { from: 'threat', to: 'redcap', pts: [[420, 677], [420, 713]] },
  { from: 'redcap', to: 'own', pts: [[420, 767], [420, 803]] },
  { from: 'own', to: 'risk', pts: [[420, 857], [420, 893]] },
  { from: 'risk', to: 'cmd', pts: [[420, 947], [420, 975], [590, 975], [590, 150], [650, 150]] },
  { from: 'cmd', to: 'prio', pts: [[760, 182], [760, 223]], label: 'Proceed', lx: 768, ly: 207 },
  { from: 'cmd', to: 'collect', pts: [[760, 118], [760, 100], [560, 100], [560, 330], [515, 330]], kind: 'alt', label: 'Return to intelligence', lx: 600, ly: 92 },
  { from: 'cmd', to: 'exec', pts: [[870, 150], [905, 150], [905, 520], [855, 520]], kind: 'alt', label: 'Hold posture', lx: 912, ly: 340 },
  { from: 'prio', to: 'alloc', pts: [[760, 277], [760, 313]] },
  { from: 'alloc', to: 'missions', pts: [[760, 367], [760, 403]] },
  { from: 'missions', to: 'exec', pts: [[760, 457], [760, 493]] },
  { from: 'exec', to: 'engine', pts: [[760, 547], [760, 583]] },
  { from: 'engine', to: 'white', pts: [[760, 637], [760, 673]] },
  { from: 'white', to: 'update', pts: [[760, 727], [760, 763]] },
  { from: 'update', to: 'eval', pts: [[760, 817], [760, 853]] },
  { from: 'eval', to: 'objach', pts: [[760, 907], [760, 945]] },
  { from: 'objach', to: 'reassess', pts: [[655, 995], [500, 995], [500, 1073]], label: 'NO', lx: 610, ly: 987, cls: 'no', kind: 'branch' },
  { from: 'objach', to: 'strat', pts: [[865, 995], [1020, 995], [1020, 1073]], label: 'YES', lx: 890, ly: 987, cls: 'yes', kind: 'branch' },
  { from: 'reassess', to: 'remain', pts: [[500, 1127], [500, 1163]] },
  { from: 'remain', to: 'constraints', pts: [[500, 1217], [500, 1253]] },
  { from: 'constraints', to: 'cont', pts: [[500, 1307], [500, 1345]] },
  { from: 'cont', to: 'assess', pts: [[395, 1395], [30, 1395], [30, 240], [325, 240]], kind: 'loop', label: 'Continue / Reallocate → next period', lx: 120, ly: 1387 },
  { from: 'cont', to: 'obj', pts: [[447, 1420], [447, 1460], [55, 1460], [55, 150], [325, 150]], kind: 'loop', label: 'Revise objectives → next period', lx: 130, ly: 1452 },
  { from: 'cont', to: 'aar', pts: [[500, 1445], [500, 1510], [665, 1510]], label: 'Terminate', lx: 560, ly: 1502 },
  { from: 'strat', to: 'readiness', pts: [[1020, 1127], [1020, 1163]] },
  { from: 'readiness', to: 'another', pts: [[1020, 1217], [1020, 1250]] },
  { from: 'another', to: 'assess', pts: [[1125, 1300], [1180, 1300], [1180, 20], [30, 20], [30, 240], [325, 240]], kind: 'loop', label: 'Next period', lx: 1105, ly: 1290 },
  { from: 'another', to: 'aar', pts: [[1020, 1350], [1020, 1510], [855, 1510]], label: 'Conclude', lx: 935, ly: 1502 },
  { from: 'aar', to: 'end', pts: [[760, 1537], [760, 1578]] }
];
const FLOW_BOUNDS = { x: 0, y: 0, w: 1240, h: 1640 };

/* =========================================================================
   8. DECISION DEFINITIONS
   Each node: type (decision | info | action | gate), purpose, vars, info(s), options(s)
   Option: { id, label, desc, time, fx(s)->[[key, delta, reason]], q(s)->[score, why], next, status, apply(s), disabled, note }
   ========================================================================= */
const lastTurn = s => s.turn >= SCENARIO.turns - 1;
const fmtAlloc = a => `DCA ${a.dca} · QRA ${a.qra} · Infra ${a.infra} · ISR esc ${a.escort} · AWACS ${a.awacs} · Tanker ${a.tanker} · Recce ${a.recce} · GBAD ${a.gbadBase}/${a.gbadInfra} · reserve ${a.reserveMode}`;
const allocEq = (a, b) => ['dca', 'qra', 'infra', 'escort', 'awacs', 'tanker', 'recce', 'gbadBase', 'gbadInfra', 'reserveMode'].every(k => a[k] === b[k]);

function allocQuality(s, a, m) {
  const C = coverage(s, a, m, { withAnticipation: false });
  const P = truePressure(s);
  const g = gapsOf(C, P); const gs = gapScore(g);
  const waste = Object.keys(C).reduce((t, k) => t + Math.max(0, C[k] - P[k] - 30), 0);
  const res = reserveCount(s, a);
  let q = 82 - gs * 1.1 - waste * 0.12 + (res >= 3 ? 6 : -8) - (consumption(s, a, m) > 12 ? 6 : 0);
  q = clamp(rnd0(q), 15, 95);
  const why = `Coverage gap score ${r1(gs)} against actual Red pressure; surplus beyond need ${rnd0(waste)}; reserve ${res} aircraft${res >= 3 ? ' (adequate)' : ' (thin)'}; projected consumption ${consumption(s, a, m)}/period.`;
  return [q, why];
}
function fxIntentNote(intent) {
  return { balanced: 'No coverage modifiers; clear intent improves coordination.', deterrence: 'Airspace coverage ×1.10; escalation +1 per period while in force.', restraint: 'Airspace coverage ×0.92; escalation −1 per period while in force.' }[intent];
}

const DEC = {
  start: {
    type: 'action', purpose: 'Initiates the 72-hour crisis simulation. Blue Force assumes the defensive mission at H+00.', vars: ['readiness', 'escalation'],
    info: s => `<p>${esc(SCENARIO.description)}</p><p class="muted small">Each six-hour period is one complete decision cycle through this flowchart. Twelve periods cover the 72-hour crisis window.</p>`,
    options: s => [{ id: 'begin', label: 'Begin Operation IRON SHIELD', desc: 'Assume command of Blue Force and open the first decision cycle.', next: 'obj' }]
  },
  obj: {
    type: 'decision', purpose: 'Commander’s intent frames every later decision. The intent applies standing modifiers until it is revised.', vars: ['escalation', 'morale', 'coord'],
    info: s => `<p>Scenario objectives (assessed in the AAR):</p><ul class="small">${SCENARIO.objectives.map(o => `<li><b>${o.id}</b> ${esc(o.title)} — <span class="muted">${esc(o.criterion)}</span></li>`).join('')}</ul>${s.intent ? `<p class="small">Current intent: <b>${esc(s.intent)}</b></p>` : ''}`,
    options: s => [
      { id: 'balanced', label: 'Balanced defensive posture', desc: 'Defend airspace, airbases and infrastructure in proportion to the assessed threat.', time: 1, note: fxIntentNote('balanced'),
        fx: () => [['coord', 2, 'Clear, balanced commander’s intent']], q: s => [s.vars.escalation >= 50 ? 60 : 72, 'A balanced intent suits most conditions; less suited when escalation is already high.'], apply: s => { s.intent = 'balanced'; } },
      { id: 'deterrence', label: 'Visible deterrence posture', desc: 'Emphasise visible airspace defence to deter Red activity.', time: 1, note: fxIntentNote('deterrence'),
        fx: () => [['escalation', 4, 'Visible deterrence posture signalled'], ['morale', 3, 'Assertive intent raises morale']],
        q: s => s.vars.redActivity >= 60 ? [76, 'Deterrence is proportionate when Red activity is high.'] : [52, 'Deterrence was escalatory relative to the observed Red activity.'], apply: s => { s.intent = 'deterrence'; } },
      { id: 'restraint', label: 'Restraint and de-escalation emphasis', desc: 'Prioritise escalation control and minimum visible posture.', time: 1, note: fxIntentNote('restraint'),
        fx: () => [['escalation', -3, 'Restraint signalled'], ['morale', -2, 'Restrictive intent lowers morale']],
        q: s => s.vars.escalation >= 35 ? [78, 'Restraint is valuable when escalation is already significant.'] : [62, 'Restraint was reasonable but costs airspace coverage at low escalation.'], apply: s => { s.intent = 'restraint'; } }
    ].map(o => Object.assign(o, { next: 'assess' }))
  },
  assess: {
    type: 'decision', purpose: 'Establishes the starting picture for this period: what has changed and what matters now.', vars: ['sa', 'intel', 'escalation'],
    info: s => `<p>Period <b>${periodLabel(s.turn)}</b> · weather <b>${esc(s.weather.label)}</b> (suitability ${s.weather.suit}).</p><p class="small muted">Staff hours used this period: ${r1(s.hoursUsed)} / 6. Decisions beyond 6 hours incur a latency penalty in adjudication and give Red the initiative.</p>`,
    options: s => [
      { id: 'deliberate', label: 'Deliberate assessment', desc: 'Full staff assessment of all reporting and readiness data.', time: 0.75,
        fx: () => [['sa', 3, 'Deliberate situation assessment'], ['intel', 2, 'Structured review of reporting']], q: s => [72, 'Deliberate assessment builds a sound basis at modest time cost.'] },
      { id: 'rapid', label: 'Rapid assessment', desc: 'Commander’s quick look at key indicators only.', time: 0.25,
        fx: () => [['sa', 1, 'Rapid assessment']], q: s => stageOf(s.vars.escalation).n >= 3 ? [68, 'Rapid assessment is appropriate under time pressure at higher escalation.'] : [58, 'Rapid assessment saved little time when there was no time pressure.'] },
      { id: 'delegate', label: 'Delegate to duty staff', desc: 'Accept the duty staff summary without commander review.', time: 0.1,
        fx: () => [['sa', -2, 'Commander not engaged in assessment'], ['coord', 1, 'Staff empowered']], q: s => [48, 'Delegating the initial assessment reduced commander awareness.'] }
    ].map(o => Object.assign(o, { next: 'collect' }))
  },
  collect: {
    type: 'decision', purpose: 'Tasks ISR assets to observe Red activity. Collection is imperfect: detections can be missed, misclassified or delayed (fog of war).', vars: ['intel', 'sa', 'resources'],
    info: s => { const c = s.ctx.intel; return `<p>Collection passes this period: <b>${s.ctx.loops + (c.rolled ? 1 : 0)}</b>. Accumulated collection bonus: <b>${r1(c.bonus * 100)}%</b>.</p><p class="small muted">Detection probability rises with situational awareness, surveillance coverage and dedicated tasking. Misclassification falls with intelligence confidence.</p>`; },
    options: s => [
      { id: 'standard', label: 'Standard ISR tasking', desc: 'Routine AWACS and reconnaissance coverage.', time: 0.75,
        fx: () => [['resources', -2, 'Standard ISR sorties'], ['intel', 5, 'Standard collection'], ['sa', 2, 'Standard surveillance']], q: s => [68, 'Standard collection balances cost and information.'], apply: s => rollIntel(0.1) },
      { id: 'surge', label: 'Surge ISR collection', desc: 'All reconnaissance assets and an extended AWACS orbit.', time: 1,
        fx: () => [['resources', -5, 'Surge ISR sorties'], ['readiness', -2, 'Surge ISR generation'], ['intel', 10, 'Surge collection'], ['sa', 4, 'Surge surveillance']],
        q: s => s.vars.intel < 55 ? [82, 'Surge collection was justified by low intelligence confidence.'] : [55, 'Surge collection over-invested when confidence was already adequate.'], apply: s => rollIntel(0.2) },
      { id: 'passive', label: 'Passive collection only', desc: 'Rely on ground-based sensors and existing reporting.', time: 0.25,
        fx: () => [['intel', 2, 'Passive collection']], q: s => s.vars.intel >= 70 ? [72, 'Passive collection was sufficient with high confidence.'] : [45, 'Passive collection left gaps when confidence was not high.'], apply: s => rollIntel(0) }
    ].map(o => Object.assign(o, { next: 'cop' }))
  },
  cop: {
    type: 'decision', purpose: 'Fuses reports into a Common Operational Picture shared across Blue units.', vars: ['sa', 'coord', 'intel'],
    info: s => { const reps = s.reports.filter(r => r.turn === s.turn); return `<p>Reports received this period: <b>${reps.length}</b>${reps.length ? ':' : '.'}</p>${reps.length ? `<ul class="small">${reps.map(r => `<li>${esc(r.label)} <span class="muted">(${esc(r.relLabel)}, ${esc(r.source)})</span></li>`).join('')}</ul>` : '<p class="small muted">No timely detections. Delayed reports may arrive next period.</p>'}`; },
    options: s => [
      { id: 'fuse_all', label: 'Fuse all sources', desc: 'Integrate every report, weighted by reliability.', time: 1,
        fx: () => [['sa', 4, 'All-source COP fusion'], ['coord', 3, 'Shared COP across units']], q: s => [72, 'All-source fusion gives the most complete shared picture.'] },
      { id: 'high_rel', label: 'Fuse high-reliability sources only', desc: 'Exclude reports rated below C.', time: 0.5,
        fx: () => [['sa', 3, 'Selective COP fusion'], ['intel', 3, 'Low-reliability noise excluded']], q: s => s.reports.some(r => r.turn === s.turn && !r.truth) ? [78, 'Excluding low-reliability reports filtered misleading information.'] : [66, 'Selective fusion was reasonable but discarded some context.'],
        apply: s => { s.reports.filter(r => r.turn === s.turn && r.reliability < 55).forEach(r => { r.flagged = true; }); } },
      { id: 'last_cop', label: 'Re-use the previous COP', desc: 'Skip fusion and keep the last shared picture.', time: 0.1,
        fx: () => [['sa', -4, 'Stale COP re-used']], q: s => s.vars.sa >= 75 ? [60, 'Re-using the COP was tolerable with high awareness.'] : [40, 'Re-using a stale COP degraded awareness.'] }
    ].map(o => Object.assign(o, { next: 'suff' }))
  },
  suff: {
    type: 'decision', purpose: 'Decision diamond. Is the intelligence picture good enough to plan on? Accepting moves to threat assessment (YES); any other choice opens the intelligence-gap loop (NO).', vars: ['intel', 'sa'],
    info: s => {
      const u = intelUncertainty(); const meets = s.vars.intel >= 60 && s.vars.sa >= 55;
      return `<p>Doctrinal threshold: intel confidence ≥ 60 and situational awareness ≥ 55 — <b class="${meets ? 'c-green' : 'c-amber'}">${meets ? 'met' : 'not met'}</b>.</p>
      <p>Assessed uncertainty: <b>${u}</b>. Current Blue estimate of Red activity: <b>${rnd0(s.perceived.redActivity)} ±${s.perceived.band}</b>.</p>
      <p class="small muted">${esc(s.perceived.basis)}. Whether the picture is actually accurate is known only to the White Cell and is adjudicated later.</p>
      ${s.ctx.loops ? `<p class="small c-amber">Intelligence loops this period: ${s.ctx.loops} of 3.</p>` : ''}`;
    },
    options: s => {
      const capped = s.ctx.loops >= 3;
      const capMsg = capped ? 'The collection window for this period is exhausted (3 loops).' : null;
      return [
        { id: 'accept', label: 'Accept the current intelligence assessment', desc: 'Proceed to threat assessment on the current picture.', time: 0.25, next: 'threat',
          q: s => s.ctx.intel.accurate ? [85, 'The accepted picture was accurate.'] : [35, 'The accepted picture was inaccurate; planning proceeded on a flawed basis.'],
          apply: s => { const c = s.ctx.intel; c.accepted = true; s.stats.intelTotal++; if (c.accurate) s.stats.intelCorrect++; } },
        { id: 'request', label: 'Request additional intelligence', desc: 'Open the gap loop and task further collection.', time: 0.5, next: 'gaps', status: 'reassess', disabled: capMsg,
          q: s => !s.ctx.intel.accurate ? [80, 'Requesting more intelligence was right: the picture was inaccurate.'] : s.vars.intel < 60 ? [65, 'Prudent given low confidence, although the picture was accurate.'] : [45, 'Additional collection was unnecessary; the picture was already accurate.'],
          apply: s => { s.ctx.loops++; s.stats.reassess++; s.stats.intelTotal++; if (!s.ctx.intel.accurate || s.vars.intel < 60) s.stats.intelCorrect++; } },
        { id: 'flag', label: 'Flag intelligence as unreliable', desc: 'Formally downgrade the picture and seek corroboration.', time: 0.5, next: 'gaps', status: 'reassess', disabled: capMsg,
          fx: () => [['intel', -6, 'Picture formally flagged as unreliable']],
          q: s => !s.ctx.intel.accurate ? [82, 'Correctly identified an unreliable picture.'] : [40, 'Flagged an accurate picture as unreliable, discarding good information.'],
          apply: s => { const c = s.ctx.intel; c.flagged = true; s.ctx.loops++; s.stats.reassess++; s.stats.intelTotal++; if (!c.accurate) s.stats.intelCorrect++; s.reports.filter(r => r.turn === s.turn).forEach(r => { r.flagged = true; }); } },
        { id: 'delay', label: 'Delay the decision pending verification', desc: 'Wait for verification before deciding (consumes time; Red may gain the initiative).', time: 2.5, next: 'gaps', status: 'reassess', disabled: capMsg,
          fx: () => [['redActivity', 3, 'Blue delay ceded the initiative to Red']],
          q: s => (!s.ctx.intel.accurate && stageOf(s.vars.escalation).n <= 2) ? [55, 'Delay was tolerable at low escalation with an inaccurate picture.'] : [32, 'Delaying consumed decision time and ceded the initiative.'],
          apply: s => { s.ctx.loops++; s.stats.reassess++; s.stats.delays++; s.stats.intelTotal++; } }
      ];
    }
  },
  gaps: {
    type: 'decision', purpose: 'Identifies what Blue does not know and chooses which gap to prioritise for further collection.', vars: ['intel', 'sa'],
    info: s => `<ul class="small">${s.ctx.gaps.map(g => `<li>${g.resolved ? '✔ ' : ''}${esc(g.text)}${g.resolved ? ' <span class="c-green">(resolved)</span>' : ''}</li>`).join('')}</ul>`,
    options: s => {
      const open = s.ctx.gaps.filter(g => !g.resolved);
      const opts = open.map(g => ({ id: 'gap_' + g.id, label: 'Prioritise: ' + g.text, desc: 'Focus further collection on this gap.', time: 0.25,
        q: s => g.linked ? [76, 'The prioritised gap was linked to Red’s actual activity.'] : [55, 'The prioritised gap was not the one that mattered most this period.'],
        apply: s => { s.ctx.focusGap = g.id; } }));
      if (!opts.length) opts.push({ id: 'general', label: 'No open gaps — general collection', desc: 'All identified gaps are resolved; collect generally.', time: 0.25, q: () => [62, 'General collection with no specific focus.'], apply: s => { s.ctx.focusGap = null; } });
      return opts.map(o => Object.assign(o, { next: 'uncert' }));
    }
  },
  uncert: {
    type: 'info', purpose: 'Quantifies residual uncertainty so that the commander understands the risk of acting on the current picture.', vars: ['intel', 'sa'],
    info: s => { const u = intelUncertainty(); return `<p>Residual uncertainty: <b>${u}</b> (100 − (0.6 × intel + 0.4 × SA)).</p><p>Estimate error band on Red activity: <b>±${s.perceived.band}</b>.</p><p class="small muted">${u > 45 ? 'High uncertainty: outcomes will show wider random variance in adjudication.' : 'Moderate uncertainty: further collection gives diminishing returns.'}</p>`; },
    options: s => [{ id: 'ack', label: 'Acknowledge uncertainty assessment', next: 'request' }]
  },
  request: {
    type: 'decision', purpose: 'Requests additional information to close the prioritised gap, then returns to collection.', vars: ['resources', 'readiness', 'intel'],
    info: s => { const g = s.ctx.gaps.find(x => x.id === s.ctx.focusGap); return `<p>Prioritised gap: <b>${g ? esc(g.text) : 'general collection'}</b>.</p><p class="small muted">Each source adds a detection and classification bonus to the next collection pass.</p>`; },
    options: s => {
      const remaining = 6 - s.hoursUsed;
      return [
        { id: 'recce', label: 'Dedicated reconnaissance sortie', desc: 'Task a reconnaissance aircraft against the gap.', time: 1, disabled: available(s).recce < 1 ? 'No reconnaissance aircraft available.' : null,
          fx: () => [['resources', -4, 'Dedicated reconnaissance sortie'], ['readiness', -1, 'Additional sortie generation'], ['intel', 5, 'Targeted collection']], q: () => [70, 'A dedicated sortie is a fast, reliable way to close a gap.'], apply: s => requestApply(s, 0.25) },
        { id: 'awacs', label: 'Extend the AEW orbit', desc: 'Extend AWACS time on station over the sector.', time: 1, disabled: available(s).awacs < 1 ? 'No AWACS available.' : null,
          fx: () => [['resources', -3, 'Extended AEW orbit'], ['readiness', -2, 'AWACS crew/airframe strain'], ['sa', 4, 'Extended early-warning coverage']], q: () => [68, 'Extended AEW improves awareness broadly.'], apply: s => requestApply(s, 0.2) },
        { id: 'national', label: 'Request national / partner intelligence', desc: 'No Blue assets used, but the answer is slow.', time: 3,
          q: () => remaining > 3 ? [72, 'National intelligence was resource-free and time allowed it.'] : [42, 'Requesting slow national intelligence caused a decision-time overrun.'], apply: s => requestApply(s, 0.3) }
      ].map(o => Object.assign(o, { next: 'collect' }));
    }
  },
  threat: {
    type: 'decision', purpose: 'The commander’s judgement of the overall threat level. It shapes alert posture; an accurate assessment improves anticipation of Red.', vars: ['redActivity', 'escalation', 'readiness'],
    info: s => `<p>Blue estimate of Red activity: <b>${rnd0(s.perceived.redActivity)} ±${s.perceived.band}</b>.</p><p class="small muted">${esc(s.perceived.basis)}.</p><p class="small">Guide: low &lt; 30 · moderate 30–55 · high &gt; 55 (activity × action intensity).</p>`,
    options: s => [
      { id: 'low', label: 'Assess threat as LOW', desc: 'Relax alert posture; recover readiness.', time: 0.25, fx: () => [['readiness', 1, 'Relaxed alert posture']], note: 'Coverage ×0.95 this period.' },
      { id: 'moderate', label: 'Assess threat as MODERATE', desc: 'Maintain normal alert posture.', time: 0.25 },
      { id: 'high', label: 'Assess threat as HIGH', desc: 'Raise alert posture; coverage improves if the threat is truly high.', time: 0.25, fx: () => [['readiness', -2, 'Heightened alert fatigue'], ['escalation', 1, 'Visible alert posture']], note: 'Coverage ×1.05 if the threat is truly high.' }
    ].map(o => Object.assign(o, {
      next: 'redcap',
      q: s => { const t = trueThreat(s).cat; const order = ['low', 'moderate', 'high']; const d = Math.abs(order.indexOf(t) - order.indexOf(o.id)); return d === 0 ? [85, `Threat correctly assessed as ${t}.`] : d === 1 ? [55, `Threat assessed as ${o.id}; actual level was ${t}.`] : [25, `Threat badly misjudged as ${o.id}; actual level was ${t}.`]; },
      apply: s => { s.threatAssessed = o.id; s.ctx.threatCat = trueThreat(s).cat; s.stats.threatTotal++; if (s.ctx.threatCat === o.id) s.stats.threatCorrect++; }
    }))
  },
  redcap: {
    type: 'decision', purpose: 'Assesses which behaviour profile best describes Red. Correct anticipation improves Blue effectiveness (coverage ×1.06 in adjudication).', vars: ['redActivity', 'redReadiness'],
    info: s => `<p class="small">Recent Red activity as reported to Blue:</p><ul class="small">${s.reports.slice(-5).reverse().map(r => `<li>${hLabel(r.h)} ${esc(r.label)} <span class="muted">(${esc(r.relLabel)})</span>${r.delayed ? ' <span class="c-amber">delayed</span>' : ''}</li>`).join('') || '<li class="muted">No reports yet.</li>'}</ul>`,
    options: s => Object.keys(SCENARIO.redProfiles).map(p => ({
      id: p, label: 'Red is ' + p, desc: SCENARIO.redProfiles[p].desc, time: 0.25, next: 'own',
      q: s => s.red.profile === p ? [85, `Correctly anticipated a ${p} Red posture.`] : [45, `Assessed Red as ${p}; it was actually ${s.red.profile}.`],
      apply: s => { s.profileAssessed = p; s.ctx.profileCorrect = s.red.profile === p; s.stats.profileTotal++; if (s.ctx.profileCorrect) s.stats.profileCorrect++; }
    }))
  },
  own: {
    type: 'decision', purpose: 'Sets the sortie-generation posture, trading immediate capacity against readiness and sustainment.', vars: ['readiness', 'resources', 'morale'],
    info: s => { const av = available(s); return `<p>Available now: <b>${av.mr}</b> multirole · ${av.awacs} AWACS · ${av.tanker} tanker · ${av.recce} recce · ${av.gbad} GBAD · ${av.log} logistics.</p><p class="small muted">Current posture: ${esc(s.posture)}.</p>`; },
    options: s => [
      { id: 'surge', label: 'Surge generation', desc: '+3 available multirole aircraft; consumption ×1.3; readiness −3/period extra.', time: 0.25, fx: () => [['morale', -2, 'Surge tempo fatigue']],
        q: s => trueThreat(s).cat === 'high' ? [78, 'Surge matched a genuinely high threat.'] : [45, 'Surge was unnecessary and wore down the force.'] },
      { id: 'sustain', label: 'Sustainable generation', desc: 'Normal tempo, balanced readiness.', time: 0.25, q: () => [70, 'Sustainable generation is a sound default.'] },
      { id: 'maintain', label: 'Prioritise maintenance', desc: '−3 available multirole aircraft; consumption ×0.75; readiness +5/period.', time: 0.25,
        q: s => s.vars.readiness < 65 ? [80, 'Maintenance was needed to restore readiness.'] : trueThreat(s).cat === 'high' ? [35, 'Standing down for maintenance against a high threat reduced capacity.'] : [60, 'Maintenance was affordable at this threat level.'] }
    ].map(o => Object.assign(o, { next: 'risk', apply: s => { s.posture = o.id; s.alloc = fitAlloc(s, s.alloc); } }))
  },
  risk: {
    type: 'decision', purpose: 'Commander’s explicit decision on operational risk for this period.', vars: ['readiness', 'escalation', 'intel'],
    info: s => `<p>Uncertainty <b>${intelUncertainty()}</b> · readiness <b>${rnd0(s.vars.readiness)}</b> · escalation stage <b>${stageOf(s.vars.escalation).n}</b>.</p>`,
    options: s => [
      { id: 'accept', label: 'Accept current risk', desc: 'Proceed with the planned exposure.', time: 0.25,
        q: s => (trueThreat(s).cat !== 'high' || s.vars.readiness >= 70) ? [72, 'Accepting risk was reasonable given the threat and readiness.'] : [46, 'Accepted significant risk against a high threat with reduced readiness.'], apply: s => { s.ctx.riskMode = 'accept'; } },
      { id: 'reduce', label: 'Reduce operational exposure', desc: 'Coverage ×0.93 and consumption ×0.85 this period.', time: 0.25, fx: () => [['escalation', -1, 'Reduced exposure signals restraint']],
        q: s => (trueThreat(s).cat === 'high' && s.vars.readiness < 60) || s.vars.resources < 40 ? [80, 'Reducing exposure protected a stretched force.'] : [56, 'Reducing exposure gave up coverage that was affordable.'], apply: s => { s.ctx.riskMode = 'reduce'; } },
      { id: 'delay', label: 'Delay action', desc: 'Defer commitment (time cost; Red gains initiative).', time: 2.5, fx: () => [['redActivity', 3, 'Blue delay ceded the initiative']],
        q: () => [30, 'Delaying action consumed time and ceded the initiative.'], apply: s => { s.ctx.riskMode = 'accept'; s.stats.delays++; } },
      { id: 'further', label: 'Request further assessment', desc: 'Commission additional analysis before deciding.', time: 1.25, status: 'reassess', fx: () => [['intel', 3, 'Further risk analysis'], ['sa', 3, 'Further risk analysis']],
        q: s => s.vars.intel < 60 ? [70, 'Further assessment was warranted by low confidence.'] : [50, 'Further assessment added little.'], apply: s => { s.ctx.riskMode = 'accept'; s.stats.reassess++; } }
    ].map(o => Object.assign(o, { next: 'cmd' }))
  },
  cmd: {
    type: 'decision', purpose: 'The commander integrates intelligence, threat, capability and risk judgements and decides how to proceed.', vars: ['intel', 'sa', 'readiness', 'escalation'],
    info: s => `<dl class="kv small"><dt>Threat assessed</dt><dd>${esc(s.threatAssessed || '—')}</dd><dt>Red profile assessed</dt><dd>${esc(s.profileAssessed || '—')}</dd><dt>Generation posture</dt><dd>${esc(s.posture)}</dd><dt>Risk decision</dt><dd>${esc(s.ctx.riskMode || '—')}</dd><dt>Hours used</dt><dd>${r1(s.hoursUsed)} / 6</dd></dl>`,
    options: s => [
      { id: 'proceed', label: 'Proceed to mission planning', desc: 'Set priorities, allocate resources and select missions.', time: 0.25, next: 'prio', q: () => [70, 'Proceeded to deliberate planning.'] },
      { id: 'return', label: 'Return to intelligence collection', desc: 'Re-open collection before committing (once per period).', time: 0.75, next: 'collect', status: 'reassess', disabled: s.ctx.cmdReturn ? 'Already returned to intelligence this period.' : null,
        q: s => !s.ctx.intel.accurate ? [75, 'Returning to intelligence was right: the picture was flawed.'] : [40, 'Returning to intelligence was unnecessary.'], apply: s => { s.ctx.cmdReturn = true; s.stats.reassess++; } },
      { id: 'hold', label: 'Hold current posture', desc: 'Retain priorities, allocation and missions; go straight to execution.', time: 0, next: 'exec', disabled: s.turn === 0 ? 'No previous posture to hold in the first period.' : null,
        q: s => { const last = s.adjudications[s.adjudications.length - 1]; return last && last.me >= 60 ? [64, 'Holding a posture that had been working.'] : [40, 'Held a posture that had not been effective.']; } }
    ]
  },
  prio: {
    type: 'decision', purpose: 'Sets the mission priority. The prioritised area receives a coverage bonus at the expense of others.', vars: ['infra', 'readiness', 'resources'],
    info: s => `<p class="small">Current priority: <b>${esc(s.priority || 'none')}</b>.</p>`,
    options: s => {
      const P = truePressure(s); const dom = Object.keys(P).sort((a, b) => P[b] - P[a])[0];
      return [
        { id: 'airspace', label: 'Prioritise airspace protection', desc: 'Airspace coverage ×1.15.', time: 0.25, fx: () => [['escalation', 1, 'Visible airspace-defence priority']],
          q: () => dom === 'airspace' ? [80, 'Airspace was the dominant Red pressure.'] : [60, 'Airspace was prioritised but was not the dominant pressure.'] },
        { id: 'infra', label: 'Prioritise protection of critical infrastructure', desc: 'Infrastructure coverage ×1.15; airspace ×0.95.', time: 0.25,
          q: s => (dom === 'infra' || s.vars.infra < 70) ? [80, 'Infrastructure needed priority protection.'] : [58, 'Infrastructure priority diverted coverage from where it was needed.'] },
        { id: 'preserve', label: 'Prioritise aircraft and force preservation', desc: 'Consumption ×0.8; all coverage ×0.93.', time: 0.25, fx: () => [['readiness', 2, 'Force preservation emphasis']],
          q: s => s.vars.resources < 50 ? [80, 'Preservation protected dwindling resources.'] : [55, 'Preservation reduced coverage while resources were healthy.'] },
        { id: 'readiness', label: 'Prioritise maintaining operational readiness', desc: 'Readiness +3 at state update; all coverage ×0.96.', time: 0.25, fx: () => [['morale', 1, 'Sustainable tempo']],
          q: s => s.vars.readiness < 65 ? [80, 'Readiness needed restoring.'] : [55, 'Readiness was already adequate.'] }
      ].map(o => Object.assign(o, { next: 'alloc', apply: s => { s.priority = o.id; } }));
    }
  },
  alloc: {
    type: 'decision', purpose: 'Allocates limited assets to tasks. Re-tasking from the previous allocation costs coordination unless a reallocation was ordered.', vars: ['resources', 'readiness', 'coord'],
    info: s => `<p class="small">Committed allocation: <span class="mono">${esc(fmtAlloc(s.alloc))}</span></p><p class="small">Reserve: <b>${reserveCount(s)}</b> multirole aircraft. Draft from Mission Planning: <span class="mono">${esc(fmtAlloc(s.draftAlloc))}</span></p>`,
    options: s => {
      const P = SCENARIO.allocationPresets;
      const mk = (id, label, desc, a) => {
        const fitted = fitAlloc(s, a); const changed = s.turn > 0 && !allocEq(fitted, s.alloc) && !s.reallocFree;
        const C = coverage(s, fitted, s.missions, { planning: true });
        return { id, label, desc: desc + ` → reserve ${reserveCount(s, fitted)}, coverage A/B/I/S ${rnd0(C.airspace)}/${rnd0(C.airbase)}/${rnd0(C.infra)}/${rnd0(C.surv)}, consumption ${consumption(s, fitted, s.missions)}/period.`, time: 0.5,
          fx: () => changed ? [['coord', -3, 'Re-tasking friction from changing the allocation']] : [],
          q: s => allocQuality(s, fitted, s.missions), apply: s => { s.alloc = fitted; s.draftAlloc = Object.assign({}, fitted); s.ctx.allocChanged = changed; s.reallocFree = false; } };
      };
      const errs = allocValid(s, s.draftAlloc);
      const custom = mk('custom', 'Commit custom plan from Mission Planning', 'Use the draft built in Mission Planning', s.draftAlloc);
      if (errs.length) custom.disabled = errs.join(' ');
      return [
        mk('surveillance', 'Allocate assets to surveillance', 'Both AWACS and reconnaissance aircraft, extra escorts', P.surveillance),
        mk('reserves', 'Maintain defensive reserves', 'Alert reserve on the ground that adds to coverage', P.reserves),
        mk('airbase', 'Allocate resources to airbase protection', 'Heavy QRA and GBAD at airbases', P.airbase),
        mk('contingency', 'Reserve assets for contingency requirements', 'Held reserve: no coverage, but faster recovery and incident mitigation', P.contingency),
        custom,
        Object.assign(mk('retain', 'Retain current allocation', 'Keep the committed plan', s.alloc), { fx: () => [] })
      ].map(o => Object.assign(o, { next: 'missions' }));
    }
  },
  missions: {
    type: 'decision', purpose: 'Selects which defensive mission categories are flown. Assets allocated to unselected missions stay idle; selected missions without assets are unsupported.', vars: ['resources', 'readiness'],
    custom: 'missions',
    info: s => `<p class="small muted">Tick the mission categories below, then confirm. Projected consumption with the draft set: <b>${consumption(s, s.alloc, s.draftMissions)}</b>/period.</p>`,
    options: s => {
      const none = !Object.values(s.draftMissions).some(Boolean);
      const unsupported = SCENARIO.missions.filter(m => s.draftMissions[m.id] && m.allocKeys.every(k => !s.alloc[k]));
      const qf = (m) => s => { let [q, why] = allocQuality(s, s.alloc, m); const un = SCENARIO.missions.filter(x => m[x.id] && x.allocKeys.every(k => !s.alloc[k])); q -= un.length * 6; return [clamp(q, 10, 95), why + (un.length ? ` ${un.length} unsupported mission(s) selected.` : '')]; };
      return [
        { id: 'confirm', label: 'Confirm selected mission set', desc: `${Object.values(s.draftMissions).filter(Boolean).length} of ${SCENARIO.missions.length} categories selected.`, time: 0.25, disabled: none ? 'Select at least one mission category.' : null,
          note: unsupported.length ? `Unsupported (no assets allocated): ${unsupported.map(m => m.label).join(', ')}` : null,
          q: qf(s.draftMissions), apply: s => { s.missions = Object.assign({}, s.draftMissions); } },
        { id: 'retain', label: 'Retain current mission set', desc: 'Keep the missions flown last period.', time: 0.1, q: qf(s.missions), apply: s => { s.draftMissions = Object.assign({}, s.missions); } }
      ].map(o => Object.assign(o, { next: 'exec' }));
    }
  },
  exec: {
    type: 'action', purpose: 'Issues the air tasking for this period. The simulation engine then resolves Red activity, injects and events.', vars: ['resources', 'readiness'],
    info: s => `<p class="small">Missions: ${SCENARIO.missions.filter(m => s.missions[m.id]).map(m => esc(m.label)).join(', ')}.</p><p class="small mono">${esc(fmtAlloc(s.alloc))}</p>`,
    options: s => [{ id: 'execute', label: `Execute air tasking for ${periodLabel(s.turn)}`, desc: 'Commit the plan. Events, injects and Red activity are processed next.', next: 'engine', apply: s => processTurn() }]
  },
  engine: {
    type: 'gate', purpose: 'The engine resolves Red activity (as Blue perceives it), scheduled and random injects and environmental events. Pending injects must be decided before adjudication.', vars: ['redActivity', 'escalation', 'sa'],
    info: s => {
      const e = s.ctx.engine; if (!e) return '<p class="muted">Not yet processed.</p>';
      const pend = s.injects.filter(i => i.status === 'pending');
      return `<ul class="small">${e.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${pend.length ? `<div class="constraint-box">${pend.length} inject decision(s) pending. Resolve them below or in Event Injects.</div>${pend.map(i => renderInjectCard(i, true)).join('')}` : ''}`;
    },
    options: s => { const pend = s.injects.filter(i => i.status === 'pending').length; return [{ id: 'forward', label: 'Forward results to the White Cell', desc: 'Submit the period’s results for adjudication.', next: 'white', disabled: pend ? `${pend} inject decision(s) must be resolved first.` : null }]; }
  },
  white: {
    type: 'decision', purpose: 'The neutral White Cell adjudicates the period using the transparent mission-effectiveness formula plus coverage, latency and uncertainty modifiers.', vars: ['readiness', 'intel', 'coord'],
    onEnter: s => adjudicate(),
    info: s => s.ctx.adj ? renderAdjudication(s.ctx.adj, true) : '',
    options: s => [
      { id: 'accept', label: 'Accept adjudication', desc: 'Accept the White Cell ruling.', time: 0, q: s => s.ctx.adj && s.ctx.adj.rnd < -3 ? [55, 'Accepted an outcome with unfavourable variance beyond tolerance.'] : [70, 'Accepted a sound adjudication.'], apply: s => finalizeAdjudication(false) },
      { id: 'dispute', label: 'Dispute outcome — request White Cell review', desc: 'The White Cell reviews the random-variance component (1 staff hour).', time: 1,
        q: s => s.ctx.adj && s.ctx.adj.rnd < -3 ? [72, 'A justified dispute: variance was beyond tolerance.'] : [45, 'An unjustified dispute consumed time.'], apply: s => finalizeAdjudication(true) }
    ].map(o => Object.assign(o, { next: 'update' }))
  },
  update: {
    type: 'info', purpose: 'Applies the adjudicated changes to every simulation variable, each with its explanation.', vars: VAR_KEYS.filter(k => !RED_VARS.includes(k)),
    info: s => s.ctx.deltas ? `<table class="data"><thead><tr><th>Variable</th><th class="num">Δ</th><th>Reason</th></tr></thead><tbody>${s.ctx.deltas.filter(d => !RED_VARS.includes(d[0]) && !d[0].startsWith('red')).map(d => `<tr><td>${esc(SCENARIO.variables[d[0]].short)}</td><td class="num ${d[1] >= 0 ? 'delta-up' : 'delta-down'}">${sign(d[1])}</td><td class="small">${esc(d[2])}</td></tr>`).join('')}</tbody></table>${s.ctx.applied ? '<p class="small c-green">Applied.</p>' : ''}` : '',
    options: s => [{ id: 'ack', label: 'Apply state update', next: 'eval', apply: s => applyStateUpdate() }]
  },
  eval: {
    type: 'info', purpose: 'Evaluates mission effectiveness by area against the period’s objectives.', vars: ['infra', 'readiness'],
    info: s => { const a = s.ctx.adj; if (!a) return ''; return `<p>Mission effectiveness <b>${a.me}</b> — ${esc(meBand(a.me))}.</p><table class="data"><thead><tr><th>Area</th><th class="num">Coverage</th><th class="num">Pressure</th><th class="num">Eff.</th></tr></thead><tbody>${Object.keys(a.C).map(k => `<tr><td>${areaLabel(k)}</td><td class="num">${rnd0(a.C[k])}</td><td class="num">${rnd0(a.P[k])}</td><td class="num">${rnd0(a.areaEff[k])}</td></tr>`).join('')}</tbody></table>${a.incidents.length ? `<p class="c-red small">Incidents: ${a.incidents.map(esc).join('; ')}</p>` : ''}`; },
    options: s => [{ id: 'ack', label: 'Acknowledge evaluation', next: 'objach' }]
  },
  objach: {
    type: 'info', purpose: 'Decision diamond, determined by the adjudicated outcome: objectives are achieved this period if effectiveness ≥ 60 with no civilian infrastructure incident.', vars: ['infra', 'escalation'],
    info: s => { const a = s.ctx.adj; if (!a) return ''; const ok = a.me >= 60 && !a.civInc; return `<p>Result: <b class="${ok ? 'c-green' : 'c-red'}">${ok ? 'YES — period objectives achieved' : 'NO — period objectives not achieved'}</b></p><p class="small muted">Effectiveness ${a.me} (threshold 60)${a.civInc ? '; civilian infrastructure incident occurred' : ''}.</p>`; },
    options: s => { const a = s.ctx.adj; const ok = a && a.me >= 60 && !a.civInc; return [{ id: 'ack', label: ok ? 'Confirm: objectives achieved' : 'Confirm: objectives not achieved', next: ok ? 'strat' : 'reassess', status: ok ? 'completed' : 'failed', apply: s => { s.ctx.objAchieved = ok; if (ok) s.stats.objMet++; else s.stats.objMissed++; } }]; }
  },
  reassess: {
    type: 'info', purpose: 'Reassesses why the period fell short.', vars: ['intel', 'sa'],
    info: s => { const a = s.ctx.adj; if (!a) return ''; const g = Object.keys(a.gap).filter(k => a.gap[k] > 0); return `<ul class="small"><li>Coverage gaps: ${g.length ? g.map(k => `${areaLabel(k)} (${rnd0(a.gap[k])})`).join(', ') : 'none'}.</li><li>Decision quality this period: ${rnd0(a.DQ)}.</li><li>${a.latency ? `Decision latency penalty: ${a.latency}.` : 'No latency penalty.'}</li><li>Random variance: ${sign(a.rnd)}.</li></ul>`; },
    options: s => [{ id: 'ack', label: 'Acknowledge reassessment', next: 'remain' }]
  },
  remain: {
    type: 'info', purpose: 'Examines remaining resources and readiness before deciding whether to continue.', vars: ['resources', 'readiness', 'morale'],
    info: s => { const av = available(s); return `<p>Resources <b>${rnd0(s.vars.resources)}</b> · readiness <b>${rnd0(s.vars.readiness)}</b> · morale <b>${rnd0(s.vars.morale)}</b>.</p><p class="small">Available multirole aircraft next period: ${av.mr}. Periods remaining: ${SCENARIO.turns - 1 - s.turn}.</p>`; },
    options: s => [{ id: 'ack', label: 'Acknowledge resource review', next: 'constraints' }]
  },
  constraints: {
    type: 'info', purpose: 'Evaluates operational, legal and civilian-safety constraints.', vars: ['escalation', 'infra'],
    info: s => `<ul class="small">${SCENARIO.constraints.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="small">Escalation stage ${stageOf(s.vars.escalation).n} (${esc(stageOf(s.vars.escalation).name)}). Constraint breaches so far: ${s.stats.breaches}.</p>`,
    options: s => [{ id: 'ack', label: 'Acknowledge constraints', next: 'cont' }]
  },
  cont: {
    type: 'decision', purpose: 'Mission continuation decision after a period that fell short.', vars: ['readiness', 'resources', 'escalation'],
    info: s => `<p class="small">Period ${s.turn + 1} of ${SCENARIO.turns}. ${lastTurn(s) ? '<b>This is the final period — the operation must now conclude.</b>' : ''}</p>`,
    options: s => {
      if (lastTurn(s)) return [{ id: 'terminate', label: 'Conclude the operation', desc: 'The 72-hour window is complete. Generate the After-Action Review.', next: 'aar', q: () => [70, 'Concluded at the end of the crisis window.'] }];
      return [
        { id: 'continue', label: 'Continue', desc: 'Continue with the current objectives into the next period.', time: 0.25, next: 'NEXT_CYCLE', fx: s => [['morale', s.ctx.adj && s.ctx.adj.me >= 50 ? 2 : -2, 'Persistence after a difficult period']],
          q: s => s.ctx.adj && s.ctx.adj.me >= 50 ? [68, 'Continuing was reasonable after a near-miss.'] : [48, 'Continued unchanged after a clearly ineffective period.'] },
        { id: 'revise', label: 'Revise objectives', desc: 'Return to Define Objectives at the start of the next period.', time: 0.5, next: 'NEXT_CYCLE_OBJ', fx: () => [['coord', 3, 'Refreshed commander’s intent']],
          q: s => s.ctx.adj && s.ctx.adj.me < 50 ? [76, 'Revising objectives after a poor period showed adaptation.'] : [58, 'Revision was not strictly necessary.'] },
        { id: 'reallocate', label: 'Reallocate resources', desc: 'Next period’s re-allocation carries no coordination friction.', time: 0.25, next: 'NEXT_CYCLE', apply: s => { s.reallocFree = true; },
          q: s => s.ctx.adj && gapScore(s.ctx.adj.gap) > 8 ? [78, 'Reallocation addressed clear coverage gaps.'] : [58, 'Reallocation had limited value without clear gaps.'] },
        { id: 'terminate', label: 'Terminate the mission', desc: 'End the operation now and generate the AAR (early termination).', time: 0, next: 'aar', fx: () => [['escalation', -5, 'Blue stands down operations']],
          q: s => stageOf(s.vars.escalation).n <= 2 ? [70, 'Terminated with escalation under control.'] : [30, 'Terminated while the crisis was still active.'], apply: s => { s.endedEarly = true; } }
      ];
    }
  },
  strat: {
    type: 'info', purpose: 'Evaluates Blue’s strategic position after a successful period.', vars: ['escalation', 'infra', 'morale'],
    info: s => { const v = s.vars; return `<p>Blue capability index <b>${blueCapIndex(v)}</b> vs estimated Red index <b>${redCapIndex(s.perceived.redActivity, s.perceived.redReadiness, 75)}</b>.</p><p class="small">Escalation stage ${stageOf(v.escalation).n}: ${esc(stageOf(v.escalation).name)}.</p>`; },
    options: s => [{ id: 'ack', label: 'Acknowledge strategic assessment', next: 'readiness' }]
  },
  readiness: {
    type: 'info', purpose: 'Assesses remaining force readiness for further cycles.', vars: ['readiness', 'resources', 'morale'],
    info: s => { const av = available(s); return `<p>Readiness ${rnd0(s.vars.readiness)} · resources ${rnd0(s.vars.resources)} · ${av.mr} multirole aircraft available.</p>`; },
    options: s => [{ id: 'ack', label: 'Acknowledge readiness assessment', next: 'another' }]
  },
  another: {
    type: 'decision', purpose: 'Determines whether another simulation cycle is required.', vars: ['escalation', 'readiness'],
    info: s => `<p class="small">Period ${s.turn + 1} of ${SCENARIO.turns} complete. ${lastTurn(s) ? '<b>The 72-hour window is complete.</b>' : ''}</p>`,
    options: s => {
      if (lastTurn(s)) return [{ id: 'conclude', label: 'Conclude the operation', desc: 'Generate the After-Action Review.', next: 'aar', q: () => [72, 'Concluded at the end of the crisis window.'] }];
      return [
        { id: 'next', label: 'Proceed to the next period', desc: `Begin ${periodLabel(s.turn + 1)}.`, time: 0, next: 'NEXT_CYCLE', q: () => [70, 'Continued the defensive mission.'] },
        { id: 'conclude', label: 'Conclude the operation early', desc: 'End the operation now (O6 met only if escalation is at stage ≤ 2).', next: 'aar',
          q: s => stageOf(s.vars.escalation).n <= 2 ? [74, 'Concluded early with the crisis de-escalated.'] : [35, 'Concluded early while the crisis was ongoing.'], apply: s => { s.endedEarly = true; } }
      ];
    }
  },
  aar: {
    type: 'action', purpose: 'Generates the After-Action Review from the complete decision and outcome record.', vars: [],
    info: s => '<p class="small">The AAR covers the executive summary, objectives, decisions, intelligence, resources, adversary, escalation, lessons and scoring.</p>',
    options: s => [{ id: 'generate', label: 'Generate After-Action Review', next: 'end', apply: s => concludeOperation() }]
  },
  end: {
    type: 'info', purpose: 'The simulation has ended. Review the AAR, analytics and timeline, or start a new simulation.', vars: [],
    info: s => '<p>Operation concluded.</p>', options: s => []
  }
};
function requestApply(s, bonus) {
  const g = s.ctx.gaps.find(x => x.id === s.ctx.focusGap);
  let b = bonus;
  if (g && !g.resolved) { g.resolved = true; s.stats.gapsResolved++; if (g.linked) b += 0.1; }
  s.ctx.intel.bonus = r1(s.ctx.intel.bonus + b);
}
function areaLabel(k) { return { airspace: 'Airspace', airbase: 'Airbases', infra: 'Infrastructure', surv: 'Surveillance' }[k] || k; }
function meBand(me) { const b = SCENARIO.scoring.meBands; return me >= b.decisive ? 'Decisive' : me >= b.effective ? 'Effective' : me >= b.partial ? 'Partially effective' : 'Ineffective'; }

/* =========================================================================
   9. DECISION PROCESSING & NAVIGATION
   ========================================================================= */
function getOptions(nodeId) { const d = DEC[nodeId]; return d ? d.options(S) : []; }

function submitDecision(nodeId, optId, opts = {}) {
  const s = S;
  if (!s || s.status === 'ended' && nodeId !== 'end') { if (!opts.silent) toast('The simulation has ended.', 'amber'); return false; }
  if (s.paused) { if (!opts.silent) toast('Simulation paused by the White Cell. Resume to make decisions.', 'amber'); return false; }
  if (s.active !== nodeId) { if (!opts.silent) toast('That node is not the active decision.', 'amber'); return false; }
  const def = DEC[nodeId];
  const o = def.options(s).find(x => x.id === optId);
  if (!o) return false;
  if (o.disabled) { if (!opts.silent) toast(o.disabled, 'amber'); return false; }
  let quality = null, why = '';
  if (o.q) { [quality, why] = o.q(s); if (opts.standing) { quality = Math.max(10, quality - 10); why += ' (Standing order applied without fresh assessment: −10.)'; } }
  const realMs = Date.now() - (s.nodeActivatedAt || Date.now());
  const fx = o.fx ? o.fx(s) : [];
  const time = opts.standing ? 0 : (o.time || 0);
  // record before apply so the quality reflects the state at decision time
  if (def.type === 'decision') {
    s.decisions.push({ turn: s.turn, h: r1(clockH()), node: nodeId, nodeLabel: FLOW_BY_ID[nodeId].label, option: optId, label: o.label, quality, why, time, realMs: opts.standing ? 0 : realMs, standing: !!opts.standing });
    if (opts.standing) s.stats.standing++;
  }
  fx.forEach(([k, d, r]) => applyDelta(k, d, r, `Decision · ${FLOW_BY_ID[nodeId].label}`));
  addHours(time);
  if (o.apply) o.apply(s);
  s.lastChoice[nodeId] = optId;
  s.nodes[nodeId] = o.status || 'completed';
  if (def.type === 'decision' && !opts.silent) logEvent(`${FLOW_BY_ID[nodeId].label}: ${o.label}`, 'blue', 'Blue Cell');
  if (s.status !== 'ended' || o.next === 'end') goTo(nodeId, o.next);
  delete UI.sel[nodeId];
  return true;
}

function goTo(from, to) {
  const s = S;
  if (!to) return;
  if (to === 'NEXT_CYCLE' || to === 'NEXT_CYCLE_OBJ') {
    const target = to === 'NEXT_CYCLE' ? 'assess' : 'obj';
    nextCycle(target);
    s.cyclePath = [from + '>' + target];
    activate(target);
    return;
  }
  s.cyclePath.push(from + '>' + to);
  activate(to);
}
function activate(id) {
  const s = S;
  s.active = id;
  s.nodes[id] = 'active';
  s.nodeActivatedAt = Date.now();
  const def = DEC[id];
  if (def.onEnter) def.onEnter(s);
  if (id === 'end') { s.nodes.end = 'completed'; return; }
  if (s.settings.autoInfo && def.type === 'info' && s.status !== 'ended') {
    const o = def.options(s)[0];
    if (o) submitDecision(id, o.id, { silent: true, auto: true });
  }
}
function nextCycle(target) {
  endTurn();
  S.turn++;
  beginTurn();
  FLOW.forEach(n => {
    if (n.id === 'start') return;
    if (n.id === 'obj' && target !== 'obj') return;
    S.nodes[n.id] = 'pending';
  });
}

/* =========================================================================
   10. TURN ENGINE
   ========================================================================= */
function beginTurn() {
  const s = S;
  s.hoursUsed = 0;
  s.ctx = freshCtx();
  // restore temporarily unavailable assets
  s.restores = s.restores.filter(r => {
    if (r.turn <= s.turn) { s.unavail[r.key] = Math.max(0, s.unavail[r.key] - r.n); logEvent(`${r.key.toUpperCase()} availability restored.`, 'green', 'System'); return false; }
    return true;
  });
  s.alloc = fitAlloc(s, s.alloc);
  // weather
  if (s.weatherOverride) { s.weather = SCENARIO.weather.find(w => w.id === s.weatherOverride); }
  else { const id = pickWeighted(Object.fromEntries(SCENARIO.weather.map(w => [w.id, w.p]))); s.weather = SCENARIO.weather.find(w => w.id === id); }
  // delayed reports arrive
  if (s.delayed.length) {
    s.delayed.forEach(r => { r.arrivedTurn = s.turn; r.h = r1(s.turn * 6); s.reports.push(r); logEvent(`Delayed report received: ${r.label} (originated ${periodLabel(r.turn)}).`, 'amber', 'Intelligence'); });
    s.delayed = [];
  }
  redPlan();
  genGaps();
  logEvent(`Period ${periodLabel(s.turn)} begins. Weather: ${s.weather.label}.`, 'info', 'System');
}

function processTurn() {
  const s = S, act = s.red.plan.action, c = s.ctx;
  const log = [];
  // Red activity as perceived through fog of war
  if (c.intel.detected && c.intel.reported) log.push(`Red activity observed: ${RA[c.intel.reported].label} (Blue assessment).`);
  else log.push('Unattributed Red activity in the boundary sector; no confident classification.');
  logEvent(log[0], 'red', 'Red Cell (as perceived)');
  // scheduled injects
  if (s.settings.autoInjects) {
    SCENARIO.injects.filter(i => i.scheduledTurn === s.turn && !s.fired[i.id]).forEach(i => { triggerInject(i.id, false); log.push(`${i.code}: ${i.title} triggered.`); });
  }
  // Unpredictable Red introduces additional uncertain events
  if (s.red.profile === 'Unpredictable' && rand() < 0.3) {
    const cand = SCENARIO.injects.filter(i => ['INJ01', 'INJ03'].includes(i.id) && !s.injects.some(x => x.id === i.id && x.turn === s.turn));
    if (cand.length) { const i = cand[Math.floor(rand() * cand.length)]; triggerInject(i.id, false); log.push(`${i.code}: ${i.title} (unscheduled) triggered.`); }
  }
  // random environmental / support events
  if (rand() < 0.3) { const ev = SCENARIO.randomEvents[Math.floor(rand() * SCENARIO.randomEvents.length)]; triggerRandomEvent(ev.id, false); log.push(`Event: ${ev.title}.`); }
  log.push(`Environment: ${s.weather.label} (suitability ${s.weather.suit}).`);
  c.engine = { log, processedAt: r1(clockH()) };
}

function adjudicate() {
  const s = S, c = s.ctx, W = SCENARIO.adjudicationWeights, v = s.vars;
  const dq = s.decisions.filter(d => d.turn === s.turn && d.quality != null).map(d => d.quality);
  const DQ = r1(dq.length ? avg(dq) : 60);
  const RR = r1(v.readiness * 0.6 + v.resources * 0.4);
  let IC = v.intel; const notes = [];
  if (c.intel.accepted && !c.intel.accurate) { IC = r1(IC * 0.6); notes.push('Accepted intelligence proved inaccurate: intelligence term ×0.6.'); }
  const CO = v.coord, ES = weatherSuit(s);
  const terms = { DQ: r1(DQ * W.decisionQuality), RR: r1(RR * W.resourceReadiness), IC: r1(IC * W.intelConfidence), CO: r1(CO * W.coordination), ES: r1(ES * W.environment) };
  const base = r1(terms.DQ + terms.RR + terms.IC + terms.CO + terms.ES);
  const C = coverage(s, s.alloc, s.missions, { withAnticipation: true });
  const P = truePressure(s);
  const gap = gapsOf(C, P);
  const gs = gapScore(gap);
  const covMod = r1(gs > 0 ? -gs * 1.0 : 3);
  const overrun = r1(Math.max(0, s.hoursUsed - 6));
  const latency = r1(-2 * overrun);
  const U = r1(4 + (100 - IC) / 8);
  const rnd = r1((rand() + rand() - 1) * U);
  const me = clamp(r1(base + covMod + latency + rnd));
  const areaEff = {}; Object.keys(C).forEach(k => { areaEff[k] = clamp(r1(me + (C[k] - P[k]) * 0.4)); });
  // weighted-probability incidents
  const held = s.alloc.reserveMode === 'held' && reserveCount(s) >= 3;
  const pInfra = r1(clamp((gap.infra / 100) * 1.2 + (me < 45 ? 0.08 : 0), 0, 0.85) * (held ? 0.6 : 1) * 100) / 100;
  const pAir = r1(clamp(gap.airspace / 90, 0, 0.8) * (held ? 0.7 : 1) * 100) / 100;
  const civInc = rand() < pInfra, airInc = rand() < pAir;
  const incidents = [];
  if (civInc) incidents.push('Civilian infrastructure disruption in an under-covered sector');
  if (airInc) incidents.push('Airspace incursion not intercepted');
  if (c.profileCorrect) notes.push('Correct anticipation of Red behaviour: coverage ×1.06.');
  if (overrun) notes.push(`Decision cycle overran by ${overrun} h: latency penalty ${latency}.`);
  if (held) notes.push('Held contingency reserve reduced incident probabilities.');
  c.adj = { turn: s.turn, DQ, RR, IC, CO, ES, terms, base, C, P, gap, covMod, overrun, latency, U, rnd, me, areaEff, pInfra, pAir, civInc, airInc, incidents, notes, disputed: false, action: s.red.plan.action, profile: s.red.profile };
}
function finalizeAdjudication(disputed) {
  const s = S, a = s.ctx.adj;
  if (disputed) {
    s.stats.disputes++;
    a.disputed = true;
    if (a.rnd < -3) {
      const old = a.rnd; a.rnd = 0;
      a.me = clamp(r1(a.base + a.covMod + a.latency));
      Object.keys(a.C).forEach(k => { a.areaEff[k] = clamp(r1(a.me + (a.C[k] - a.P[k]) * 0.4)); });
      a.disputeResult = `Upheld: random variance ${sign(old)} exceeded the ±3 tolerance and was reset to 0. Revised effectiveness ${a.me}.`;
    } else a.disputeResult = `Rejected: random variance ${sign(a.rnd)} was within tolerance; the original ruling stands.`;
    logEvent(`Dispute reviewed — ${a.disputeResult}`, 'white', 'White Cell');
  }
  s.adjudications.push(a);
  if (a.civInc) s.stats.civInc++;
  if (a.airInc) s.stats.airInc++;
  if (a.overrun) { s.stats.overruns++; s.stats.overrunHours = r1(s.stats.overrunHours + a.overrun); }
  logEvent(`White Cell adjudication: effectiveness ${a.me} (${meBand(a.me)}).${a.incidents.length ? ' Incidents: ' + a.incidents.join('; ') + '.' : ''}`, a.me >= 60 ? 'green' : a.me >= 45 ? 'amber' : 'red', 'White Cell');
  s.ctx.deltas = computeStateDeltas(a);
}
function computeStateDeltas(a) {
  const s = S, v = s.vars, act = RA[a.action], D = [];
  const add = (k, d, r) => { d = r1(d); if (d) D.push([k, d, r]); };
  const committed = committedMR(s.alloc);
  const pm = s.posture === 'surge' ? 1.3 : s.posture === 'maintain' ? 0.75 : 1;
  const res = reserveCount(s);
  const avLog = available(s).log;
  // readiness
  add('readiness', -(committed / 24) * 8 * pm, `Sortie generation (${committed} multirole committed, ${s.posture} posture)`);
  add('readiness', s.alloc.reserveMode === 'held' ? res * 0.6 : res * 0.25, `Reserve recovery (${res} aircraft, ${s.alloc.reserveMode} reserve)`);
  add('readiness', s.posture === 'surge' ? -3 : s.posture === 'maintain' ? 5 : 0, `Generation posture: ${s.posture}`);
  if (s.priority === 'readiness') add('readiness', 3, 'Readiness priority');
  add('readiness', (avLog / 4) * 1.2, `Logistics support (${avLog} units available)`);
  if (a.overrun) add('readiness', -a.overrun * 0.5, 'Decision latency disrupted the generation cycle');
  // resources
  const cons = consumption(s);
  add('resources', -cons, 'Mission consumption this period');
  add('resources', 1.8 * avLog, `Logistics resupply (${avLog} units)`);
  // intel & SA
  add('intel', v.intel > 75 ? -7 : -5, 'Information ageing');
  add('sa', v.sa > 75 ? -7 : -4, 'Situational awareness decay');
  add('sa', a.C.surv / 25, `Surveillance coverage (${rnd0(a.C.surv)})`);
  // coordination
  add('coord', a.me >= 60 ? 2 : -2, a.me >= 60 ? 'Effective period reinforced coordination' : 'Ineffective period strained coordination');
  if (act.coordHit) add('coord', -act.coordHit * (1 - a.C.surv / 150), 'Red electronic interference');
  // infrastructure
  if (a.gap.infra > 0) add('infra', -a.gap.infra * 0.25, `Infrastructure coverage gap (${rnd0(a.gap.infra)})`);
  else add('infra', v.infra < 85 ? 3 : 1, 'Infrastructure adequately covered — recovery');
  if (a.civInc) add('infra', -10, 'Civilian infrastructure incident');
  // morale
  add('morale', (a.me - 60) / 6, `Mission outcome (effectiveness ${a.me})`);
  if (s.posture === 'surge') add('morale', -2, 'Surge fatigue');
  if (a.overrun) add('morale', -2, 'Decision latency frustrated units');
  if (a.airInc) add('morale', -4, 'Unintercepted airspace incursion');
  if (a.civInc) add('morale', -4, 'Civilian infrastructure incident');
  // escalation
  add('escalation', act.esc * (act.esc > 0 ? v.redActivity / 55 : 1), `Red activity: ${act.label}`);
  if (s.intent === 'deterrence') add('escalation', 1, 'Deterrence intent in force');
  if (s.intent === 'restraint') add('escalation', -1, 'Restraint intent in force');
  if (s.threatAssessed === 'high') add('escalation', 1, 'High alert posture');
  if (a.civInc) add('escalation', 6, 'Civilian safety event');
  if (a.airInc) add('escalation', 3, 'Unintercepted incursion');
  if (!a.civInc && !a.airInc && (a.action === 'standdown' || v.redActivity < 40)) add('escalation', -2, 'Low activity with no incidents eased tension');
  if (a.me >= 70 && s.intent !== 'deterrence' && !a.civInc && !a.airInc) add('escalation', -1, 'Effective, measured defence stabilised the situation');
  // red (hidden)
  if (a.me >= 70) add('redActivity', -3, 'Blue defensive effectiveness deterred Red');
  else if (gapScore(a.gap) > 20) add('redActivity', 3, 'Red perceived gaps in Blue coverage');
  add('redReadiness', -act.intensity * 6, `Red activity intensity (${act.label})`);
  add('redReadiness', a.action === 'standdown' ? 8 : 2, 'Red rest and recovery');
  add('redResources', -act.intensity * 5 + 3, 'Red sustainment');
  if (act.confGain) add('redConfidence', act.confGain, 'Red reconnaissance');
  add('redConfidence', -(a.C.surv - 50) / 10, 'Blue surveillance denies Red information');
  return D;
}
function applyStateUpdate() {
  const s = S, c = s.ctx;
  if (c.applied || !c.deltas) return;
  c.deltas.forEach(([k, d, r]) => applyDelta(k, d, r, 'White Cell adjudication'));
  c.applied = true;
  s.stats.consumed = r1(s.stats.consumed + consumption(s));
}
function snapshot(initial = false) {
  const s = S, a = initial ? null : s.ctx.adj;
  const committed = committedMR(s.alloc), av = available(s);
  return {
    turn: initial ? -1 : s.turn, label: initial ? 'H+00' : hLabel((s.turn + 1) * 6),
    vars: Object.assign({}, s.vars), perceived: Object.assign({}, s.perceived),
    me: a ? a.me : null, dq: a ? a.DQ : null,
    consumption: initial ? 0 : consumption(s), utilisation: av.mr ? r1(committed / av.mr * 100) : 0,
    blueCap: blueCapIndex(s.vars), redCapTrue: redCapIndex(s.vars.redActivity, s.vars.redReadiness, s.red.resources),
    redCapEst: redCapIndex(s.perceived.redActivity, s.perceived.redReadiness, 75),
    stage: stageOf(s.vars.escalation).n, hours: initial ? 0 : s.hoursUsed
  };
}
function endTurn() {
  const s = S;
  // expire unresolved injects
  s.injects.filter(i => i.status === 'pending').forEach(i => expireInject(i));
  // unresolved gaps
  s.stats.gapsUnresolved += s.ctx.gaps.filter(g => !g.resolved).length;
  if (reserveCount(s) >= 3) s.stats.reserveTurns++;
  const a = s.ctx.adj;
  if (a && gapScore(a.gap) < 6) s.stats.efficientTurns++;
  if (a) s.history.push(snapshot());
}
function concludeOperation() {
  const s = S;
  if (s.ctx.adj && !s.history.some(h => h.turn === s.turn)) endTurn();
  s.status = 'ended';
  s.paused = false;
  s.aar = generateAAR();
  logEvent(`Operation concluded at ${hLabel(clockH())}${s.endedEarly ? ' (early)' : ''}. After-Action Review generated.`, 'white', 'White Cell');
  UI.view = 'aar';
}

/* =========================================================================
   11. INJECT & EVENT ENGINE
   ========================================================================= */
const INJ_BY_ID = Object.fromEntries(SCENARIO.injects.map(i => [i.id, i]));
function triggerInject(id, manual) {
  const s = S, def = INJ_BY_ID[id];
  let truth;
  if (def.truthMode === 'redProfile') truth = rand() < (def.truthByProfile[s.red.profile] ?? 0.6) ? 'genuine' : 'exploit';
  else truth = pickWeighted(Object.fromEntries(def.truths.map(t => [t.id, t.p])));
  const inst = { uid: `${id}-${s.turn}-${s.injects.length}`, id, turn: s.turn, h: r1(clockH()), status: 'pending', manual: !!manual, truth, choice: null, outcome: null, quality: null };
  if (def.onTrigger) {
    Object.entries(def.onTrigger.unavail).forEach(([k, n]) => { s.unavail[k] += n; s.restores.push({ key: k, n, turn: s.turn + def.onTrigger.turns }); });
    s.alloc = fitAlloc(s, s.alloc);
  }
  s.injects.push(inst);
  s.fired[id] = (s.fired[id] || 0) + 1;
  logEvent(`${def.code} — ${def.title}${manual ? ' (manual White Cell inject)' : ''}. Decision required.`, 'amber', manual ? 'White Cell' : 'Scenario');
  return inst;
}
function applySpecials(list, reason) {
  const s = S;
  (list || []).forEach(sp => {
    const p = sp.split(':');
    if (p[0] === 'cov') s.ctx.mods.cov[p[1]] *= parseFloat(p[2]);
    else if (p[0] === 'covAll') Object.keys(s.ctx.mods.cov).forEach(k => { s.ctx.mods.cov[k] *= parseFloat(p[1]); });
    else if (p[0] === 'redShift') { if (rand() < parseFloat(p[2])) setRedProfile(p[1], reason); }
    else if (p[0] === 'redConf') applyDelta('redConfidence', parseFloat(p[1]), reason, 'Red Cell');
    else if (p[0] === 'breach') { s.stats.breaches++; logEvent(`Constraint breach recorded: ${reason}.`, 'red', 'White Cell'); }
    else if (p[0] === 'civInc') { s.stats.civInc++; }
    else if (p[0] === 'deesc') s.stats.deesc++;
    else if (p[0] === 'gapResolved') { const g = s.ctx.gaps.find(x => !x.resolved); if (g) { g.resolved = true; s.stats.gapsResolved++; } }
    else if (p[0] === 'weather') { s.weather = SCENARIO.weather.find(w => w.id === p[1]); }
    else if (p[0] === 'unavail') { const n = parseInt(p[2], 10); s.unavail[p[1]] += n; s.restores.push({ key: p[1], n, turn: s.turn + parseInt(p[3], 10) }); s.alloc = fitAlloc(s, s.alloc); }
  });
}
function applyEffects(effects, reason, source) { Object.entries(effects || {}).forEach(([k, d]) => applyDelta(k, d, reason, source)); }
function resolveInject(uid, optId, opts = {}) {
  const s = S;
  if (s.paused && !opts.force) { toast('Simulation paused by the White Cell.', 'amber'); return false; }
  if (s.status === 'ended') return false;
  const inst = s.injects.find(i => i.uid === uid);
  if (!inst || inst.status !== 'pending') return false;
  const def = INJ_BY_ID[inst.id];
  const o = def.options.find(x => x.id === optId);
  if (!o) return false;
  const q = o.quality.byTruth && o.quality.byTruth[inst.truth] != null ? o.quality.byTruth[inst.truth] : o.quality.default;
  const reason = `${def.code} decision: ${o.label}`;
  applyEffects(o.effects, reason, def.code);
  applySpecials(o.specials, reason);
  addHours(o.time || 0);
  const out = (o.outcomes && (o.outcomes[inst.truth] || o.outcomes.any)) || null;
  if (out) { applyEffects(out.effects, `${def.code} outcome: ${out.note || ''}`, def.code); applySpecials(out.specials, `${def.code} outcome`); }
  if (def.intelEvent) { s.stats.intelTotal++; if ((o.correctFor || []).includes(inst.truth)) s.stats.intelCorrect++; }
  inst.status = 'resolved'; inst.choice = optId; inst.quality = q; inst.outcome = out ? out.note : 'Decision implemented.'; inst.resolvedH = r1(clockH());
  s.decisions.push({ turn: s.turn, h: r1(clockH()), node: 'inject', injectId: inst.id, nodeLabel: `${def.code} ${def.title}`, option: optId, label: o.label, quality: q, why: `Ground truth: ${def.truths.find(t => t.id === inst.truth).label}. ${out && out.note ? out.note : ''}`, time: o.time || 0, realMs: Date.now() - (s.nodeActivatedAt || Date.now()), standing: false });
  logEvent(`${def.code} resolved — ${o.label}. ${inst.outcome}`, q >= 65 ? 'green' : q >= 50 ? 'amber' : 'red', 'Blue Cell');
  return true;
}
function expireInject(inst) {
  const s = S, def = INJ_BY_ID[inst.id], nd = def.noDecision || {};
  applyEffects(nd.effects, `${def.code}: no decision taken`, def.code);
  applySpecials(nd.specials, `${def.code}: no decision taken`);
  if (def.intelEvent) s.stats.intelTotal++;
  inst.status = 'expired'; inst.quality = 25; inst.outcome = nd.note || 'No decision taken.';
  s.decisions.push({ turn: s.turn, h: r1(clockH()), node: 'inject', injectId: inst.id, nodeLabel: `${def.code} ${def.title}`, option: 'none', label: 'No decision (expired)', quality: 25, why: inst.outcome, time: 0, realMs: 0, standing: true });
  logEvent(`${def.code} expired without a decision. ${inst.outcome}`, 'red', 'White Cell');
}
function triggerRandomEvent(id, manual) {
  const ev = SCENARIO.randomEvents.find(e => e.id === id);
  applyEffects(ev.effects, `Event: ${ev.title}`, manual ? 'White Cell' : 'Scenario');
  applySpecials(ev.specials, ev.title);
  logEvent(`${ev.title}: ${ev.text}${manual ? ' (triggered by White Cell)' : ''}`, ev.sev, manual ? 'White Cell' : 'Scenario');
  if (manual) S.interventions.push({ turn: S.turn, h: r1(clockH()), what: `Triggered event: ${ev.title}` });
}

/* =========================================================================
   12. STANDING-ORDERS TURN ADVANCE
   ========================================================================= */
const STANDING_AVOID = { suff: ['request', 'flag', 'delay'], cmd: ['return'], risk: ['delay', 'further'], cont: ['terminate', 'revise'], another: ['conclude'], white: ['dispute'] };
function standingChoice(nodeId) {
  const opts = getOptions(nodeId).filter(o => !o.disabled);
  if (!opts.length) return null;
  const avoid = STANDING_AVOID[nodeId] || [];
  const last = S.lastChoice[nodeId];
  if (last && !avoid.includes(last) && opts.some(o => o.id === last)) return last;
  const ok = opts.find(o => !avoid.includes(o.id));
  return (ok || opts[0]).id;
}
function advanceTurn() {
  const s = S;
  if (s.status === 'ended') return toast('The simulation has ended.', 'amber');
  if (s.paused) return toast('Simulation paused. Resume before advancing.', 'amber');
  const startTurn = s.turn; let guard = 0, n = 0;
  while (s.status !== 'ended' && s.turn === startTurn && guard++ < 120) {
    s.injects.filter(i => i.status === 'pending').forEach(i => expireInject(i));
    const id = s.active;
    const choice = standingChoice(id);
    if (!choice) break;
    const def = DEC[id];
    if (submitDecision(id, choice, { standing: def.type === 'decision', silent: true })) n++;
    else break;
  }
  logEvent(`Standing orders applied to complete ${periodLabel(startTurn)} (${n} steps).`, 'white', 'White Cell');
  toast(`Turn advanced on standing orders (${n} steps).`, 'blue');
  commit();
}

/* =========================================================================
   13. AFTER-ACTION REVIEW
   ========================================================================= */
function evaluateObjectives(s = S, final = true) {
  const adjs = s.adjudications; const v = s.vars;
  const airAvg = adjs.length ? r1(avg(adjs.map(a => a.areaEff.airspace))) : null;
  const peak = stageOf(s.stats.maxEsc).n, stg = stageOf(v.escalation).n;
  const completed = adjs.length >= SCENARIO.turns;
  return [
    { id: 'O1', ok: airAvg != null && airAvg >= 60, detail: airAvg == null ? 'No periods executed yet.' : `Average airspace effectiveness ${airAvg}.` },
    { id: 'O2', ok: v.readiness >= 60, detail: `Readiness ${rnd0(v.readiness)}.` },
    { id: 'O3', ok: v.infra >= 70 && s.stats.civInc === 0, detail: `Infrastructure ${rnd0(v.infra)}; civilian incidents ${s.stats.civInc}.` },
    { id: 'O4', ok: stg <= 3 && peak <= 4, detail: `Final stage ${stg}; peak stage ${peak}.` },
    { id: 'O5', ok: v.resources >= 35, detail: `Resources ${rnd0(v.resources)}.` },
    { id: 'O6', ok: completed || (final && s.endedEarly && stg <= 2), detail: completed ? 'Defence sustained through H+72.' : s.endedEarly ? `Concluded early at ${hLabel((s.turn + 1) * 6)} with escalation stage ${stg}.` : `In progress (${adjs.length} of ${SCENARIO.turns} periods executed).` }
  ].map(o => Object.assign({}, SCENARIO.objectives.find(x => x.id === o.id), o));
}
function computeScores(s = S) {
  const st = s.stats, v = s.vars;
  const dqs = s.decisions.filter(d => d.quality != null).map(d => d.quality);
  const decision = r1(dqs.length ? avg(dqs) : 0);
  const intelAcc = st.intelTotal ? st.intelCorrect / st.intelTotal : 0;
  const gapRes = st.gapsOpened ? st.gapsResolved / st.gapsOpened : 0;
  const intel = r1(clamp(intelAcc * 60 + gapRes * 20 + v.intel * 0.2));
  const periods = Math.max(1, s.adjudications.length);
  const resource = r1(clamp((st.reserveTurns / periods) * 40 + v.resources * 0.3 + (st.efficientTurns / periods) * 30));
  // Early termination: each unplayed period counts as 55 if the crisis was de-escalated (stage ≤ 2), otherwise 0.
  const played = s.adjudications.map(a => a.me);
  const unplayed = s.endedEarly ? Math.max(0, SCENARIO.turns - played.length) : 0;
  const fillVal = stageOf(v.escalation).n <= 2 ? 55 : 0;
  const mission = r1(played.length ? (played.reduce((x, y) => x + y, 0) + unplayed * fillVal) / (played.length + unplayed) : 0);
  const civil = r1(clamp(v.infra * 0.6 + clamp(100 - st.civInc * 25) * 0.25 + clamp(100 - st.breaches * 34) * 0.15));
  const escalation = r1(clamp(100 - st.maxEsc * 0.45 - v.escalation * 0.45 + (st.deesc ? 10 : 0) + 9));
  const W = SCENARIO.scoring.composite;
  const composite = r1(decision * W.decision + intel * W.intel + resource * W.resource + mission * W.mission + civil * W.civil + escalation * W.escalation);
  return { decision, intel, resource, mission, civil, escalation, composite, parts: { intelAcc: r1(intelAcc * 100), gapRes: r1(gapRes * 100), periods } };
}
function grade(x) { return x >= 85 ? 'Outstanding' : x >= 72 ? 'Proficient' : x >= 60 ? 'Competent' : x >= 45 ? 'Developing' : 'Unsatisfactory'; }
function generateAAR() {
  const s = S, st = s.stats, v = s.vars;
  const objs = evaluateObjectives(s, true);
  const sc = computeScores(s);
  const decs = s.decisions.filter(d => d.quality != null);
  const best = [...decs].sort((a, b) => b.quality - a.quality).slice(0, 5);
  const worst = [...decs].filter(d => d.quality < 50).sort((a, b) => a.quality - b.quality).slice(0, 6);
  const delays = s.decisions.filter(d => ['delay'].includes(d.option) || (d.node === 'inject' && d.option === 'pause') || d.option === 'none');
  const meList = s.adjudications.map(a => a.me);
  const avgMe = r1(avg(meList));
  const bestP = s.adjudications.reduce((b, a) => (!b || a.me > b.me ? a : b), null);
  const worstP = s.adjudications.reduce((b, a) => (!b || a.me < b.me ? a : b), null);
  const inj1 = s.injects.find(i => i.id === 'INJ01'), inj6 = s.injects.find(i => i.id === 'INJ06');
  const lessons = [];
  const L = (sev, text) => lessons.push({ sev, text });
  if (st.intelTotal && st.intelCorrect / st.intelTotal < 0.6) L(90, `Validate intelligence before acting on it: only ${st.intelCorrect} of ${st.intelTotal} intelligence judgements were correct. Use verification and explicit confidence levels when sources conflict.`);
  if (st.overruns >= 2 || st.delays >= 2) L(85, `Decision latency was costly: the cycle overran ${st.overruns} time(s) (${st.overrunHours} h total) and ${st.delays} explicit delay(s) ceded the initiative. Set decision deadlines within each six-hour period.`);
  if (st.civInc > 0) L(95, `Civilian infrastructure protection failed ${st.civInc} time(s). Keep infrastructure coverage proportional to Red pressure and respond quickly to civil-authority alerts.`);
  if (stageOf(st.maxEsc).n >= 4) L(88, `Escalation reached stage ${stageOf(st.maxEsc).n}. Measured posture, positive identification and diplomatic off-ramps are needed to keep the crisis below sustained confrontation.`);
  if (inj6 && inj6.choice !== 'deescalate') L(70, 'A diplomatic de-escalation opportunity was not taken up. Evaluate off-ramps against Red’s likely response rather than defaulting to the current posture.');
  if (st.profileTotal && st.profileCorrect / st.profileTotal < 0.5) L(75, `Red behaviour was anticipated correctly in only ${st.profileCorrect} of ${st.profileTotal} periods. Track Red behaviour over time and update the assessment as indicators change.`);
  if (v.resources < 35) L(80, `Resources ended at ${rnd0(v.resources)}. Match ISR surges and mission sets to sustainment capacity; preserve reserves for later periods.`);
  if (s.adjudications.length && st.reserveTurns / s.adjudications.length < 0.5) L(72, 'Reserves were thin in most periods, which reduced flexibility against surprise. Hold a minimum reserve of three multirole aircraft.');
  if (st.breaches > 0) L(92, `${st.breaches} constraint breach(es) were recorded. Civilian safety and lawful command authority are binding constraints, not trade-offs.`);
  if (st.standing > decs.length * 0.4) L(60, 'Heavy reliance on standing orders reduced decision quality. Fresh assessment each period pays off when the situation is changing.');
  if (avgMe >= 65) L(50, `An integrated cycle of intelligence, risk and allocation decisions sustained average effectiveness of ${avgMe}. Preserve this discipline under pressure.`);
  if (st.gapsOpened && st.gapsResolved / st.gapsOpened < 0.3) L(65, `Only ${st.gapsResolved} of ${st.gapsOpened} intelligence gaps were resolved. Prioritise the gap most linked to Red’s likely course of action.`);
  const fill = ['Maintain a shared Common Operational Picture: coordination multiplies every other capability.', 'Make uncertainty explicit in every brief so that risk decisions are informed.', 'Re-evaluate priorities each period rather than carrying them forward by default.', 'Balance immediate coverage against force sustainability across the full crisis window.', 'Use the White Cell rationale to understand how much of each outcome came from decisions and how much from variance.'];
  lessons.sort((a, b) => b.sev - a.sev);
  let i = 0; while (lessons.length < 5) lessons.push({ sev: 0, text: fill[i++] });
  const stg = stageOf(v.escalation);
  return {
    generatedAt: new Date().toISOString(), periods: s.adjudications.length, endedEarly: s.endedEarly, finalH: (s.turn + 1) * 6,
    final: Object.assign({}, v), objectives: objs, scores: sc,
    exec: `Operation IRON SHIELD ran for ${s.adjudications.length} of ${SCENARIO.turns} six-hour periods${s.endedEarly ? ' and was concluded early' : ''}. Red began with ${/^[AEIOU]/.test(s.red.profileLog[0].to) ? 'an' : 'a'} ${s.red.profileLog[0].to} profile and ended ${s.red.profile} after ${s.red.profileLog.length - 1} behaviour shift(s). Blue achieved ${objs.filter(o => o.ok).length} of ${objs.length} scenario objectives with average mission effectiveness of ${avgMe}${bestP ? ` (best ${bestP.me} in ${periodLabel(bestP.turn)}, worst ${worstP.me} in ${periodLabel(worstP.turn)})` : ''}. Escalation ended at stage ${stg.n} (${stg.name}) and peaked at stage ${stageOf(st.maxEsc).n}. ${st.civInc ? `${st.civInc} civilian infrastructure incident(s) occurred.` : 'No civilian infrastructure incident occurred.'} The composite performance score is ${sc.composite}/100 (${grade(sc.composite)}).`,
    best: best.map(d => ({ when: periodLabel(d.turn), node: d.nodeLabel, label: d.label, q: d.quality, why: d.why })),
    worst: worst.map(d => ({ when: periodLabel(d.turn), node: d.nodeLabel, label: d.label, q: d.quality, why: d.why })),
    delays: { count: st.delays, overruns: st.overruns, overrunHours: st.overrunHours, items: delays.map(d => ({ when: periodLabel(d.turn), node: d.nodeLabel, label: d.label })) },
    intel: [
      `${st.intelCorrect} of ${st.intelTotal} intelligence judgements were correct (${sc.parts.intelAcc}%).`,
      `${st.gapsOpened} intelligence gaps were identified; ${st.gapsResolved} were resolved and ${st.gapsUnresolved} remained unresolved at period close.`,
      inj1 ? `Contradictory reporting (INJECT 01): ${inj1.status === 'resolved' ? `handled by “${INJ_BY_ID.INJ01.options.find(o => o.id === inj1.choice).label}” (quality ${inj1.quality}); the ${inj1.truth === 'sigint' ? 'signals' : 'imagery'} report was correct.` : 'not resolved by decision.'}` : 'INJECT 01 (contradictory reports) did not occur.',
      `${s.reports.filter(r => r.delayed).length} report(s) arrived late and ${s.reports.filter(r => !r.truth).length} report(s) were misleading (fog of war).`,
      `Umpire ground-truth views used: ${st.umpireViews}.`
    ],
    resource: [
      `A reserve of three or more aircraft was held in ${st.reserveTurns} of ${s.adjudications.length} periods.`,
      `Total resources consumed: ${st.consumed}. Final resource availability ${rnd0(v.resources)}; final readiness ${rnd0(v.readiness)}.`,
      `Allocation was efficient (coverage gap score < 6) in ${st.efficientTurns} of ${s.adjudications.length} periods.`
    ],
    adversary: [
      `Red behaviour profile was correctly anticipated in ${st.profileCorrect} of ${st.profileTotal} assessments.`,
      `Threat level was correctly assessed in ${st.threatCorrect} of ${st.threatTotal} periods.`,
      `Red profile sequence: ${s.red.profileLog.map(p => `${p.to} (${periodLabel(p.turn)})`).join(' → ')}.`,
      `Red actions by period: ${s.red.history.map(h => `${h.turn + 1}:${RA[h.action].label}`).join('; ')}.`
    ],
    escalation: [
      `Escalation moved from 20 to ${rnd0(v.escalation)} (stage ${stg.n}); peak ${rnd0(st.maxEsc)} (stage ${stageOf(st.maxEsc).n}).`,
      inj6 ? `Diplomatic initiative (INJECT 06): ${inj6.status === 'resolved' ? `“${INJ_BY_ID.INJ06.options.find(o => o.id === inj6.choice).label}” — Red ${inj6.truth === 'genuine' ? 'was prepared to reciprocate' : 'sought to exploit a pause'}.` : 'lapsed without a decision.'}` : 'No diplomatic initiative occurred.',
      `De-escalation recommendations made: ${st.deesc}. Constraint breaches: ${st.breaches}. Unintercepted incursions: ${st.airInc}.`
    ],
    lessons: lessons.slice(0, 5).map(l => l.text)
  };
}

/* =========================================================================
   14. UI RENDERING
   ========================================================================= */
const ICONS = {
  dashboard: '<path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"/>',
  flow: '<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="15" y="9" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><path d="M6 8v8M9 5.5h3a3 3 0 0 1 3 3v3"/>',
  intel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/><circle cx="12" cy="12" r="1"/>',
  mission: '<path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="4"/>',
  blue: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  red: '<path d="M12 2l3 7h7l-5.5 4.5 2 7.5L12 16.5 5.5 21l2-7.5L2 9h7z"/>',
  white: '<path d="M12 3v18M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>',
  inject: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  timeline: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  aar: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h6"/>',
  pause: '<rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  step: '<path d="M5 4l10 8-10 8zM18 4v16"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>'
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const NAV = [
  { group: 'Command' },
  { id: 'dashboard', label: 'Command Dashboard', icon: 'dashboard' },
  { id: 'flow', label: 'Decision Flowchart', icon: 'flow' },
  { id: 'intel', label: 'Intelligence', icon: 'intel' },
  { id: 'mission', label: 'Mission Management', icon: 'mission' },
  { group: 'Cells' },
  { id: 'blue', label: 'Blue Cell', icon: 'blue', cls: 'cell-blue' },
  { id: 'red', label: 'Red Cell', icon: 'red', cls: 'cell-red' },
  { id: 'white', label: 'White Cell', icon: 'white', cls: 'cell-white' },
  { group: 'Control & review' },
  { id: 'injects', label: 'Event Injects', icon: 'inject' },
  { id: 'timeline', label: 'Timeline', icon: 'timeline' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics' },
  { id: 'aar', label: 'After-Action Review', icon: 'aar' }
];

function commit() { save(); render(); }

function render() {
  renderTop(); renderNav(); renderRight(); renderView();
}
function renderTop() {
  const s = S, st = stageOf(s.vars.escalation);
  const status = s.status === 'ended' ? 'ended' : s.paused ? 'paused' : 'running';
  $('#topbar').innerHTML = `
    <div class="brand"><div class="brand-mark">${icon('shield')}</div><div><div class="brand-title">${esc(SCENARIO.name)}</div><div class="brand-sub">AIR WARFARE DECISION-MAKING SIMULATOR · FICTIONAL</div></div></div>
    <div class="top-stats">
      <div class="top-stat keep"><span class="k">Sim time</span><span class="v">${clockLabel()} · ${hLabel(clockH())}</span></div>
      <div class="top-stat opt-hide"><span class="k">Period</span><span class="v">${s.turn + 1}/${SCENARIO.turns} · ${periodLabel(s.turn)}</span></div>
      <div class="top-stat keep"><span class="k">Status</span><span class="v"><span class="pill ${status}">${status.toUpperCase()}</span></span></div>
      <div class="top-stat keep"><span class="k">Escalation</span><span class="v"><span class="pill esc-pill" data-stage="${st.n}" title="${esc(st.name)}">Stage ${st.n}<span class="esc-name"> · ${esc(st.name)}</span></span></span></div>
    </div>
    <div class="top-actions">
      <button class="btn rp-toggle" data-action="toggleRP" title="Toggle battlefield panel">${icon('panel')}</button>
      <button class="btn ${s.paused ? 'warn' : ''}" data-action="togglePause" ${s.status === 'ended' ? 'disabled' : ''} title="Pause or resume the simulation">${icon(s.paused ? 'play' : 'pause')}<span class="lbl">${s.paused ? 'Resume' : 'Pause'}</span></button>
      <button class="btn" data-action="advanceTurn" ${s.status === 'ended' || s.paused ? 'disabled' : ''} title="Complete this period using standing orders">${icon('step')}<span class="lbl">Advance turn</span></button>
      <button class="btn danger" data-action="resetScenario" title="Restart this scenario with the same seed and settings">${icon('reset')}<span class="lbl">Reset</span></button>
      <button class="btn" data-action="newSimulation" title="Start a new simulation with new settings">${icon('plus')}<span class="lbl">New simulation</span></button>
    </div>`;
}
function renderNav() {
  const pendingInj = S.injects.filter(i => i.status === 'pending').length;
  $('#sidebar').innerHTML = NAV.map(n => n.group ? `<div class="nav-group">${n.group}</div>` :
    `<button class="nav-item ${n.cls || ''} ${UI.view === n.id ? 'active' : ''}" data-action="nav" data-view="${n.id}" title="${esc(n.label)}">${icon(n.icon)}<span class="lbl">${esc(n.label)}</span>${n.id === 'injects' && pendingInj ? `<span class="badge">${pendingInj}</span>` : ''}${n.id === 'blue' && S.status !== 'ended' ? '<span class="badge" style="background:var(--blue);color:#fff">1</span>' : ''}</button>`).join('') +
    `<div class="side-foot">Seed ${S.seed}<br>Progress saved automatically in this browser.<br>All data fictional and abstract.</div>`;
}
function alertsList() {
  const s = S, v = s.vars, out = [];
  if (s.paused) out.push(['amber', 'Simulation paused by the White Cell.']);
  if (s.status === 'ended') out.push(['blue', 'Operation concluded — After-Action Review available.']);
  const pend = s.injects.filter(i => i.status === 'pending');
  if (pend.length) out.push(['amber', `${pend.length} inject decision(s) pending.`]);
  if (s.hoursUsed > 6) out.push(['red', `Decision cycle overrun: ${r1(s.hoursUsed - 6)} h beyond the 6-hour period.`]);
  else if (s.hoursUsed > 4.5 && s.status !== 'ended') out.push(['amber', `Decision time: ${r1(s.hoursUsed)} of 6 staff hours used.`]);
  if (v.readiness < 60) out.push(['red', `Readiness ${rnd0(v.readiness)} below the airbase-availability threshold.`]);
  if (v.resources < 40) out.push(['amber', `Resources low (${rnd0(v.resources)}).`]);
  if (v.infra < 70) out.push(['red', `Infrastructure protection ${rnd0(v.infra)} below 70.`]);
  if (stageOf(v.escalation).n >= 4) out.push(['red', `Escalation stage ${stageOf(v.escalation).n}: ${stageOf(v.escalation).name}.`]);
  if (v.intel < 55) out.push(['amber', `Low intelligence confidence (${rnd0(v.intel)}).`]);
  const a = s.adjudications[s.adjudications.length - 1];
  if (a && a.incidents.length && a.turn === s.turn - 1) out.push(['red', `Last period: ${a.incidents.join('; ')}.`]);
  if (!out.length) out.push(['green', 'No critical alerts.']);
  return out;
}
function renderRight() {
  const s = S;
  const vars = VAR_KEYS.map(k => {
    const red = RED_VARS.includes(k); const val = red ? s.perceived[k] : s.vars[k];
    return `<div class="rp-var" title="${esc(SCENARIO.variables[k].label)}${red ? ' (Blue estimate)' : ''}"><span>${esc(SCENARIO.variables[k].short)}${red ? ' <span class="dim">est.</span>' : ''}</span><span class="v">${rnd0(val)}</span><div class="bar ${red ? 'red' : barClass(k, val)}"><i style="width:${val}%"></i></div></div>`;
  }).join('');
  const pend = s.injects.filter(i => i.status === 'pending');
  const active = s.status !== 'ended' ? `<button class="pending-item" data-action="openNode" data-node="${s.active}"><div class="t">${esc(FLOW_BY_ID[s.active].label)}</div><div class="s">Active flowchart node · ${esc(DEC[s.active].type)}</div></button>` : '';
  $('#rightpanel').innerHTML = `
    <div class="rp-section"><h4>Battlefield state <span class="dim tiny">${hLabel(clockH())}</span></h4>${vars}</div>
    <div class="rp-section"><h4>Alerts</h4>${alertsList().map(([c, t]) => `<div class="alert ${c}">${esc(t)}</div>`).join('')}</div>
    <div class="rp-section"><h4>Pending decisions</h4>${active}${pend.map(i => `<button class="pending-item" data-action="nav" data-view="injects"><div class="t">${esc(INJ_BY_ID[i.id].code)} · ${esc(INJ_BY_ID[i.id].title)}</div><div class="s">Inject · ${INJ_BY_ID[i.id].significance} significance</div></button>`).join('') || (active ? '' : '<p class="small muted">None.</p>')}</div>
    <div class="rp-section"><h4>Recent events</h4><ul class="feed">${s.events.slice(-6).reverse().map(feedItem).join('')}</ul></div>`;
}
function feedItem(e) { return `<li class="sev-${e.sev}"><div class="meta"><span>${hLabel(e.h)} · ${esc(e.source)}</span><span>P${e.turn + 1}</span></div>${esc(e.text)}</li>`; }

function renderView() {
  const main = $('#main');
  main.classList.toggle('flush', UI.view === 'flow');
  const fn = { dashboard: viewDashboard, flow: viewFlow, intel: viewIntel, mission: viewMission, blue: viewBlue, red: viewRed, white: viewWhite, injects: viewInjects, timeline: viewTimeline, analytics: viewAnalytics, aar: viewAAR }[UI.view] || viewDashboard;
  destroyCharts();
  main.innerHTML = fn();
  if (UI.view === 'flow') initFlow();
  if (UI.view === 'analytics') drawCharts();
  if (UI.view === 'dashboard') drawMiniCharts();
}
function head(title, sub, right = '') { return `<div class="view-head"><div><h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${right ? `<div class="btn-row">${right}</div>` : ''}</div>`; }
function pausedBanner() { return S.paused ? `<div class="banner amber">Simulation paused by the White Cell. Decisions are locked until it resumes. <button class="btn sm warn" data-action="togglePause">Resume</button></div>` : ''; }
function endedBanner() { return S.status === 'ended' ? `<div class="banner blue">Operation concluded. Composite score ${S.aar ? S.aar.scores.composite : '—'}/100. <button class="btn sm primary" data-action="nav" data-view="aar">Open AAR</button></div>` : ''; }

/* ---------- variable card ---------- */
function varDeltaSinceLast(k) {
  const h = S.history[S.history.length - 1]; if (!h) return 0;
  const red = RED_VARS.includes(k);
  return r1((red ? S.perceived[k] : S.vars[k]) - (red ? h.perceived[k] : h.vars[k]));
}
function varCard(k) {
  const meta = SCENARIO.variables[k], red = RED_VARS.includes(k);
  const val = red ? S.perceived[k] : S.vars[k];
  const st = statusOf(k, val); const d = varDeltaSinceLast(k);
  return `<div class="card var-card ${meta.side === 'red' ? 'red' : meta.side === 'white' ? 'white' : 'blue'}">
    <div class="var-top"><span class="var-label">${esc(meta.label)}${red ? ' (est.)' : ''}</span><span class="status-tag ${st.cls}">${esc(st.label)}</span></div>
    <div class="var-value">${rnd0(val)}${red ? ` <span class="band">±${S.perceived.band}</span>` : ''}</div>
    <div class="bar ${red ? 'red' : barClass(k, val)}"><i style="width:${val}%"></i></div>
    <div class="var-foot"><span class="${d > 0 ? 'delta-up' : d < 0 ? 'delta-down' : 'delta-flat'}">${sign(d)} since last period</span><button class="btn sm ghost" data-action="explainVar" data-k="${k}">Why?</button></div>
  </div>`;
}
function ladder() {
  const cur = stageOf(S.vars.escalation).n, peak = stageOf(S.stats.maxEsc).n;
  return `<div class="ladder">${SCENARIO.escalationStages.map(st => `<div class="rung s${st.n} ${st.n === cur ? 'current' : ''} ${st.n <= peak && st.n !== cur ? 'past' : ''}"><span class="n">${st.n}</span><span>${esc(st.name)}</span><span class="tiny dim">${st.n === cur ? `▲ now (${rnd0(S.vars.escalation)})` : st.n === peak ? 'peak' : `≥${st.min}`}</span></div>`).join('')}</div>
  <p class="tiny muted" style="margin-top:8px">De-escalation pathway: restraint intent, positive identification, reduced exposure, effective non-provocative defence, Red stand-downs and diplomatic initiatives (INJECT 06) all lower escalation. It never rises automatically.</p>`;
}
function objectivesCard(final = false) {
  const objs = evaluateObjectives(S, final);
  return objs.map(o => `<div class="obj-row"><span class="id">${o.id}</span><div><div>${esc(o.title)}</div><div class="tiny muted">${esc(o.criterion)} — ${esc(o.detail)}</div></div><span class="pill ${o.ok ? 'green' : S.status === 'ended' ? 'red' : 'amber'}">${o.ok ? 'On track' : S.status === 'ended' ? 'Missed' : 'At risk'}</span></div>`).join('').replace(/On track/g, S.status === 'ended' ? 'Achieved' : 'On track');
}
function inventoryTable() {
  const av = available(S), a = S.alloc, res = reserveCount(S);
  const rows = [
    ['Multirole aircraft', 24, av.mr, committedMR(a), res],
    ['AWACS aircraft', 2, av.awacs, a.awacs, av.awacs - a.awacs],
    ['Tanker aircraft', 2, av.tanker, a.tanker, av.tanker - a.tanker],
    ['Reconnaissance aircraft', 2, av.recce, a.recce, av.recce - a.recce],
    ['Ground-based air defence', 4, av.gbad, a.gbadBase + a.gbadInfra, av.gbad - a.gbadBase - a.gbadInfra],
    ['Logistics support units', 4, av.log, av.log, 0]
  ];
  return `<div class="table-wrap"><table class="data"><thead><tr><th>Asset</th><th class="num">Total</th><th class="num">Avail.</th><th class="num">Cmtd.</th><th class="num">Res.</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Dashboard ---------- */
function viewDashboard() {
  const s = S, a = s.adjudications[s.adjudications.length - 1];
  return head('Command Dashboard', `${esc(SCENARIO.classification)} · ${esc(SCENARIO.locations.blueState)} (Blue) vs ${esc(SCENARIO.locations.redState)} (Red) · ${esc(SCENARIO.locations.disputed)}`) + pausedBanner() + endedBanner() + `
  <div class="grid g3">
    <div class="card blue span2">
      <div class="card-head"><h3>Current situation</h3><span class="pill blue no-dot">Period ${s.turn + 1} of ${SCENARIO.turns}</span></div>
      <div class="grid g2">
        <dl class="kv">
          <dt>Period</dt><dd>${periodLabel(s.turn)}</dd>
          <dt>Simulation time</dt><dd>${clockLabel()} (${hLabel(clockH())})</dd>
          <dt>Staff hours used</dt><dd>${r1(s.hoursUsed)} / 6</dd>
          <dt>Weather</dt><dd>${esc(s.weather.label)} (${s.weather.suit})</dd>
          <dt>Commander’s intent</dt><dd>${esc(s.intent || '—')}</dd>
          <dt>Mission priority</dt><dd>${esc(s.priority || '—')}</dd>
          <dt>Generation posture</dt><dd>${esc(s.posture)}</dd>
          <dt>Assessed Red profile</dt><dd>${esc(s.profileAssessed || '—')}</dd>
        </dl>
        <div>
          <div class="section-label" style="margin-top:0">Active decision</div>
          ${s.status === 'ended' ? '<p>Operation concluded.</p>' : `<p style="font-size:16px;font-weight:600">${esc(FLOW_BY_ID[s.active].label)}</p><p class="small muted">${esc(DEC[s.active].purpose)}</p>
          <div class="btn-row"><button class="btn primary" data-action="nav" data-view="blue">Decide in Blue Cell</button><button class="btn" data-action="openNode" data-node="${s.active}">Show in flowchart</button></div>`}
          <div class="section-label">Last adjudication</div>
          ${a ? `<p><span class="var-value" style="font-size:20px">${a.me}</span> <span class="muted">${meBand(a.me)} · ${periodLabel(a.turn)}</span></p><p class="small muted">${a.incidents.length ? esc(a.incidents.join('; ')) : 'No incidents.'}</p>` : '<p class="small muted">No period adjudicated yet.</p>'}
        </div>
      </div>
    </div>
    <div class="card white"><div class="card-head"><h3>Escalation ladder</h3></div>${ladder()}</div>
  </div>
  <div class="section-label">Simulation variables</div>
  <div class="grid g5">${VAR_KEYS.map(varCard).join('')}</div>
  <div class="grid g3" style="margin-top:14px">
    <div class="card"><div class="card-head"><h3>Readiness and effectiveness trend</h3></div><div class="chart-box" id="miniTrend"></div></div>
    <div class="card"><div class="card-head"><h3>Scenario objectives</h3><span class="card-sub">Provisional</span></div>${objectivesCard()}</div>
    <div class="card"><div class="card-head"><h3>Blue force availability</h3></div>${inventoryTable()}</div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-head"><h3>Simulation event feed</h3><span class="card-sub">${s.events.length} events</span></div><div class="scroll-y"><ul class="feed">${s.events.slice(-25).reverse().map(feedItem).join('')}</ul></div></div>`;
}

/* ---------- Decision card (shared) ---------- */
function fxChip(k, d) {
  const meta = SCENARIO.variables[k];
  const name = meta ? meta.short : k;
  const good = meta ? (meta.polarity > 0 ? d > 0 : d < 0) : d > 0;
  return `<span class="fx ${good ? 'good' : 'bad'}">${esc(name)} ${sign(d)}</span>`;
}
function miniVars(keys) {
  return `<div class="mini-vars">${keys.map(k => { const red = RED_VARS.includes(k); const v = red ? S.perceived[k] : S.vars[k]; return `<div class="mini-var"><div class="row"><span class="muted">${esc(SCENARIO.variables[k].short)}${red ? ' est.' : ''}</span><span class="mono">${rnd0(v)}</span></div><div class="bar ${red ? 'red' : barClass(k, v)}"><i style="width:${v}%"></i></div></div>`; }).join('')}</div>`;
}
function renderDecisionCard(nodeId, ctxName) {
  const s = S, def = DEC[nodeId], node = FLOW_BY_ID[nodeId];
  const isActive = s.active === nodeId && s.status !== 'ended';
  const status = s.nodes[nodeId];
  const past = s.decisions.filter(d => d.node === nodeId).slice(-6).reverse();
  const outs = EDGES.filter(e => e.from === nodeId);
  let html = `<div class="node-title"><div><div class="node-phase">${esc(node.phase)} · ${esc(def.type)}</div><h3>${esc(node.label)}</h3></div><span class="pill ${({ active: 'blue', completed: 'green', failed: 'red', reassess: 'amber' })[status] || 'white'}">${esc(status === 'reassess' ? 'Reassessment required' : status)}</span></div>
  <p class="small">${esc(def.purpose)}</p>`;
  if (def.vars && def.vars.length) html += `<div class="section-label">Relevant variables</div>${miniVars(def.vars)}`;
  html += `<div class="section-label">Situation</div><div class="info-box">${def.info(s)}</div>`;
  if (nodeId === 'missions' && isActive) {
    html += `<div class="section-label">Mission categories</div><div class="checklist">${SCENARIO.missions.map(m => { const assets = m.allocKeys.reduce((t, k) => t + (s.alloc[k] || 0), 0); return `<label class="check"><input type="checkbox" data-change="toggleMission" data-m="${m.id}" ${s.draftMissions[m.id] ? 'checked' : ''} ${s.paused ? 'disabled' : ''}><div><div>${esc(m.label)}</div><div class="tiny muted">${esc(m.assets)} · ${assets} allocated</div>${s.draftMissions[m.id] && !assets ? '<div class="warn">Unsupported — no assets allocated</div>' : ''}${!s.draftMissions[m.id] && assets ? '<div class="warn">Assets allocated but idle</div>' : ''}</div></label>`; }).join('')}</div>`;
  }
  if (isActive) {
    const opts = def.options(s);
    const sel = UI.sel[nodeId] || (opts.length === 1 && !opts[0].disabled ? opts[0].id : null);
    html += `<div class="section-label">${def.type === 'decision' ? 'Available decisions & consequences' : 'Action'}</div><div class="options">${opts.map(o => {
      const fx = o.fx ? o.fx(s) : [];
      return `<button class="opt ${sel === o.id ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}" data-action="selOpt" data-node="${nodeId}" data-opt="${esc(o.id)}" ${o.disabled ? 'aria-disabled="true"' : ''}>
        <div class="opt-head"><span class="opt-label">${esc(o.label)}</span>${o.time != null ? `<span class="opt-time">${r1(o.time)} h</span>` : ''}</div>
        ${o.desc ? `<div class="opt-desc">${esc(o.desc)}</div>` : ''}
        ${fx.length ? `<div class="opt-fx">${fx.map(f => fxChip(f[0], f[1])).join('')}</div>` : ''}
        ${o.note ? `<div class="opt-note">${esc(o.note)}</div>` : ''}
        ${o.disabled ? `<div class="opt-dis">${esc(o.disabled)}</div>` : ''}
      </button>`;
    }).join('')}</div>
    ${def.type === 'decision' ? '<p class="tiny muted" style="margin-top:8px">Shown: immediate effects and time cost. Decision quality is scored against ground truth by the White Cell and is revealed in adjudication and the AAR.</p>' : ''}
    <div class="decision-foot"><button class="btn primary" data-action="submit" data-node="${nodeId}" ${!sel || s.paused ? 'disabled' : ''}>Submit decision</button>
    ${s.lastChoice[nodeId] && opts.some(o => o.id === s.lastChoice[nodeId] && !o.disabled) && def.type === 'decision' ? `<button class="btn" data-action="repeat" data-node="${nodeId}" ${s.paused ? 'disabled' : ''}>Repeat previous (${esc(opts.find(o => o.id === s.lastChoice[nodeId]).label.slice(0, 28))}…)</button>` : ''}
    ${s.paused ? '<span class="small c-amber">Paused</span>' : ''}</div>`;
    if (nodeId === 'alloc') html += `<p class="small" style="margin-top:8px"><a href="#" data-action="nav" data-view="mission">Open Mission Management</a> to build a custom allocation.</p>`;
  } else if (status === 'pending') {
    html += `<p class="small muted" style="margin-top:10px">This node is pending. It becomes active when the flow reaches it.</p>`;
  }
  if (outs.length > 1 || outs.some(e => e.kind)) html += `<div class="section-label">Branches from this node</div><ul class="small">${outs.map(e => `<li>${esc(e.label || 'Next')} → ${esc(FLOW_BY_ID[e.to].label)}${s.cyclePath.includes(e.from + '>' + e.to) ? ' <span class="c-blue">(taken this period)</span>' : ''}</li>`).join('')}</ul>`;
  if (past.length) html += `<div class="section-label">Decision history at this node</div><table class="data"><tbody>${past.map(d => `<tr><td class="nowrap mono tiny">P${d.turn + 1}</td><td class="small">${esc(d.label)}${d.standing ? ' <span class="dim">(standing)</span>' : ''}</td><td class="num">${s.status === 'ended' || d.turn < s.turn ? d.quality ?? '' : '·'}</td></tr>`).join('')}</tbody></table><p class="tiny dim">Quality is shown for completed periods only.</p>`;
  return html;
}
function renderInjectCard(inst, compact) {
  const def = INJ_BY_ID[inst.id], s = S;
  const pending = inst.status === 'pending';
  return `<div class="card amber" style="margin-top:10px">
    <div class="card-head"><h3>${esc(def.code)} · ${esc(def.title)}</h3><span class="pill ${pending ? 'amber' : inst.status === 'expired' ? 'red' : 'green'}">${esc(inst.status)}</span></div>
    <p class="small">${esc(def.description)}</p>
    <dl class="kv small"><dt>Time of occurrence</dt><dd>${hLabel(inst.h)} (${periodLabel(inst.turn)})</dd><dt>Intelligence reliability</dt><dd>${def.reliability}%</dd><dt>Operational significance</dt><dd>${esc(def.significance)}</dd><dt>Trigger</dt><dd>${inst.manual ? 'Manual (White Cell)' : 'Automatic'}</dd></dl>
    ${def.constraint ? `<div class="constraint-box">${esc(def.constraint)}</div>` : ''}
    ${pending ? `<div class="section-label">Available decisions</div><div class="options">${def.options.map(o => `<button class="opt" data-action="resolveInject" data-uid="${inst.uid}" data-opt="${o.id}" ${s.paused ? 'disabled' : ''}><div class="opt-head"><span class="opt-label">${esc(o.label)}</span><span class="opt-time">${r1(o.time || 0)} h</span></div><div class="opt-desc">${esc(o.desc || '')}</div><div class="opt-fx">${Object.entries(o.effects || {}).map(([k, d]) => fxChip(k, d)).join('')}${(o.specials || []).map(sp => `<span class="fx neutral">${esc(specialLabel(sp))}</span>`).join('')}</div></button>`).join('')}</div><p class="tiny muted">The outcome depends on ground truth, which is revealed after the decision. If no decision is taken, the inject expires at period end with penalties.</p>`
    : `<p class="small"><b>Decision:</b> ${esc(inst.choice ? def.options.find(o => o.id === inst.choice).label : 'None')} · quality ${inst.quality}</p><p class="small"><b>Outcome:</b> ${esc(inst.outcome)}</p><p class="small muted">Ground truth: ${esc(def.truths.find(t => t.id === inst.truth).label)}</p>`}
  </div>`;
}
function specialLabel(sp) {
  const p = sp.split(':');
  return { cov: `${areaLabel(p[1])} coverage ×${p[2]}`, covAll: `All coverage ×${p[1]}`, deesc: 'De-escalation recommended', gapResolved: 'Resolves an intel gap', breach: 'Constraint breach' }[p[0]] || sp;
}

/* ---------- Flowchart view ---------- */
function viewFlow() {
  return `<div class="flow-wrap">
    <div class="flow-toolbar">
      <button class="btn icon" data-action="zoom" data-z="0.8" title="Zoom in">${icon('plus')}</button>
      <button class="btn icon" data-action="zoom" data-z="1.25" title="Zoom out">${icon('minus')}</button>
      <button class="btn sm" data-action="fitView" title="Fit to screen">${icon('fit')} Fit</button>
      <button class="btn sm" data-action="resetView" title="Reset view to the active node">Reset view</button>
      <span class="sep"></span>
      <button class="btn sm ${UI.highlight ? 'on' : ''}" data-action="toggleHighlight">Highlight path</button>
      <button class="btn sm ${UI.showHistory ? 'on' : ''}" data-action="toggleHistory">Decision history</button>
      <button class="btn sm ${UI.showAlt ? 'on' : ''}" data-action="toggleAlt">Alternative branches</button>
      <label class="toggle small" title="Automatically acknowledge information-only nodes"><input type="checkbox" data-change="autoInfo" ${S.settings.autoInfo ? 'checked' : ''}> Auto-acknowledge info nodes</label>
      <div class="legend"><span><i class="lg-pending"></i>Pending</span><span><i class="lg-active"></i>Active</span><span><i class="lg-completed"></i>Completed</span><span><i class="lg-failed"></i>Failed</span><span><i class="lg-reassess"></i>Reassessment required</span></div>
    </div>
    <div class="flow-body">
      <div class="flow-canvas" id="flowCanvas">
        <svg id="flowSvg" role="img" aria-label="Interactive decision flowchart"></svg>
        <div class="flow-turn">P${S.turn + 1}/${SCENARIO.turns} · ${periodLabel(S.turn)} · ${hLabel(clockH())}</div>
        <div class="flow-hint">Drag to pan · scroll to zoom · click a node</div>
        <div class="flow-history" ${UI.showHistory ? '' : 'hidden'}>${historyPanel()}</div>
      </div>
      <aside class="flow-panel" id="flowPanel">${renderDecisionCard(UI.flowSelected || S.active)}</aside>
    </div>
  </div>`;
}
function historyPanel() {
  const d = S.decisions.slice().reverse();
  return `<div class="card-head" style="margin-bottom:6px"><b>Decision history</b><span class="dim tiny">${d.length} decisions</span></div>${d.length ? `<table class="data"><tbody>${d.slice(0, 80).map(x => `<tr><td class="mono tiny nowrap">P${x.turn + 1} ${hLabel(x.h)}</td><td><div class="tiny muted">${esc(x.nodeLabel)}</div>${esc(x.label)}${x.standing ? ' <span class="dim">(standing)</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No decisions yet.</p>'}`;
}
function wrapLabel(label, max = 22) {
  const words = label.split(' '); const lines = []; let cur = '';
  words.forEach(w => { if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
  if (cur) lines.push(cur);
  return lines;
}
function nodeShape(n) {
  if (n.shape === 'diamond') return `<polygon class="shape" points="${n.x},${n.y - 50} ${n.x + 105},${n.y} ${n.x},${n.y + 50} ${n.x - 105},${n.y}"/>`;
  if (n.shape === 'hex') return `<polygon class="shape" points="${n.x - 92},${n.y - 32} ${n.x + 92},${n.y - 32} ${n.x + 110},${n.y} ${n.x + 92},${n.y + 32} ${n.x - 92},${n.y + 32} ${n.x - 110},${n.y}"/>`;
  if (n.shape === 'term') return `<rect class="shape" x="${n.x - 75}" y="${n.y - 22}" width="150" height="44" rx="22"/>`;
  return `<rect class="shape" x="${n.x - 95}" y="${n.y - 27}" width="190" height="54" rx="7"/>`;
}
function buildFlowSVG() {
  const s = S;
  const taken = new Set(s.cyclePath);
  const onPath = new Set(); s.cyclePath.forEach(e => { const [a, b] = e.split('>'); onPath.add(a); onPath.add(b); });
  const phases = [
    { x: 300, y: 205, w: 240, h: 245, t: 'Intelligence' }, { x: 55, y: 295, w: 220, h: 275, t: 'Intel gap loop' }, { x: 300, y: 615, w: 240, h: 335, t: 'Assessment' },
    { x: 640, y: 210, w: 240, h: 245, t: 'Planning' }, { x: 640, y: 485, w: 240, h: 160, t: 'Execution' }, { x: 640, y: 665, w: 240, h: 245, t: 'Adjudication' },
    { x: 385, y: 1065, w: 230, h: 395, t: 'Reassessment' }, { x: 905, y: 1065, w: 230, h: 290, t: 'Consolidation' }
  ];
  let out = `<defs>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#4a5f80"/></marker>
    <marker id="arrT" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#4d8fe0"/></marker>
    <marker id="arrL" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#e3a63b"/></marker>
  </defs>`;
  out += phases.map(p => `<rect class="phase-box" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10"/><text class="phase-label" x="${p.x + 8}" y="${p.y + 14}">${p.t}</text>`).join('');
  EDGES.forEach(e => {
    const id = e.from + '>' + e.to; const isT = taken.has(id);
    const isAlt = !!e.kind && e.kind !== 'branch';
    const cls = ['fedge', 'kind-' + (e.kind || 'main'), isT ? 'taken' : '', UI.highlight && !isT ? 'dimmed' : '', !UI.showAlt && isAlt && !isT ? 'hidden-alt' : ''].join(' ');
    const d = 'M' + e.pts.map(p => p.join(',')).join(' L');
    out += `<path class="${cls}" d="${d}" marker-end="url(#${isT ? (e.kind === 'loop' ? 'arrL' : 'arrT') : 'arr'})"/>`;
    if (e.label) out += `<text class="elabel ${e.cls || ''} ${!UI.showAlt && isAlt && !isT ? 'hidden-alt' : ''}" x="${e.lx}" y="${e.ly}">${esc(e.label)}</text>`;
  });
  FLOW.forEach(n => {
    const st = s.nodes[n.id];
    const cls = ['fnode', 'st-' + st, UI.flowSelected === n.id ? 'selected' : '', UI.highlight && !onPath.has(n.id) && st !== 'active' ? 'dimmed' : ''].join(' ');
    const lines = wrapLabel(n.label, n.shape === 'diamond' ? 16 : 24);
    const ty = n.y - (lines.length - 1) * 7.5 + 4.5;
    const count = s.decisions.filter(d => d.node === n.id).length;
    out += `<g class="${cls}" data-node="${n.id}" tabindex="0" role="button" aria-label="${esc(n.label)} — ${st}">${nodeShape(n)}
      ${lines.map((l, i) => `<text x="${n.x}" y="${ty + i * 15}" text-anchor="middle">${esc(l)}</text>`).join('')}
      <circle class="badge-dot" cx="${n.shape === 'diamond' ? n.x + 70 : n.shape === 'term' ? n.x + 62 : n.x + 82}" cy="${n.shape === 'diamond' ? n.y - 26 : n.y - (n.shape === 'term' ? 12 : n.shape === 'hex' ? 22 : 18)}" r="4.5"/>
      ${count ? `<text x="${n.x - (n.shape === 'diamond' ? 70 : 84)}" y="${n.y - (n.shape === 'diamond' ? 22 : 14)}" style="font-size:9.5px;fill:#7f93b2" text-anchor="start">×${count}</text>` : ''}
    </g>`;
  });
  return out;
}
function initFlow() {
  const svg = $('#flowSvg'); if (!svg) return;
  svg.innerHTML = buildFlowSVG();
  if (!UI.vb) fitVB(true);
  applyVB();
  bindFlowInteractions(svg);
}
function refreshFlow() {
  const svg = $('#flowSvg'); if (!svg) return;
  svg.innerHTML = buildFlowSVG();
  $('#flowPanel').innerHTML = renderDecisionCard(UI.flowSelected || S.active);
  const hp = $('.flow-history'); if (hp) { hp.innerHTML = historyPanel(); hp.hidden = !UI.showHistory; }
}
function applyVB() { const svg = $('#flowSvg'); if (svg && UI.vb) svg.setAttribute('viewBox', `${UI.vb.x} ${UI.vb.y} ${UI.vb.w} ${UI.vb.h}`); }
function canvasAspect() { const c = $('#flowCanvas'); return c && c.clientHeight ? c.clientWidth / c.clientHeight : 1.4; }
function fitVB(focusActive) {
  const asp = canvasAspect();
  if (focusActive) {
    const n = FLOW_BY_ID[S.active]; const h = 760, w = h * asp;
    UI.vb = { x: n.x - w / 2, y: Math.max(-20, n.y - h / 2), w, h };
    return;
  }
  const B = FLOW_BOUNDS; let w = B.w + 40, h = B.h + 40;
  if (w / h < asp) w = h * asp; else h = w / asp;
  UI.vb = { x: B.x - 20 - (w - B.w - 40) / 2, y: B.y - 20 - (h - B.h - 40) / 2, w, h };
}
function zoomVB(f, cx, cy) {
  const vb = UI.vb; if (!vb) return;
  const nw = clamp(vb.w * f, 300, 4000); const k = nw / vb.w; const nh = vb.h * k;
  if (cx == null) { cx = vb.x + vb.w / 2; cy = vb.y + vb.h / 2; }
  UI.vb = { x: cx - (cx - vb.x) * k, y: cy - (cy - vb.y) * k, w: nw, h: nh };
  applyVB(); saveUI();
}
function bindFlowInteractions(svg) {
  let drag = null, moved = false;
  const pt = (ev) => { const r = svg.getBoundingClientRect(); return { x: UI.vb.x + (ev.clientX - r.left) / r.width * UI.vb.w, y: UI.vb.y + (ev.clientY - r.top) / r.height * UI.vb.h }; };
  svg.addEventListener('pointerdown', ev => { drag = { x: ev.clientX, y: ev.clientY, vb: Object.assign({}, UI.vb) }; moved = false; });
  svg.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) { moved = true; try { svg.setPointerCapture(ev.pointerId); } catch (e) { } svg.classList.add('dragging'); }
    const r = svg.getBoundingClientRect();
    UI.vb = Object.assign({}, drag.vb, { x: drag.vb.x - dx / r.width * drag.vb.w, y: drag.vb.y - dy / r.height * drag.vb.h });
    applyVB();
  });
  const end = (ev) => {
    if (drag && !moved) {
      const g = ev.target.closest && ev.target.closest('.fnode');
      if (g) { UI.flowSelected = g.dataset.node; refreshFlow(); }
    }
    if (moved) saveUI();
    drag = null; svg.classList.remove('dragging');
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointerleave', () => { if (drag && moved) saveUI(); drag = null; svg.classList.remove('dragging'); });
  svg.addEventListener('wheel', ev => { ev.preventDefault(); const p = pt(ev); zoomVB(ev.deltaY > 0 ? 1.12 : 0.89, p.x, p.y); }, { passive: false });
  svg.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest('.fnode')) { ev.preventDefault(); UI.flowSelected = ev.target.closest('.fnode').dataset.node; refreshFlow(); } });
}

/* ---------- Intelligence view ---------- */
function copMap() {
  const s = S, L = SCENARIO.locations, a = s.alloc, m = s.missions;
  const C = coverage(s, a, m, { planning: true });
  const rep = s.ctx.intel.reported;
  const unc = 20 + (100 - s.vars.sa) * 0.7;
  const sectors = { probe: [360, 170], surge: [390, 210], ew: [420, 130], uavrecon: [330, 250], infra: [320, 110], standdown: [470, 220], feint: [380, 290] };
  const recent = s.reports.filter(r => r.turn >= s.turn - 1);
  return `<svg viewBox="0 0 600 380" role="img" aria-label="Abstract common operational picture">
    <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#e3a63b" stroke-opacity=".25" stroke-width="3"/></pattern></defs>
    <path d="M0,0 L290,0 L300,90 L285,200 L300,300 L280,380 L0,380 Z" fill="#12284a" stroke="#2f5a92"/>
    <path d="M410,0 L600,0 L600,380 L400,380 L415,280 L400,170 L420,60 Z" fill="#3a1c22" stroke="#7a3a3a"/>
    <path d="M290,0 L410,0 L420,60 L400,170 L415,280 L400,380 L280,380 L300,300 L285,200 L300,90 Z" fill="url(#hatch)" stroke="#6b5420" stroke-dasharray="4 3"/>
    <text x="16" y="22" fill="#7fa7da" font-size="12" font-weight="700">${esc(L.blueState)} — BLUE</text>
    <text x="584" y="22" fill="#d98b84" font-size="12" font-weight="700" text-anchor="end">${esc(L.redState)} — RED</text>
    <text x="350" y="370" fill="#c9a24e" font-size="11" text-anchor="middle">${esc(L.disputed)} (disputed)</text>
    ${m.aew && a.awacs ? `<ellipse cx="230" cy="180" rx="${40 + a.awacs * 18}" ry="${22 + a.awacs * 8}" fill="none" stroke="#4d8fe0" stroke-dasharray="5 4" opacity=".7"/><text x="230" y="${180 - 26 - a.awacs * 8}" fill="#7fa7da" font-size="10" text-anchor="middle">AEW orbit</text>` : ''}
    ${L.blueBases.map(b => `<circle cx="${b.x}" cy="${b.y}" r="${8 + C.airbase / 6}" fill="#4d8fe0" fill-opacity=".08" stroke="#4d8fe0" stroke-opacity=".35"/><rect x="${b.x - 5}" y="${b.y - 5}" width="10" height="10" fill="#4d8fe0"/><text x="${b.x + 10}" y="${b.y + 4}" fill="#b5d0f3" font-size="10.5">${esc(b.name)}</text>`).join('')}
    ${L.infrastructure.map(i => `<circle cx="${i.x}" cy="${i.y}" r="${6 + C.infra / 8}" fill="#4caf7d" fill-opacity=".07" stroke="#4caf7d" stroke-opacity=".35"/><polygon points="${i.x},${i.y - 7} ${i.x + 7},${i.y + 5} ${i.x - 7},${i.y + 5}" fill="#4caf7d"/><text x="${i.x + 10}" y="${i.y + 4}" fill="#a9dcc0" font-size="10.5">${esc(i.name)}</text>`).join('')}
    <circle cx="500" cy="170" r="${unc}" fill="#cf5a52" fill-opacity=".06" stroke="#cf5a52" stroke-opacity=".5" stroke-dasharray="4 4"/>
    <text x="500" y="174" fill="#e9a29c" font-size="10.5" text-anchor="middle">Est. Red forward area</text>
    <text x="500" y="${170 + unc + 12}" fill="#9a6a66" font-size="9.5" text-anchor="middle">uncertainty radius ∝ (100 − SA)</text>
    ${recent.map((r, i) => { const p = sectors[r.action] || [380, 200]; const op = r.turn === s.turn ? 0.95 : 0.5; return `<g opacity="${op}"><circle cx="${p[0] + i * 6}" cy="${p[1] + i * 5}" r="7" fill="none" stroke="${r.flagged ? '#e3a63b' : '#cf5a52'}" stroke-width="2"/><text x="${p[0] + i * 6 + 10}" y="${p[1] + i * 5 + 3}" fill="#f0b8b3" font-size="9.5">${esc(r.label.split(' ').slice(0, 3).join(' '))}${r.delayed ? ' (late)' : ''}</text></g>`; }).join('')}
    ${!rep && s.ctx.intel.rolled ? '<text x="350" y="40" fill="#c9a24e" font-size="11" text-anchor="middle">No confident classification this period</text>' : ''}
  </svg>`;
}
function viewIntel() {
  const s = S, c = s.ctx.intel, u = intelUncertainty();
  const reps = s.reports.slice().reverse();
  return head('Intelligence & Situational Awareness', 'Blue’s picture of the battlespace through the fog of war. Reports may be missed, misclassified, deceptive or delayed. Ground truth is held only by the White Cell.') + pausedBanner() + `
  <div class="grid g4">
    <div class="stat-tile"><div class="k">Intelligence confidence</div><div class="v">${rnd0(s.vars.intel)}</div><div class="bar ${barClass('intel', s.vars.intel)}"><i style="width:${s.vars.intel}%"></i></div></div>
    <div class="stat-tile"><div class="k">Situational awareness</div><div class="v">${rnd0(s.vars.sa)}</div><div class="bar ${barClass('sa', s.vars.sa)}"><i style="width:${s.vars.sa}%"></i></div></div>
    <div class="stat-tile"><div class="k">Residual uncertainty</div><div class="v">${u}</div><div class="s">100 − (0.6 × intel + 0.4 × SA)</div></div>
    <div class="stat-tile"><div class="k">Red activity estimate</div><div class="v">${rnd0(s.perceived.redActivity)} <span class="small dim">±${s.perceived.band}</span></div><div class="s">${esc(s.perceived.basis)}</div></div>
  </div>
  <div class="grid g3" style="margin-top:14px">
    <div class="card span2 cop"><div class="card-head"><h3>Common Operational Picture (abstract)</h3><span class="card-sub">${periodLabel(s.turn)} · ${c.rolled ? 'collection complete' : 'awaiting collection'}</span></div>${copMap()}
      <p class="tiny muted" style="margin-top:6px">Blue squares are airbases and green triangles are civilian infrastructure (ring size shows current coverage). Red circles are reported activity; amber circles are flagged reports. The geography is fictional and schematic.</p></div>
    <div class="card"><div class="card-head"><h3>Intelligence gaps — this period</h3></div>
      <ul class="feed">${s.ctx.gaps.map(g => `<li class="${g.resolved ? 'sev-green' : 'sev-amber'}"><div class="meta"><span>${g.resolved ? 'RESOLVED' : 'OPEN'}</span><span>${s.ctx.focusGap === g.id ? 'prioritised' : ''}</span></div>${esc(g.text)}</li>`).join('')}</ul>
      <div class="divider"></div>
      <dl class="kv small"><dt>Gaps identified</dt><dd>${s.stats.gapsOpened}</dd><dt>Resolved</dt><dd>${s.stats.gapsResolved}</dd><dt>Unresolved (closed periods)</dt><dd>${s.stats.gapsUnresolved}</dd><dt>Intel loops this period</dt><dd>${s.ctx.loops}</dd><dt>Assessment</dt><dd>${c.accepted ? 'Accepted' : c.flagged ? 'Flagged unreliable' : 'Pending'}</dd></dl>
      <div class="btn-row" style="margin-top:10px">${['collect', 'cop', 'suff', 'gaps', 'request'].includes(s.active) ? `<button class="btn primary sm" data-action="openNode" data-node="${s.active}">Go to active intelligence decision</button>` : ''}</div>
    </div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-head"><h3>Intelligence reports</h3><span class="card-sub">${reps.length} reports · ${reps.filter(r => r.delayed).length} delayed · ${reps.filter(r => r.flagged).length} flagged</span></div>
    <div class="table-wrap scroll-y tall"><table class="data"><thead><tr><th>ID</th><th>Received</th><th>Period observed</th><th>Assessed activity</th><th>Source</th><th>Reliability</th><th>Status</th></tr></thead><tbody>
    ${reps.map(r => `<tr><td class="mono">${r.id}</td><td class="mono">${hLabel(r.h)}</td><td class="mono">${periodLabel(r.turn)}</td><td>${esc(r.label)}</td><td class="small">${esc(r.source)}</td><td class="small">${esc(r.relLabel)} (${r.reliability})</td><td>${r.delayed ? '<span class="pill amber">Delayed</span> ' : ''}${r.flagged ? '<span class="pill amber">Flagged</span>' : ''}${s.status === 'ended' ? (r.truth ? ' <span class="pill green">Accurate</span>' : ' <span class="pill red">Misleading</span>') : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No reports yet. Reports are generated when collection is tasked.</td></tr>'}
    </tbody></table></div>
    ${s.status !== 'ended' ? '<p class="tiny muted">Report accuracy is revealed in the After-Action Review.</p>' : ''}
  </div>`;
}

/* ---------- Mission management view ---------- */
const ALLOC_ROWS = [
  ['dca', 'Multirole — defensive counter-air', 'mr'], ['qra', 'Multirole — quick reaction alert', 'mr'], ['infra', 'Multirole — infrastructure patrol', 'mr'], ['escort', 'Multirole — ISR escort', 'mr'],
  ['awacs', 'AWACS', 'awacs'], ['tanker', 'Tanker', 'tanker'], ['recce', 'Reconnaissance', 'recce'], ['gbadBase', 'GBAD — airbases', 'gbad'], ['gbadInfra', 'GBAD — infrastructure', 'gbad']
];
function viewMission() {
  const s = S, d = s.draftAlloc, av = available(s);
  const errs = allocValid(s, d);
  const Cd = coverage(s, d, s.draftMissions, { planning: true });
  const Cc = coverage(s, s.alloc, s.missions, { planning: true });
  const Pp = perceivedPressure(s);
  const pool = { mr: av.mr - committedMR(d), awacs: av.awacs - d.awacs, tanker: av.tanker - d.tanker, recce: av.recce - d.recce, gbad: av.gbad - d.gbadBase - d.gbadInfra };
  const canCommit = s.active === 'alloc' && s.status !== 'ended';
  return head('Mission Planning & Resource Allocation', 'Build a draft allocation and mission set. The draft is committed at the “Allocate Available Resources” and “Select Mission Categories” nodes of the flowchart.') + pausedBanner() + `
  ${canCommit ? `<div class="banner blue">The allocation decision is active. Commit the draft below or choose a preset. <button class="btn sm primary" data-action="commitCustom" ${errs.length || s.paused ? 'disabled' : ''}>Commit draft as custom allocation</button></div>` : `<div class="banner amber">The draft can be edited at any time. It can only be committed when the “Allocate Available Resources” node is active (current node: ${esc(FLOW_BY_ID[s.active].label)}).</div>`}
  <div class="grid g3">
    <div class="card span2 blue">
      <div class="card-head"><h3>Draft allocation</h3><div class="btn-row">${Object.entries(SCENARIO.allocationPresets).map(([k, p]) => `<button class="btn sm" data-action="loadPreset" data-p="${k}">${esc(p.label)}</button>`).join('')}<button class="btn sm ghost" data-action="resetDraft">Reset to committed</button></div></div>
      <table class="data"><thead><tr><th>Asset / task</th><th class="num">Committed</th><th class="center">Draft</th><th class="num">Pool left</th></tr></thead><tbody>
      ${ALLOC_ROWS.map(([k, label, pk]) => `<tr><td>${label}</td><td class="num">${s.alloc[k]}</td><td class="center"><span class="stepper"><button data-action="step" data-k="${k}" data-d="-1" ${d[k] <= 0 ? 'disabled' : ''} aria-label="Decrease">−</button><span>${d[k]}</span><button data-action="step" data-k="${k}" data-d="1" ${pool[pk] <= 0 ? 'disabled' : ''} aria-label="Increase">+</button></span></td><td class="num">${pool[pk]}</td></tr>`).join('')}
      <tr><td>Multirole reserve</td><td class="num">${reserveCount(s)}</td><td class="center mono">${Math.max(0, pool.mr)}</td><td class="num"></td></tr>
      </tbody></table>
      <div class="inline" style="margin-top:10px;flex-wrap:wrap"><span class="small muted">Reserve mode:</span>
        <label class="toggle small"><input type="radio" name="rmode" data-change="reserveMode" value="alert" ${d.reserveMode === 'alert' ? 'checked' : ''}> Alert (adds coverage, slower recovery)</label>
        <label class="toggle small"><input type="radio" name="rmode" data-change="reserveMode" value="held" ${d.reserveMode === 'held' ? 'checked' : ''}> Held (no coverage, faster recovery, mitigates incidents)</label></div>
      ${errs.length ? `<div class="alert red" style="margin-top:10px">${errs.map(esc).join('<br>')}</div>` : '<div class="alert green" style="margin-top:10px">Draft is within available resources.</div>'}
    </div>
    <div class="card">
      <div class="card-head"><h3>Draft mission set</h3></div>
      <div class="checklist">${SCENARIO.missions.map(m => { const assets = m.allocKeys.reduce((t, k) => t + (d[k] || 0), 0); return `<label class="check"><input type="checkbox" data-change="toggleMission" data-m="${m.id}" ${s.draftMissions[m.id] ? 'checked' : ''}><div><div>${esc(m.label)}</div><div class="tiny muted">${esc(m.assets)} · ${assets} in draft</div>${s.draftMissions[m.id] && !assets ? '<div class="warn">Unsupported</div>' : ''}</div></label>`; }).join('')}</div>
    </div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><div class="card-head"><h3>Coverage preview vs estimated Red pressure</h3><span class="card-sub">Pressure is a Blue estimate (fog of war)</span></div>
      ${Object.keys(Cd).map(k => `<div style="margin-bottom:10px"><div class="var-top small"><span>${areaLabel(k)}</span><span class="mono">draft ${rnd0(Cd[k])} · committed ${rnd0(Cc[k])} · est. pressure ${rnd0(Pp[k])}</span></div>
        <div class="bar lg ${Cd[k] >= Pp[k] ? 'green' : 'amber'}" style="position:relative"><i style="width:${Cd[k]}%"></i><span style="position:absolute;left:${Pp[k]}%;top:-3px;bottom:-3px;width:2px;background:#cf5a52"></span></div></div>`).join('')}
      <p class="tiny muted">The red tick marks estimated pressure. Coverage depends on assets, mission selection, weather (air assets), coordination, intent and priority.</p></div>
    <div class="card"><div class="card-head"><h3>Sustainment forecast</h3></div>
      <dl class="kv"><dt>Consumption / period (draft)</dt><dd>${consumption(s, d, s.draftMissions)}</dd><dt>Consumption / period (committed)</dt><dd>${consumption(s)}</dd><dt>Resupply / period</dt><dd>${r1(1.8 * av.log)}</dd>
      <dt>Net resource change (draft)</dt><dd>${sign(r1(1.8 * av.log - consumption(s, d, s.draftMissions)))}</dd><dt>Projected resources at H+72</dt><dd>${rnd0(clamp(s.vars.resources + (SCENARIO.turns - s.turn) * (1.8 * av.log - consumption(s, d, s.draftMissions))))}</dd>
      <dt>Multirole committed</dt><dd>${committedMR(d)} of ${av.mr} available</dd><dt>Generation posture</dt><dd>${esc(s.posture)}</dd><dt>Re-tasking friction</dt><dd>${s.turn > 0 && !allocEq(fitAlloc(s, d), s.alloc) && !s.reallocFree ? 'Coordination −3 if committed' : 'None'}</dd></dl></div>
  </div>`;
}

/* ---------- Blue Cell ---------- */
const BLUE_CARDS = [
  { title: 'Intelligence assessment', node: 'suff' }, { title: 'Operational priorities', node: 'prio' }, { title: 'Resource allocation', node: 'alloc' },
  { title: 'Operational risk', node: 'risk' }, { title: 'Mission continuation', node: 'cont', alt: 'another' }
];
function viewBlue() {
  const s = S, pend = s.injects.filter(i => i.status === 'pending');
  const recent = s.decisions.slice(-12).reverse();
  return head('Blue Cell Decision Centre', 'You are the Blue Force Commander. Every decision consumes staff time, changes the simulation state and is scored against ground truth by the White Cell.') + pausedBanner() + endedBanner() + `
  <div class="grid g3">
    <div class="card blue span2">${s.status === 'ended' ? '<p>Operation concluded. Review the After-Action Review.</p>' : renderDecisionCard(s.active)}</div>
    <div>
      <div class="card"><div class="card-head"><h3>Commander decision cards</h3></div>
        ${BLUE_CARDS.map(b => { const nodes = [b.node, b.alt].filter(Boolean); const activeHere = nodes.includes(s.active); const last = s.decisions.filter(d => nodes.includes(d.node)).slice(-1)[0];
          return `<div class="pending-item" style="cursor:default"><div class="inline" style="justify-content:space-between"><span class="t">${b.title}</span><span class="pill ${activeHere ? 'blue' : 'white'}">${activeHere ? 'Active now' : 'Waiting'}</span></div>
          <div class="s">Node: ${esc(FLOW_BY_ID[b.node].label)}${b.alt ? ' / ' + esc(FLOW_BY_ID[b.alt].label) : ''}</div>
          <div class="s">Last: ${last ? esc(last.label) + ` (P${last.turn + 1})` : '—'}</div>
          <button class="btn sm" style="margin-top:6px" data-action="openNode" data-node="${activeHere ? s.active : b.node}">${activeHere ? 'Decide' : 'View node'}</button></div>`; }).join('')}
      </div>
      <div class="card" style="margin-top:14px"><div class="card-head"><h3>Constraints</h3></div><ul class="small">${SCENARIO.constraints.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
    </div>
  </div>
  ${pend.length ? `<div class="section-label">Pending inject decisions</div>${pend.map(i => renderInjectCard(i)).join('')}` : ''}
  <div class="card" style="margin-top:14px"><div class="card-head"><h3>Recent Blue decisions</h3><button class="btn sm" data-action="nav" data-view="timeline">Full history</button></div>
    <table class="data"><thead><tr><th>Period</th><th>Time</th><th>Node</th><th>Decision</th><th class="num">Staff h</th><th class="num">Quality</th></tr></thead><tbody>
    ${recent.map(d => `<tr><td class="mono">P${d.turn + 1}</td><td class="mono">${hLabel(d.h)}</td><td class="small">${esc(d.nodeLabel)}</td><td>${esc(d.label)}${d.standing ? ' <span class="dim">(standing)</span>' : ''}</td><td class="num">${r1(d.time)}</td><td class="num">${d.turn < s.turn || s.status === 'ended' ? d.quality ?? '' : '<span class="dim" title="Revealed after adjudication">·</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No decisions yet.</td></tr>'}
    </tbody></table></div>`;
}

/* ---------- Red Cell ---------- */
function viewRed() {
  const s = S, r = s.red;
  const reported = s.reports.slice(-8).reverse();
  return head('Red Cell Behaviour Simulator', 'The adversary is modelled abstractly at the strategic level. Blue sees only incomplete, sometimes delayed estimates. Ground truth is restricted to the umpire view.') + `
  <div class="grid g5">${Object.entries(SCENARIO.redProfiles).map(([k, p]) => `<div class="profile-card ${s.profileAssessed === k ? 'assessed' : ''} ${UI.umpire && r.profile === k ? 'truth' : ''}"><b>${esc(k)}</b><p class="small muted">${esc(p.desc)}</p><p class="tiny">${s.profileAssessed === k ? '<span class="c-blue">◆ Blue assessment</span> ' : ''}${UI.umpire && r.profile === k ? '<span class="c-red">● Actual (umpire)</span>' : ''}</p></div>`).join('')}</div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card red"><div class="card-head"><h3>Blue-perceived Red picture</h3><span class="card-sub">Fog of war applies</span></div>
      <dl class="kv"><dt>Activity level (est.)</dt><dd>${rnd0(s.perceived.redActivity)} ±${s.perceived.band}</dd><dt>Operational readiness (est.)</dt><dd>${rnd0(s.perceived.redReadiness)} ±${s.perceived.band}</dd><dt>Assessed behaviour profile</dt><dd>${esc(s.profileAssessed || 'Not yet assessed')}</dd><dt>Assessed threat</dt><dd>${esc(s.threatAssessed || '—')}</dd><dt>Basis</dt><dd class="small">${esc(s.perceived.basis)}</dd></dl>
      <div class="section-label">Estimated Red inventory (abstract)</div>
      <table class="data"><tbody>${SCENARIO.redInventory.map(i => { const spread = Math.max(1, Math.round(i.qty * (100 - s.vars.sa) / 250)); return `<tr><td>${esc(i.label)}</td><td class="num">${Math.max(0, i.qty - spread)}–${i.qty + spread}</td></tr>`; }).join('')}</tbody></table>
      <div class="section-label">Recently reported Red activity</div>
      <ul class="feed">${reported.map(x => `<li class="sev-red"><div class="meta"><span>${hLabel(x.h)} · ${esc(x.relLabel)}</span><span>${x.delayed ? 'delayed' : ''}</span></div>${esc(x.label)}</li>`).join('') || '<li class="muted">No reports.</li>'}</ul>
    </div>
    <div class="card red"><div class="card-head"><h3>Ground truth (umpire view)</h3>
      <button class="btn sm ${UI.umpire ? 'on' : 'danger'}" data-action="toggleUmpire">${UI.umpire ? 'Hide ground truth' : 'Reveal ground truth'}</button></div>
      ${UI.umpire || s.status === 'ended' ? `
      <div class="alert amber">Umpire information. Using it during play breaks the fog of war and is recorded in the AAR (${s.stats.umpireViews} view(s)).</div>
      <dl class="kv"><dt>Behaviour profile</dt><dd>${esc(r.profile)}</dd><dt>Strategic objective</dt><dd class="small">${esc(r.objective)}</dd><dt>Activity level</dt><dd>${rnd0(s.vars.redActivity)}</dd><dt>Operational readiness</dt><dd>${rnd0(s.vars.redReadiness)}</dd><dt>Resource availability</dt><dd>${rnd0(r.resources)}</dd><dt>Confidence in own intelligence</dt><dd>${rnd0(r.confidence)}</dd><dt>Planned action this period</dt><dd>${esc(RA[r.plan.action].label)}</dd><dt>True threat</dt><dd>${trueThreat(s).cat} (${trueThreat(s).T})</dd></dl>
      <div class="section-label">Profile transitions</div><ul class="small">${r.profileLog.map(p => `<li>P${p.turn + 1}: ${esc(p.from || '—')} → <b>${esc(p.to)}</b> — ${esc(p.reason)}</li>`).join('')}</ul>
      <div class="section-label">Action history</div><table class="data"><tbody>${r.history.slice().reverse().map(h => `<tr><td class="mono">P${h.turn + 1}</td><td>${esc(RA[h.action].label)}</td><td class="small muted">${esc(h.profile)}</td><td class="num">${rnd0(h.activity)}</td></tr>`).join('')}</tbody></table>`
      : `<div class="locked"><p>Red’s true profile, resources, activity, objective and confidence are hidden from the Blue Cell.</p><p class="small">They are revealed automatically in the After-Action Review.</p></div>`}
    </div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-head"><h3>Red action library (abstract)</h3></div><table class="data"><thead><tr><th>Action</th><th>Description</th><th class="num">Intensity</th><th class="num">Escalation</th></tr></thead><tbody>${Object.values(RA).map(a => `<tr><td>${esc(a.label)}</td><td class="small muted">${esc(a.desc)}</td><td class="num">${a.intensity}</td><td class="num">${sign(a.esc)}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- White Cell ---------- */
function renderAdjudication(a, compact) {
  const W = SCENARIO.adjudicationWeights;
  const rows = [['Decision quality', a.DQ, W.decisionQuality, a.terms.DQ], ['Resource readiness', a.RR, W.resourceReadiness, a.terms.RR], ['Intelligence confidence', a.IC, W.intelConfidence, a.terms.IC], ['Coordination', a.CO, W.coordination, a.terms.CO], ['Environmental suitability', a.ES, W.environment, a.terms.ES]];
  return `<div class="formula">Mission Effectiveness = (DQ × 0.30) + (RR × 0.25) + (IC × 0.20) + (CO × 0.15) + (ES × 0.10)<br>
  = (${a.DQ} × 0.30) + (${a.RR} × 0.25) + (${a.IC} × 0.20) + (${a.CO} × 0.15) + (${a.ES} × 0.10) = <b>${a.base}</b><br>
  ${sign(a.covMod)} coverage ${a.covMod > 0 ? 'bonus' : 'gap penalty'} ${sign(a.latency)} latency ${sign(a.rnd)} variance (±${a.U}) → <span class="res">${a.me} · ${meBand(a.me)}</span></div>
  ${compact ? '' : `<div style="margin-top:10px">${rows.map(r => `<div class="comp-row"><span>${r[0]}</span><span class="num">${r[1]}</span><div class="bar"><i style="width:${r[1]}%"></i></div><span class="num">${r[3]}</span></div>`).join('')}</div>`}
  <div class="section-label">Coverage vs actual Red pressure</div>
  <table class="data"><thead><tr><th>Area</th><th class="num">Coverage</th><th class="num">Pressure</th><th class="num">Gap</th></tr></thead><tbody>${Object.keys(a.C).map(k => `<tr><td>${areaLabel(k)}</td><td class="num">${rnd0(a.C[k])}</td><td class="num">${rnd0(a.P[k])}</td><td class="num ${a.gap[k] ? 'c-red' : ''}">${rnd0(a.gap[k])}</td></tr>`).join('')}</tbody></table>
  <div class="section-label">Rationale</div>
  <ul class="small">
    <li>Decision quality is the mean of ${S.decisions.filter(d => d.turn === a.turn && d.quality != null).length} scored decisions this period.</li>
    <li>Resource readiness = 0.6 × readiness + 0.4 × resources.</li>
    <li>Gap penalty = −1.0 × (0.35 × airspace + 0.2 × airbase + 0.3 × infrastructure + 0.15 × surveillance gaps); +3 if no gaps.</li>
    <li>Variance is the sum of two uniforms scaled by ±(4 + (100 − IC)/8) — lower intelligence confidence means more uncertain outcomes.</li>
    <li>Incident probabilities (weighted): civilian infrastructure ${Math.round(a.pInfra * 100)}%, airspace incursion ${Math.round(a.pAir * 100)}% → ${a.incidents.length ? esc(a.incidents.join('; ')) : 'no incidents occurred'}.</li>
    ${a.notes.map(n => `<li>${esc(n)}</li>`).join('')}
    ${a.disputeResult ? `<li><b>Dispute:</b> ${esc(a.disputeResult)}</li>` : ''}
  </ul>`;
}
function viewWhite() {
  const s = S, a = s.ctx.adj || s.adjudications[s.adjudications.length - 1];
  const decs = s.decisions.slice().reverse();
  return head('White Cell Adjudication Centre', 'The neutral referee: transparent adjudication, scenario control, injects and review of decisions and disputed outcomes.', `<span class="pill white no-dot">UMPIRE CONTROLS</span>`) + `
  <div class="grid g3">
    <div class="card white span2"><div class="card-head"><h3>Adjudication — ${a ? periodLabel(a.turn) : 'none yet'}</h3>${a ? `<span class="pill ${a.me >= 60 ? 'green' : a.me >= 45 ? 'amber' : 'red'}">${a.me} · ${meBand(a.me)}</span>` : ''}</div>
      ${a ? renderAdjudication(a, false) : '<p class="muted">The first adjudication occurs after Mission Execution in period 1.</p>'}
    </div>
    <div>
      <div class="card white"><div class="card-head"><h3>Simulation control</h3></div>
        <div class="btn-row"><button class="btn ${s.paused ? 'warn' : ''}" data-action="togglePause" ${s.status === 'ended' ? 'disabled' : ''}>${icon(s.paused ? 'play' : 'pause')} ${s.paused ? 'Resume simulation' : 'Pause simulation'}</button><button class="btn" data-action="advanceTurn" ${s.status === 'ended' || s.paused ? 'disabled' : ''}>${icon('step')} Advance turn</button></div>
        <label class="toggle small" style="margin-top:10px"><input type="checkbox" data-change="autoInjects" ${s.settings.autoInjects ? 'checked' : ''}> Automatic scheduled injects</label>
        <div class="divider"></div>
        <div class="form-row"><label>Weather override (next and current period)</label><select data-change="weather"><option value="">Automatic (random)</option>${SCENARIO.weather.map(w => `<option value="${w.id}" ${s.weatherOverride === w.id ? 'selected' : ''}>${w.label} (${w.suit})</option>`).join('')}</select></div>
        <div class="form-row"><label>Red behaviour profile override</label><select data-change="redProfile" ${s.status === 'ended' ? 'disabled' : ''}>${Object.keys(SCENARIO.redProfiles).map(p => `<option ${s.red.profile === p ? 'selected' : ''}>${p}</option>`).join('')}</select><span class="tiny muted">Changes Red’s behaviour from the next period plan. Blue is not informed.</span></div>
      </div>
      <div class="card white" style="margin-top:14px"><div class="card-head"><h3>Modify scenario conditions</h3></div>
        <div class="form-row"><label>Variable</label><select id="wcVar">${VAR_KEYS.map(k => `<option value="${k}">${esc(SCENARIO.variables[k].label)} (${rnd0(s.vars[k])})</option>`).join('')}</select></div>
        <div class="form-row"><label>Adjustment (−30 to +30)</label><input id="wcAmt" type="number" min="-30" max="30" value="-5"></div>
        <div class="form-row"><label>Reason (logged)</label><input id="wcReason" type="text" value="White Cell scenario adjustment"></div>
        <button class="btn" data-action="wcAdjust" ${s.status === 'ended' ? 'disabled' : ''}>Apply adjustment</button>
      </div>
    </div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card white"><div class="card-head"><h3>Introduce injects</h3><button class="btn sm" data-action="nav" data-view="injects">Inject manager</button></div>
      <div class="btn-row">${SCENARIO.injects.map(i => `<button class="btn sm" data-action="triggerInject" data-id="${i.id}" ${s.status === 'ended' ? 'disabled' : ''} title="${esc(i.title)}">${esc(i.code.replace('INJECT ', 'INJ '))} ${esc(i.title)}</button>`).join('')}</div>
      <div class="section-label">Trigger predefined events</div>
      <div class="btn-row">${SCENARIO.randomEvents.map(e => `<button class="btn sm" data-action="triggerEvent" data-id="${e.id}" ${s.status === 'ended' ? 'disabled' : ''}>${esc(e.title)}</button>`).join('')}</div>
      <div class="section-label">Intervention log</div>
      <ul class="small">${s.interventions.slice().reverse().map(x => `<li>P${x.turn + 1} ${hLabel(x.h)} — ${esc(x.what)}</li>`).join('') || '<li class="muted">No interventions.</li>'}</ul>
    </div>
    <div class="card white"><div class="card-head"><h3>Disputed outcomes</h3></div>
      ${s.adjudications.filter(x => x.disputed).map(x => `<div class="info-box" style="margin-bottom:6px"><b>${periodLabel(x.turn)}</b>: ${esc(x.disputeResult)}</div>`).join('') || '<p class="muted small">No disputes lodged. Blue may dispute any adjudication at the White Cell node.</p>'}
      <div class="section-label">Session data</div>
      <div class="btn-row"><button class="btn sm" data-action="exportSession">${icon('download')} Export session JSON</button>
        <label class="btn sm">${icon('upload')} Import session JSON<input type="file" accept="application/json,.json" data-change="importSession" hidden></label>
        <button class="btn sm" data-action="exportScenario">${icon('download')} Export scenario config</button></div>
    </div>
  </div>
  <div class="card white" style="margin-top:14px"><div class="card-head"><h3>Review decisions</h3><span class="card-sub">${decs.length} decisions · quality is the White Cell score against ground truth</span></div>
    <div class="table-wrap scroll-y tall"><table class="data"><thead><tr><th>Period</th><th>Time</th><th>Node</th><th>Decision</th><th class="num">Quality</th><th>Rationale</th></tr></thead><tbody>
    ${decs.map(d => `<tr><td class="mono">P${d.turn + 1}</td><td class="mono">${hLabel(d.h)}</td><td class="small">${esc(d.nodeLabel)}</td><td>${esc(d.label)}${d.standing ? ' <span class="dim">(standing)</span>' : ''}</td><td class="num">${d.quality ?? '—'}</td><td class="small muted">${esc(d.why)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No decisions yet.</td></tr>'}
    </tbody></table></div></div>`;
}

/* ---------- Injects ---------- */
function viewInjects() {
  const s = S, pend = s.injects.filter(i => i.status === 'pending');
  const done = s.injects.filter(i => i.status !== 'pending').reverse();
  return head('Event & Inject Management', 'Injects arrive automatically at scheduled periods or can be triggered manually by the White Cell. Each inject requires a Blue decision before adjudication.', `<label class="toggle small"><input type="checkbox" data-change="autoInjects" ${s.settings.autoInjects ? 'checked' : ''}> Automatic injects</label>`) + pausedBanner() + `
  <div class="card"><table class="data"><thead><tr><th>Inject</th><th>Scheduled</th><th class="num">Reliability</th><th>Significance</th><th>Status</th><th></th></tr></thead><tbody>
  ${SCENARIO.injects.map(i => { const inst = s.injects.filter(x => x.id === i.id).slice(-1)[0]; return `<tr><td><b>${esc(i.code)}</b> ${esc(i.title)}<div class="tiny muted">${esc(i.description)}</div></td><td class="mono nowrap">${periodLabel(i.scheduledTurn)}</td><td class="num">${i.reliability}%</td><td>${esc(i.significance)}</td><td>${inst ? `<span class="pill ${inst.status === 'pending' ? 'amber' : inst.status === 'expired' ? 'red' : 'green'}">${inst.status}</span>` : `<span class="pill white">${i.scheduledTurn < s.turn || !s.settings.autoInjects ? 'not fired' : 'scheduled'}</span>`}</td><td><button class="btn sm" data-action="triggerInject" data-id="${i.id}" ${s.status === 'ended' ? 'disabled' : ''}>Trigger now</button></td></tr>`; }).join('')}
  </tbody></table></div>
  ${pend.length ? `<div class="section-label">Pending decisions (${pend.length})</div>${pend.map(i => renderInjectCard(i)).join('')}` : '<div class="banner green" style="margin-top:14px">No inject decisions pending.</div>'}
  ${done.length ? `<div class="section-label">Resolved and expired injects</div>${done.map(i => renderInjectCard(i)).join('')}` : ''}`;
}

/* ---------- Timeline ---------- */
function viewTimeline() {
  const s = S;
  const sel = UI.tlSel != null ? UI.tlSel : s.turn;
  const cells = Array.from({ length: SCENARIO.turns }, (_, t) => {
    const a = s.adjudications.find(x => x.turn === t);
    const h = s.history.find(x => x.turn === t), prev = s.history.find(x => x.turn === t - 1) || s.history[0];
    const decs = s.decisions.filter(d => d.turn === t).length;
    const inj = s.injects.filter(i => i.turn === t);
    const state = t < s.turn || (t === s.turn && s.status === 'ended' && a) ? 'past' : t === s.turn ? 'current' : 'future';
    return `<button class="tl-cell ${state} ${sel === t ? 'sel' : ''}" data-action="tlSel" data-t="${t}">
      <div class="tl-h">P${t + 1} · ${periodLabel(t)}</div>
      <div class="tl-me ${a ? (a.me >= 60 ? 'c-green' : a.me >= 45 ? 'c-amber' : 'c-red') : 'dim'}">${a ? a.me : '—'}</div>
      <div class="tiny muted">${a ? meBand(a.me) : state === 'current' ? 'In progress' : 'Not yet played'}</div>
      <div class="tl-row"><span>Decisions</span><span>${decs}</span></div>
      ${h && prev ? `<div class="tl-row"><span>Readiness</span><span class="${h.vars.readiness - prev.vars.readiness >= 0 ? 'delta-up' : 'delta-down'}">${sign(r1(h.vars.readiness - prev.vars.readiness))}</span></div><div class="tl-row"><span>Resources</span><span class="${h.vars.resources - prev.vars.resources >= 0 ? 'delta-up' : 'delta-down'}">${sign(r1(h.vars.resources - prev.vars.resources))}</span></div><div class="tl-row"><span>Stage</span><span>${h.stage}</span></div>` : ''}
      <div class="tl-marks">${inj.map(i => `<span class="tl-mark">${INJ_BY_ID[i.id].code.replace('INJECT ', 'INJ')}</span>`).join('')}${a && a.incidents.length ? `<span class="tl-mark red">incident</span>` : ''}${a && a.disputed ? '<span class="tl-mark blue">dispute</span>' : ''}</div>
    </button>`;
  }).join('');
  const decs = s.decisions.filter(d => d.turn === sel);
  const evs = s.events.filter(e => e.turn === sel);
  const chg = s.changes.filter(c => c.turn === sel && !RED_VARS.includes(c.k));
  const a = s.adjudications.find(x => x.turn === sel);
  return head('Simulation Timeline', 'The 72-hour crisis in twelve six-hour decision cycles. Select a period to review its decisions, events and resource changes.') + pausedBanner() + `
  <div class="tl-controls"><button class="btn ${s.paused ? 'warn' : ''}" data-action="togglePause" ${s.status === 'ended' ? 'disabled' : ''}>${icon(s.paused ? 'play' : 'pause')} ${s.paused ? 'Resume' : 'Pause'}</button>
    <button class="btn primary" data-action="advanceTurn" ${s.status === 'ended' || s.paused ? 'disabled' : ''}>${icon('step')} Advance one turn (standing orders)</button>
    <span class="small muted">Advancing completes the current period using your previous choices at each node (or conservative defaults). Standing-order decisions take no staff time but score 10 points lower, and pending injects expire.</span></div>
  <div class="timeline">${cells}</div>
  <div class="grid g3" style="margin-top:14px">
    <div class="card"><div class="card-head"><h3>Decisions — P${sel + 1} ${periodLabel(sel)}</h3></div><div class="scroll-y tall"><table class="data"><tbody>${decs.map(d => `<tr><td class="mono tiny">${hLabel(d.h)}</td><td><div class="tiny muted">${esc(d.nodeLabel)}</div>${esc(d.label)}${d.standing ? ' <span class="dim">(standing)</span>' : ''}</td><td class="num">${sel < s.turn || s.status === 'ended' ? d.quality ?? '' : '·'}</td></tr>`).join('') || '<tr><td class="muted">No decisions.</td></tr>'}</tbody></table></div></div>
    <div class="card"><div class="card-head"><h3>Events & injects</h3></div><div class="scroll-y tall"><ul class="feed">${evs.slice().reverse().map(feedItem).join('') || '<li class="muted">No events.</li>'}</ul></div></div>
    <div class="card"><div class="card-head"><h3>State changes</h3>${a ? `<span class="pill ${a.me >= 60 ? 'green' : 'amber'}">ME ${a.me}</span>` : ''}</div><div class="scroll-y tall"><table class="data"><tbody>${chg.slice().reverse().map(c => `<tr><td class="small">${esc(SCENARIO.variables[c.k].short)}</td><td class="num ${c.delta >= 0 ? 'delta-up' : 'delta-down'}">${sign(c.delta)}</td><td class="tiny muted">${esc(c.reason)}</td></tr>`).join('') || '<tr><td class="muted">No changes.</td></tr>'}</tbody></table></div></div>
  </div>`;
}

/* ---------- Analytics ---------- */
let CHARTS = [];
function destroyCharts() { CHARTS.forEach(c => { try { c.destroy(); } catch (e) { } }); CHARTS = []; }
function analyticsSeries() {
  const s = S, H = s.history.slice();
  const labels = H.map(h => h.label);
  const ended = s.status === 'ended';
  const adjLabels = s.adjudications.map(a => 'P' + (a.turn + 1));
  return {
    readiness: { type: 'line', labels, sets: [{ label: 'Blue readiness', data: H.map(h => h.vars.readiness), color: '#4d8fe0' }, { label: 'Morale', data: H.map(h => h.vars.morale), color: '#8fa1bd' }] },
    intel: { type: 'line', labels, sets: [{ label: 'Intel confidence', data: H.map(h => h.vars.intel), color: '#4d8fe0' }, { label: 'Situational awareness', data: H.map(h => h.vars.sa), color: '#4caf7d' }] },
    resources: { type: 'bar', labels: H.slice(1).map(h => h.label), sets: [{ label: 'Consumption / period', data: H.slice(1).map(h => h.consumption), color: '#e3a63b' }, { label: 'Multirole utilisation %', data: H.slice(1).map(h => h.utilisation), color: '#4d8fe0' }], line: { label: 'Resource availability', data: H.slice(1).map(h => h.vars.resources), color: '#4caf7d' } },
    infra: { type: 'line', labels, sets: [{ label: 'Infrastructure protection', data: H.map(h => h.vars.infra), color: '#4caf7d' }], threshold: 70 },
    escalation: { type: 'line', labels, sets: [{ label: 'Escalation level', data: H.map(h => h.vars.escalation), color: '#cf5a52' }], bands: true },
    me: { type: 'bar', labels: adjLabels, sets: [{ label: 'Mission effectiveness', data: s.adjudications.map(a => a.me), color: '#4d8fe0' }], threshold: 60 },
    dq: { type: 'bar', labels: adjLabels, sets: [{ label: 'Decision quality', data: s.adjudications.map(a => a.DQ), color: '#8fa1bd' }] },
    cap: { type: 'line', labels, sets: [{ label: 'Blue capability index', data: H.map(h => h.blueCap), color: '#4d8fe0' }, { label: ended || UI.umpire ? 'Red capability index (actual)' : 'Red capability index (Blue estimate)', data: H.map(h => ended || UI.umpire ? h.redCapTrue : h.redCapEst), color: '#cf5a52' }] }
  };
}
const CHART_META = [
  ['readiness', 'Blue operational readiness over time'], ['intel', 'Intelligence confidence over time'], ['resources', 'Resource utilisation'], ['infra', 'Infrastructure protection'],
  ['escalation', 'Escalation level'], ['me', 'Mission effectiveness by period'], ['dq', 'Decision quality by period'], ['cap', 'Blue vs Red abstract capability index']
];
function summaryStats() {
  const s = S, st = s.stats;
  const decs = s.decisions.filter(d => d.quality != null && !d.standing && d.realMs != null);
  const avgH = r1(avg(s.decisions.filter(d => d.quality != null).map(d => d.time)));
  const avgSec = r1(avg(decs.map(d => d.realMs / 1000)));
  const objs = evaluateObjectives(s, s.status === 'ended');
  return [
    ['Total decisions made', s.decisions.filter(d => d.quality != null).length, `${st.standing} on standing orders`],
    ['Correctly assessed intelligence events', `${st.intelCorrect} / ${st.intelTotal}`, st.intelTotal ? `${Math.round(st.intelCorrect / st.intelTotal * 100)}% accuracy` : ''],
    ['Unresolved intelligence gaps', st.gapsUnresolved + s.ctx.gaps.filter(g => !g.resolved).length, `${st.gapsResolved} of ${st.gapsOpened} resolved`],
    ['Objectives achieved (scenario)', objs.filter(o => o.ok).length, `of ${objs.length}${s.status === 'ended' ? '' : ' (provisional)'}`],
    ['Objectives missed (scenario)', objs.filter(o => !o.ok).length, `periods met / missed: ${st.objMet} / ${st.objMissed}`],
    ['Resources consumed', r1(st.consumed), `final availability ${rnd0(s.vars.resources)}`],
    ['Number of reassessments', st.reassess, `${st.delays} delay(s)`],
    ['Average decision time', `${avgH} h`, `${avgSec}s real time per decision`]
  ];
}
function viewAnalytics() {
  return head('Performance Analytics', 'Charts update as each period is adjudicated. Select “Data” on any chart to inspect the underlying values.') + `
  <div class="grid g4">${summaryStats().map(([k, v, sub]) => `<div class="stat-tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(sub)}</div></div>`).join('')}</div>
  <div class="grid g2" style="margin-top:14px">${CHART_META.map(([id, title]) => `<div class="card chart-card"><div class="card-head"><h3>${esc(title)}</h3><button class="btn sm" data-action="toggleData" data-id="${id}">${UI.chartData[id] ? 'Chart' : 'Data'}</button></div><div class="chart-box" id="ch_${id}" ${UI.chartData[id] ? 'hidden' : ''}></div><div id="dt_${id}" ${UI.chartData[id] ? '' : 'hidden'} class="table-wrap scroll-y"></div></div>`).join('')}</div>`;
}
function dataTable(cfg) {
  const sets = cfg.sets.concat(cfg.line ? [cfg.line] : []);
  return `<table class="data"><thead><tr><th>Point</th>${sets.map(s => `<th class="num">${esc(s.label)}</th>`).join('')}</tr></thead><tbody>${cfg.labels.map((l, i) => `<tr><td class="mono">${esc(l)}</td>${sets.map(s => `<td class="num">${s.data[i] == null ? '—' : r1(s.data[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${sets.length + 1}" class="muted">No data yet.</td></tr>`}</tbody></table>`;
}
function drawCharts() {
  const series = analyticsSeries();
  CHART_META.forEach(([id]) => {
    const cfg = series[id]; const box = $('#ch_' + id); const dt = $('#dt_' + id);
    if (dt) dt.innerHTML = dataTable(cfg);
    if (!box || UI.chartData[id]) return;
    drawChart(box, cfg);
  });
}
function drawMiniCharts() {
  const box = $('#miniTrend'); if (!box) return;
  const H = S.history;
  drawChart(box, { type: 'line', labels: H.map(h => h.label), sets: [{ label: 'Readiness', data: H.map(h => h.vars.readiness), color: '#4d8fe0' }, { label: 'Effectiveness', data: H.map(h => h.me), color: '#4caf7d' }, { label: 'Escalation', data: H.map(h => h.vars.escalation), color: '#cf5a52' }] });
}
function drawChart(box, cfg) {
  if (window.Chart) {
    const canvas = document.createElement('canvas'); box.innerHTML = ''; box.appendChild(canvas);
    const datasets = cfg.sets.map(s => ({ type: cfg.type, label: s.label, data: s.data, borderColor: s.color, backgroundColor: cfg.type === 'bar' ? s.color + 'cc' : s.color + '22', borderWidth: 2, pointRadius: 2.5, tension: 0.25, spanGaps: true, yAxisID: 'y' }));
    if (cfg.line) datasets.push({ type: 'line', label: cfg.line.label, data: cfg.line.data, borderColor: cfg.line.color, backgroundColor: cfg.line.color, borderWidth: 2, pointRadius: 2.5, tension: 0.25, yAxisID: 'y' });
    if (cfg.threshold) datasets.push({ type: 'line', label: `Threshold ${cfg.threshold}`, data: cfg.labels.map(() => cfg.threshold), borderColor: '#e3a63b', borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, yAxisID: 'y' });
    if (cfg.bands) SCENARIO.escalationStages.slice(1).forEach(st => datasets.push({ type: 'line', label: `Stage ${st.n}`, data: cfg.labels.map(() => st.min), borderColor: 'rgba(147,164,191,.25)', borderDash: [2, 4], borderWidth: 1, pointRadius: 0, yAxisID: 'y' }));
    const ch = new window.Chart(canvas, {
      data: { labels: cfg.labels, datasets },
      options: { responsive: true, maintainAspectRatio: false, animation: { duration: 250 }, interaction: { mode: 'index', intersect: false },
        scales: { x: { ticks: { color: '#93a4bf', font: { size: 10 } }, grid: { color: 'rgba(36,56,88,.5)' } }, y: { min: 0, max: 100, ticks: { color: '#93a4bf', font: { size: 10 } }, grid: { color: 'rgba(36,56,88,.5)' } } },
        plugins: { legend: { labels: { color: '#c9d4e4', boxWidth: 10, font: { size: 11 }, filter: i => !/^Stage \d$/.test(i.text) } }, tooltip: { backgroundColor: '#172640', borderColor: '#2f4670', borderWidth: 1 } } }
    });
    CHARTS.push(ch);
  } else {
    box.innerHTML = svgChart(cfg);
  }
}
function svgChart(cfg) { // offline fallback when Chart.js cannot load
  const W = 520, H = 200, P = { l: 30, r: 8, t: 22, b: 22 };
  const n = Math.max(1, cfg.labels.length);
  const x = i => P.l + (n === 1 ? (W - P.l - P.r) / 2 : i * (W - P.l - P.r) / (n - 1));
  const y = v => P.t + (1 - v / 100) * (H - P.t - P.b);
  let g = [0, 25, 50, 75, 100].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#24385a"/><text x="${P.l - 4}" y="${y(v) + 3}" fill="#63768f" font-size="9" text-anchor="end">${v}</text>`).join('');
  g += cfg.labels.map((l, i) => (n <= 13 || i % 2 === 0) ? `<text x="${x(i)}" y="${H - 6}" fill="#63768f" font-size="9" text-anchor="middle">${esc(l)}</text>` : '').join('');
  const sets = cfg.sets.concat(cfg.line ? [Object.assign({}, cfg.line, { asLine: true })] : []);
  sets.forEach((s, si) => {
    if (cfg.type === 'bar' && !s.asLine) {
      const bw = Math.min(26, (W - P.l - P.r) / n / (cfg.sets.length + 0.5));
      s.data.forEach((v, i) => { if (v == null) return; const bx = x(i) - (cfg.sets.length * bw) / 2 + si * bw; g += `<rect x="${bx}" y="${y(v)}" width="${bw - 2}" height="${y(0) - y(v)}" fill="${s.color}" opacity=".8"/>`; });
    } else {
      const pts = s.data.map((v, i) => v == null ? null : `${x(i)},${y(v)}`).filter(Boolean);
      g += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts.join(' ')}"/>` + pts.map(p => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="2.5" fill="${s.color}"/>`).join('');
    }
  });
  if (cfg.threshold) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(cfg.threshold)}" y2="${y(cfg.threshold)}" stroke="#e3a63b" stroke-dasharray="5 4"/>`;
  const legend = sets.map((s, i) => `<rect x="${P.l + i * 150}" y="4" width="9" height="9" fill="${s.color}"/><text x="${P.l + 13 + i * 150}" y="12" fill="#c9d4e4" font-size="10">${esc(s.label)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${legend}${g}</svg>`;
}

/* ---------- AAR ---------- */
function viewAAR() {
  const s = S;
  const A = s.aar || UI.aarPreview;
  if (!A) return head('After-Action Review', 'Generated automatically when the operation concludes.') + `<div class="card"><p>The AAR is generated automatically when the operation ends (after period 12, or on termination).</p><p class="small muted">You can preview an interim AAR based on the record so far. It does not end the simulation.</p><button class="btn primary" data-action="previewAAR">Generate interim AAR preview</button></div>`;
  const sc = A.scores, W = SCENARIO.scoring.composite;
  const scoreRows = [['Decision-making', sc.decision, W.decision, 'Mean White Cell quality score of all scored Blue decisions, including inject decisions.'],
    ['Intelligence management', sc.intel, W.intel, `60 × judgement accuracy (${sc.parts.intelAcc}%) + 20 × gap resolution (${sc.parts.gapRes}%) + 0.2 × final intel confidence.`],
    ['Resource management', sc.resource, W.resource, '40 × share of periods with reserve ≥ 3 + 0.3 × final resources + 30 × share of efficient periods (gap score < 6).'],
    ['Mission effectiveness', sc.mission, W.mission, 'Mean adjudicated mission effectiveness across executed periods. If the operation is ended early, each unplayed period counts as 55 when escalation is at stage ≤ 2, otherwise 0.'],
    ['Civilian protection', sc.civil, W.civil, '0.6 × final infrastructure + 0.25 × (100 − 25 per civilian incident) + 0.15 × (100 − 34 per constraint breach).'],
    ['Escalation management', sc.escalation, W.escalation, '100 − 0.45 × peak escalation − 0.45 × final escalation + 9 (+10 if de-escalation was recommended).']];
  const sec = (l, t, body) => `<div class="aar-section card"><h3><span class="letter">${l}.</span>${t}</h3>${body}</div>`;
  const list = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return head('After-Action Review', `${s.aar ? 'Final' : 'Interim (preview)'} · generated ${new Date(A.generatedAt).toLocaleString()} · ${A.periods} period(s) adjudicated`, `<button class="btn" data-action="exportAAR">${icon('download')} Export AAR (Markdown)</button><button class="btn" data-action="printAAR">Print</button>${!s.aar ? '<button class="btn" data-action="previewAAR">Refresh preview</button>' : '<button class="btn primary" data-action="newSimulation">New simulation</button>'}`) + `
  ${!s.aar ? '<div class="banner amber">This is an interim preview. The final AAR is generated when the operation concludes.</div>' : ''}
  <div class="grid g3">
    <div class="card score-ring"><div class="center"><div class="muted small">Composite score</div><div class="score-big ${sc.composite >= 72 ? 'c-green' : sc.composite >= 55 ? 'c-amber' : 'c-red'}">${sc.composite}</div><div class="grade">${grade(sc.composite)}</div><div class="tiny muted">out of 100</div></div></div>
    <div class="card span2"><h4 style="margin-bottom:8px">I. Performance score</h4>${scoreRows.map(r => `<div class="comp-row" title="${esc(r[3])}"><span>${r[0]}</span><span class="num">${r[1]}</span><div class="bar ${r[1] >= 70 ? 'green' : r[1] >= 50 ? 'amber' : 'red'}"><i style="width:${r[1]}%"></i></div><span class="num">×${r[2]}</span></div>`).join('')}</div>
  </div>
  <div style="margin-top:14px"></div>
  ${sec('A', 'Executive summary', `<p>${esc(A.exec)}</p>`)}
  ${sec('B', 'Mission objectives', A.objectives.map(o => `<div class="obj-row"><span class="id">${o.id}</span><div><div>${esc(o.title)}</div><div class="tiny muted">${esc(o.criterion)} — ${esc(o.detail)}</div></div><span class="pill ${o.ok ? 'green' : 'red'}">${o.ok ? 'Achieved' : 'Missed'}</span></div>`).join(''))}
  ${sec('C', 'Decision analysis', `<div class="grid g2"><div><h4>Most effective decisions</h4><ul>${A.best.map(d => `<li><b>${esc(d.label)}</b> <span class="muted small">(${esc(d.node)}, ${d.when}, quality ${d.q})</span><br><span class="small muted">${esc(d.why)}</span></li>`).join('')}</ul></div>
    <div><h4>Decisions that increased uncertainty or risk</h4><ul>${A.worst.map(d => `<li><b>${esc(d.label)}</b> <span class="muted small">(${esc(d.node)}, ${d.when}, quality ${d.q})</span><br><span class="small muted">${esc(d.why)}</span></li>`).join('') || '<li>No decision scored below 50.</li>'}</ul></div></div>
    <h4 style="margin-top:10px">Delays</h4><p class="small">${A.delays.count} explicit delay decision(s); the decision cycle overran in ${A.delays.overruns} period(s) (${A.delays.overrunHours} h total).${A.delays.items.length ? ' Delays: ' + A.delays.items.map(d => `${esc(d.label)} (${d.when})`).join('; ') + '.' : ''} ${A.delays.overruns || A.delays.count ? 'These delays ceded initiative to Red and reduced effectiveness through the latency penalty.' : 'The commander avoided unnecessary delay.'}</p>`)}
  ${sec('D', 'Intelligence assessment', list(A.intel))}
  ${sec('E', 'Resource management', list(A.resource))}
  ${sec('F', 'Adversary assessment', list(A.adversary))}
  ${sec('G', 'Escalation management', list(A.escalation))}
  ${sec('H', 'Lessons identified', `<ol>${A.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ol>`)}
  ${sec('I', 'Scoring methodology', `<p class="small">Composite = ${Object.entries(W).map(([k, w]) => `${w} × ${k}`).join(' + ')}.</p><ul class="small">${scoreRows.map(r => `<li><b>${r[0]} (${r[1]})</b>: ${esc(r[3])}</li>`).join('')}</ul><p class="small muted">Each period’s mission effectiveness uses the White Cell formula (DQ × 0.30 + RR × 0.25 + IC × 0.20 + CO × 0.15 + ES × 0.10) with coverage-gap, latency and variance modifiers; see the White Cell for each period’s workings.</p>`)}`;
}
function aarMarkdown(A) {
  const L = [];
  L.push(`# After-Action Review — ${SCENARIO.name}`, '', `*${SCENARIO.classification}*`, '', `Generated: ${A.generatedAt} · Periods adjudicated: ${A.periods} · Seed: ${S.seed}`, '');
  L.push('## A. Executive Summary', '', A.exec, '');
  L.push('## B. Mission Objectives', '', '| ID | Objective | Result | Detail |', '|---|---|---|---|', ...A.objectives.map(o => `| ${o.id} | ${o.title} | ${o.ok ? 'Achieved' : 'Missed'} | ${o.detail} |`), '');
  L.push('## C. Decision Analysis', '', '**Most effective decisions**', '', ...A.best.map(d => `- ${d.label} (${d.node}, ${d.when}, quality ${d.q}) — ${d.why}`), '', '**Decisions that increased uncertainty or risk**', '', ...(A.worst.length ? A.worst.map(d => `- ${d.label} (${d.node}, ${d.when}, quality ${d.q}) — ${d.why}`) : ['- None below 50.']), '', `**Delays:** ${A.delays.count} delay decision(s); ${A.delays.overruns} overrun period(s), ${A.delays.overrunHours} h total.`, '');
  L.push('## D. Intelligence Assessment', '', ...A.intel.map(x => '- ' + x), '');
  L.push('## E. Resource Management', '', ...A.resource.map(x => '- ' + x), '');
  L.push('## F. Adversary Assessment', '', ...A.adversary.map(x => '- ' + x), '');
  L.push('## G. Escalation Management', '', ...A.escalation.map(x => '- ' + x), '');
  L.push('## H. Lessons Identified', '', ...A.lessons.map((x, i) => `${i + 1}. ${x}`), '');
  const sc = A.scores;
  L.push('## I. Performance Score', '', '| Component | Score | Weight |', '|---|---:|---:|',
    `| Decision-making | ${sc.decision} | 0.20 |`, `| Intelligence management | ${sc.intel} | 0.15 |`, `| Resource management | ${sc.resource} | 0.15 |`, `| Mission effectiveness | ${sc.mission} | 0.20 |`, `| Civilian protection | ${sc.civil} | 0.15 |`, `| Escalation management | ${sc.escalation} | 0.15 |`, `| **Composite** | **${sc.composite}** | |`, '');
  return L.join('\n');
}

/* ---------- Modals & toasts ---------- */
function openModal(title, body, buttons) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'modal-back'; back.id = 'modalBack';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="btn sm ghost" data-action="closeModal" aria-label="Close">✕</button></div><div class="modal-body">${body}</div><div class="modal-foot">${buttons || '<button class="btn" data-action="closeModal">Close</button>'}</div></div>`;
  back.addEventListener('click', e => { if (e.target === back) closeModal(); });
  document.body.appendChild(back);
}
function closeModal() { const m = $('#modalBack'); if (m) m.remove(); }
function toast(msg, cls = 'blue') {
  const t = document.createElement('div'); t.className = 'toast ' + cls; t.textContent = msg;
  const box = $('#toasts'); while (box.children.length >= 3) box.firstChild.remove();
  box.appendChild(t); setTimeout(() => t.remove(), 3200);
}
function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* =========================================================================
   15. EVENT HANDLING & INITIALISATION
   ========================================================================= */
const ACTIONS = {
  nav: (d) => { UI.view = d.view; saveUI(); render(); $('#main').scrollTop = 0; },
  openNode: (d) => { UI.view = 'flow'; UI.flowSelected = d.node; const n = FLOW_BY_ID[d.node]; if (n && UI.vb) { UI.vb.x = n.x - UI.vb.w / 2; UI.vb.y = n.y - UI.vb.h / 2; } saveUI(); render(); },
  selOpt: (d, el) => { if (el.classList.contains('disabled')) { const o = getOptions(d.node).find(x => x.id === d.opt); if (o && o.disabled) toast(o.disabled, 'amber'); return; } UI.sel[d.node] = d.opt; rerenderDecisionArea(); },
  submit: (d) => {
    const opts = getOptions(d.node);
    const sel = UI.sel[d.node] || (opts.length === 1 ? opts[0].id : null);
    if (!sel) return toast('Select a decision first.', 'amber');
    const before = S.turn;
    if (submitDecision(d.node, sel)) {
      if (UI.view === 'flow') UI.flowSelected = null;
      if (S.turn !== before) toast(`Period ${before + 1} complete. ${periodLabel(S.turn)} begins.`, 'green');
      commit(); followActive();
    }
  },
  repeat: (d) => { const last = S.lastChoice[d.node]; if (last && submitDecision(d.node, last)) { UI.flowSelected = null; commit(); followActive(); } },
  resolveInject: (d) => { if (resolveInject(d.uid, d.opt)) { toast('Inject decision recorded.', 'green'); commit(); } },
  triggerInject: (d) => { if (S.status === 'ended') return; const inst = triggerInject(d.id, true); S.interventions.push({ turn: S.turn, h: r1(clockH()), what: `Manual inject: ${INJ_BY_ID[d.id].code} ${INJ_BY_ID[d.id].title}` }); toast(`${INJ_BY_ID[d.id].code} triggered — Blue decision required.`, 'amber'); commit(); },
  triggerEvent: (d) => { if (S.status === 'ended') return; triggerRandomEvent(d.id, true); toast('Event triggered.', 'amber'); commit(); },
  togglePause: () => { if (S.status === 'ended') return; S.paused = !S.paused; S.status = S.paused ? 'paused' : 'running'; logEvent(S.paused ? 'Simulation paused by the White Cell.' : 'Simulation resumed by the White Cell.', 'white', 'White Cell'); S.interventions.push({ turn: S.turn, h: r1(clockH()), what: S.paused ? 'Paused simulation' : 'Resumed simulation' }); commit(); },
  advanceTurn: () => advanceTurn(),
  resetScenario: () => openModal('Reset scenario', `<p>Restart <b>${esc(SCENARIO.name)}</b> from H+00 with the same seed (${S.seed}) and settings? All progress in this session will be cleared.</p>`, `<button class="btn" data-action="closeModal">Cancel</button><button class="btn danger" data-action="confirmReset">Reset scenario</button>`),
  confirmReset: () => { const st = S.settings; newState({ seed: S.seed, profile: st.initialProfile, autoInjects: st.autoInjects, autoInfo: st.autoInfo }); UI.sel = {}; UI.flowSelected = null; UI.aarPreview = null; UI.umpire = false; UI.tlSel = null; UI.vb = null; closeModal(); UI.view = 'dashboard'; commit(); toast('Scenario reset to H+00.', 'green'); },
  newSimulation: () => openModal('New simulation', `
    <div class="form-row"><label>Initial Red behaviour profile</label><select id="nsProfile"><option value="random">Random (hidden from Blue)</option>${Object.keys(SCENARIO.redProfiles).map(p => `<option>${p}</option>`).join('')}</select></div>
    <div class="form-row"><label>Random seed (blank = random)</label><input id="nsSeed" type="text" placeholder="e.g. 4242"></div>
    <label class="toggle"><input id="nsInj" type="checkbox" checked> Automatic scheduled injects</label><br>
    <label class="toggle" style="margin-top:6px"><input id="nsInfo" type="checkbox" checked> Auto-acknowledge information-only flowchart nodes</label>
    <p class="small muted" style="margin-top:10px">The current session will be replaced. Export it from the White Cell first if you want to keep it.</p>`, `<button class="btn" data-action="closeModal">Cancel</button><button class="btn primary" data-action="confirmNew">Start new simulation</button>`),
  confirmNew: () => { newState({ seed: $('#nsSeed').value.trim(), profile: $('#nsProfile').value, autoInjects: $('#nsInj').checked, autoInfo: $('#nsInfo').checked }); UI.sel = {}; UI.flowSelected = null; UI.aarPreview = null; UI.umpire = false; UI.tlSel = null; UI.vb = null; closeModal(); UI.view = 'dashboard'; commit(); toast(`New simulation started (seed ${S.seed}).`, 'green'); },
  closeModal: () => closeModal(),
  explainVar: (d) => {
    const k = d.k, meta = SCENARIO.variables[k], red = RED_VARS.includes(k);
    const ch = S.changes.filter(c => c.k === k).slice().reverse();
    const body = `<p>${esc(meta.label)}: <b>${rnd0(red ? S.perceived[k] : S.vars[k])}</b>${red ? ` (Blue estimate ±${S.perceived.band})` : ''} · initial ${meta.init}</p><p class="small"><b>Drivers:</b> ${esc(meta.drivers)}</p>
      ${red && !UI.umpire && S.status !== 'ended' ? `<div class="alert amber">Red variables are hidden by the fog of war. Blue sees only estimates: ${esc(S.perceived.basis)}.</div>` :
      `<div class="table-wrap scroll-y tall"><table class="data"><thead><tr><th>Time</th><th class="num">Δ</th><th class="num">Value</th><th>Reason</th><th>Source</th></tr></thead><tbody>${ch.map(c => `<tr><td class="mono nowrap">P${c.turn + 1} ${hLabel(c.h)}</td><td class="num ${(c.delta >= 0) === (meta.polarity > 0) ? 'delta-up' : 'delta-down'}">${sign(c.delta)}</td><td class="num">${rnd0(c.after)}</td><td class="small">${esc(c.reason)}</td><td class="tiny muted">${esc(c.source)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No changes yet.</td></tr>'}</tbody></table></div>`}`;
    openModal('Why did this change? — ' + meta.short, body);
  },
  zoom: (d) => zoomVB(parseFloat(d.z)),
  fitView: () => { fitVB(false); applyVB(); saveUI(); },
  resetView: () => { fitVB(true); applyVB(); UI.flowSelected = null; refreshFlow(); saveUI(); },
  toggleHighlight: () => { UI.highlight = !UI.highlight; saveUI(); render(); },
  toggleHistory: () => { UI.showHistory = !UI.showHistory; render(); },
  toggleAlt: () => { UI.showAlt = !UI.showAlt; saveUI(); render(); },
  toggleUmpire: () => {
    if (UI.umpire) { UI.umpire = false; render(); return; }
    openModal('Reveal ground truth?', '<p>The umpire view exposes Red’s true profile, plan and resources. Using it during play breaks the fog of war and is recorded in the After-Action Review.</p>', `<button class="btn" data-action="closeModal">Cancel</button><button class="btn danger" data-action="confirmUmpire">Reveal (logged)</button>`);
  },
  confirmUmpire: () => { UI.umpire = true; if (S.status !== 'ended') { S.stats.umpireViews++; logEvent('Umpire ground-truth view opened (fog-of-war breach logged).', 'white', 'White Cell'); } closeModal(); commit(); },
  wcAdjust: () => {
    const k = $('#wcVar').value, amt = clamp(parseFloat($('#wcAmt').value) || 0, -30, 30), reason = $('#wcReason').value.trim() || 'White Cell adjustment';
    if (!amt) return toast('Enter a non-zero adjustment.', 'amber');
    applyDelta(k, amt, reason, 'White Cell'); S.interventions.push({ turn: S.turn, h: r1(clockH()), what: `${SCENARIO.variables[k].short} ${sign(amt)} — ${reason}` });
    logEvent(`White Cell adjusted ${SCENARIO.variables[k].label} by ${sign(amt)}: ${reason}`, 'white', 'White Cell'); toast('Adjustment applied.', 'green'); commit();
  },
  step: (d) => { const k = d.k; S.draftAlloc[k] = Math.max(0, (S.draftAlloc[k] || 0) + parseInt(d.d, 10)); commit(); },
  loadPreset: (d) => { S.draftAlloc = fitAlloc(S, SCENARIO.allocationPresets[d.p]); toast(`${SCENARIO.allocationPresets[d.p].label} preset loaded into the draft.`, 'blue'); commit(); },
  resetDraft: () => { S.draftAlloc = Object.assign({}, S.alloc); S.draftMissions = Object.assign({}, S.missions); commit(); },
  commitCustom: () => { if (submitDecision('alloc', 'custom')) { toast('Custom allocation committed.', 'green'); commit(); } else render(); },
  tlSel: (d) => { UI.tlSel = parseInt(d.t, 10); render(); },
  toggleData: (d) => { UI.chartData[d.id] = !UI.chartData[d.id]; render(); },
  previewAAR: () => { UI.aarPreview = generateAAR(); render(); },
  exportAAR: () => { const A = S.aar || UI.aarPreview; if (A) download(`iron-shield-aar-${S.seed}.md`, aarMarkdown(A), 'text/markdown'); },
  printAAR: () => window.print(),
  exportSession: () => download(`iron-shield-session-${S.seed}-P${S.turn + 1}.json`, JSON.stringify(S, null, 2)),
  exportScenario: () => download('scenario.json', JSON.stringify(SCENARIO, null, 2)),
  toggleRP: () => { UI.rpOpen = !UI.rpOpen; $('#app').classList.toggle('rp-open', UI.rpOpen); }
};
const CHANGES = {
  toggleMission: (el) => { S.draftMissions[el.dataset.m] = el.checked; commit(); },
  reserveMode: (el) => { S.draftAlloc.reserveMode = el.value; commit(); },
  autoInfo: (el) => { S.settings.autoInfo = el.checked; commit(); },
  autoInjects: (el) => { S.settings.autoInjects = el.checked; logEvent(`Automatic injects ${el.checked ? 'enabled' : 'disabled'}.`, 'white', 'White Cell'); commit(); },
  weather: (el) => { S.weatherOverride = el.value || null; if (el.value) S.weather = SCENARIO.weather.find(w => w.id === el.value); S.interventions.push({ turn: S.turn, h: r1(clockH()), what: `Weather override: ${el.value || 'automatic'}` }); logEvent(`White Cell weather override: ${el.value ? S.weather.label : 'automatic'}.`, 'white', 'White Cell'); commit(); },
  redProfile: (el) => { setRedProfile(el.value, 'White Cell override'); S.interventions.push({ turn: S.turn, h: r1(clockH()), what: `Red profile override → ${el.value}` }); commit(); toast('Red profile changed (hidden from Blue).', 'amber'); },
  importSession: (el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { const st = JSON.parse(rd.result); if (!st || st.v !== 1 || !st.vars || !st.nodes) throw new Error('bad'); S = st; UI.vb = null; UI.aarPreview = null; commit(); toast('Session imported.', 'green'); } catch (e) { toast('Import failed: not a valid IRON SHIELD session file.', 'red'); } };
    rd.readAsText(f);
  }
};
function rerenderDecisionArea() {
  if (UI.view === 'flow') { $('#flowPanel').innerHTML = renderDecisionCard(UI.flowSelected || S.active); }
  else renderView();
}
function followActive() {
  if (UI.view === 'flow' && UI.vb) {
    const n = FLOW_BY_ID[S.active]; const vb = UI.vb;
    if (n.x < vb.x + 60 || n.x > vb.x + vb.w - 60 || n.y < vb.y + 40 || n.y > vb.y + vb.h - 40) { UI.vb.x = n.x - vb.w / 2; UI.vb.y = n.y - vb.h / 2; applyVB(); saveUI(); }
  }
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A') ev.preventDefault();
  if (el.disabled) return;
  fn(el.dataset, el);
});
document.addEventListener('change', ev => {
  const el = ev.target.closest('[data-change]');
  if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el);
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeModal(); });
window.addEventListener('resize', () => { if (UI.view === 'flow') { const c = canvasAspect(); if (UI.vb) { UI.vb.w = UI.vb.h * c; applyVB(); } } });

function init() {
  if (!load()) { newState({}); UI.view = 'dashboard'; }
  save();
  render();
}

// Public API for testing and automation (no effect on normal use)
window.IronShield = {
  get state() { return S; }, SCENARIO, DEC, FLOW, EDGES,
  submit: (n, o, opts) => { const r = submitDecision(n, o, opts); commit(); return r; },
  options: (n) => getOptions(n || S.active).map(o => ({ id: o.id, label: o.label, disabled: o.disabled || null })),
  resolveInject: (u, o) => { const r = resolveInject(u, o); commit(); return r; },
  advanceTurn, newSimulation: (opts) => { newState(opts || {}); commit(); return S.seed; },
  computeScores: () => computeScores(S), generateAAR: () => generateAAR(), aarMarkdown: (a) => aarMarkdown(a || S.aar),
  setView: (v) => { UI.view = v; render(); }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
