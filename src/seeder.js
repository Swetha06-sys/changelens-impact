const { validId, validKey, sourcePath } = require("./domain");

const SCENARIO_CATALOG = [
  {
    code: "T1",
    prefix: "[Tech 1 · API Security]",
    badge: "BACKEND / SECURITY · 2 FINDINGS",
    title: "Payment Webhook Signing Migration (HMACSHA256 → ED25519)",
    pitch:
      "Platform team migrates merchant webhook signatures from shared-secret HMACSHA256 to asymmetric ED25519 keys. The Security ADR is updated, but the Confluence Contract Test Plan still validates HMACSHA256 headers and the SDK replay-test ticket has no owner.",
    expected:
      "2 Findings (Outdated Test Plan on HMACSHA256 + Unassigned Validation) · 1 Decision Aligned",
    component: "Merchant Webhook Signer",
    currentRev: "HMACSHA256",
    proposedRev: "ED25519",
    planRev: "HMACSHA256",
    decisionRev: "ED25519",
    planTitle: "Merchant webhook signature contract & replay test plan",
    decisionTitle: "ADR-042 Asymmetric Ed25519 webhook signing architecture",
    validationSummary:
      "Execute partner SDK Ed25519 verification & 300s clock-skew replay suite",
    rootSummary:
      "Migrate Merchant Webhook Signer from HMACSHA256 to ED25519 public-key signatures",
    rootNotes: [
      "Engineering Context — Replaces symmetric per-tenant HMAC secrets with rotated Ed25519 keypairs published via JWKS endpoint.",
      "Blast Radius — Affects outbound webhook dispatcher, merchant verification SDKs, and replay-protection middleware.",
    ],
    planNotes: [
      "Test Suite Scope — Automated contract suite asserting HTTP signature headers, canonical payload hashing, and 5-minute timestamp tolerance.",
      "Current Gap — Assertions below still check legacy X-Webhook-HMAC-SHA256 digest vectors instead of Ed25519 detached signatures.",
    ],
    decisionNotes: [
      "Architecture Decision — Approved moving outbound event signing to Ed25519 so merchants verify payloads using public keys without storing shared secrets.",
    ],
    validationNotes: [
      "Verification Scope — Run k6 load + signature verification suite across Node, Java, and Go partner SDKs before cutting traffic over.",
    ],
    assignToActor: false,
    technical: true,
  },
  {
    code: "T2",
    prefix: "[Tech 2 · Database / SRE]",
    badge: "POSTGRESQL / DATA · 2 FINDINGS",
    title: "Order Ledger Partitioned Schema Upgrade (SCHEMA14 → SCHEMA15)",
    pitch:
      "Data team upgrades a 2TB PostgreSQL Order Ledger from monolithic SCHEMA14 to monthly range-partitioned SCHEMA15. DBRE owner is assigned, but the Failover Test Plan and Indexing ADR both still lock in SCHEMA14 single-key assumptions.",
    expected:
      "2 Findings (Test Plan on SCHEMA14 + Approved ADR on SCHEMA14) · 1 Validation Owner Aligned",
    component: "Order Ledger Storage Engine",
    currentRev: "SCHEMA14",
    proposedRev: "SCHEMA15",
    planRev: "SCHEMA14",
    decisionRev: "SCHEMA14",
    planTitle:
      "Order Ledger zero-downtime migration & replica failover test plan",
    decisionTitle:
      "ADR-019 Order Ledger global primary-key & uniqueness constraints",
    validationSummary:
      "Benchmark pg_partman partition pruning & logical replication lag on SCHEMA15",
    rootSummary:
      "Upgrade Order Ledger Storage Engine from monolithic SCHEMA14 to range-partitioned SCHEMA15",
    rootNotes: [
      "Engineering Context — Converts orders_ledger into declarative monthly partitions keyed by (tenant_id, created_at, order_id) to eliminate vacuum stalls.",
      "Technical Risk — PostgreSQL partitioned tables require partition keys inside every unique constraint; downstream migration/rollback plans must match SCHEMA15.",
    ],
    planNotes: [
      "Verification Procedure — Dual-write shadow traffic, WAL replication lag check, and rollback rehearsal under 8,000 TPS.",
      "Current Gap — Rollback and constraint verification SQL in this test plan still targets monolithic SCHEMA14 indexes.",
    ],
    decisionNotes: [
      "Prior Constraint — Earlier ADR mandated a single-column global UNIQUE(order_id) index under SCHEMA14, which must be superseded for partitioned SCHEMA15.",
    ],
    validationNotes: [
      "DBRE Benchmark — Validate p99 query latency and partition-pruning explain plans on staging cluster.",
    ],
    assignToActor: true,
    technical: true,
  },
  {
    code: "T3",
    prefix: "[Tech 3 · Embedded ECU / CAN-FD]",
    badge: "AUTOMOTIVE FIRMWARE · ALL 3 FINDINGS",
    title: "BMS Thermal CAN-FD Frame Layout (CANFDV3 → CANFDV4)",
    pitch:
      "EV firmware team updates Battery Management System CAN-FD frame 0x18FF50E5 from CANFDV3 (12-bit cell temp) to CANFDV4 (16-bit thermal runaway delta + CRC-16). HIL test plan, gateway interface decision, and fault-injection ownership are all out of sync.",
    expected:
      "3 Findings (HIL Test Plan + Gateway ADR + Missing HIL Validation Owner)",
    component: "BMS Thermal Telemetry Frame",
    currentRev: "CANFDV3",
    proposedRev: "CANFDV4",
    planRev: "CANFDV3",
    decisionRev: "CANFDV3",
    planTitle: "HIL bench DBC signal decoding & CRC fault-injection test plan",
    decisionTitle: "ECU Gateway CAN-FD 2Mbps frame routing & DLC specification",
    validationSummary:
      "Run dSPACE HIL thermal-runaway frame fault injection for CANFDV4",
    rootSummary:
      "Update BMS Thermal Telemetry Frame 0x18FF50E5 from CANFDV3 to CANFDV4",
    rootNotes: [
      "Firmware Change — Expands payload from 16 bytes (CANFDV3) to 24 bytes (CANFDV4) adding signed dT/dt gradient and AUTOSAR E2E Profile 5 CRC-16.",
      "Downstream Impact — Vehicle Control Unit (VCU) DBC parser and HIL test benches will misread byte offsets if left on CANFDV3.",
    ],
    planNotes: [
      "HIL Test Bench — Vector CANoe + dSPACE stimulus verifying cell temperature bounds, counter rollover, and bus-off recovery.",
      "Current Gap — Bench DBC matrix still references CANFDV3 16-byte layout.",
    ],
    decisionNotes: [
      "Interface Freeze — Approved ECU gateway routing table fixed payload length at 16 bytes under CANFDV3.",
    ],
    validationNotes: [
      "Hardware-in-the-Loop — Execute automated CAN-FD CRC corruption and timeout diagnostics before firmware release candidate.",
    ],
    assignToActor: false,
    technical: true,
  },
  {
    code: "T4",
    prefix: "[Tech 4 · Kubernetes / Service Mesh]",
    badge: "CLOUD INFRA BASELINE · 0 FINDINGS",
    title: "Envoy gRPC Ingress mTLS Bootstrap (ENVOYV2 → ENVOYV3)",
    pitch:
      "Cloud infra team upgrades Envoy xDS mTLS certificate rotation from ENVOYV2 to ENVOYV3. Canary test plan, security ADR, and SRE validation owner are all aligned — demonstrating a clean technical pre-flight check.",
    expected:
      "0 Findings ('No potential issues found in the supported sources checked')",
    component: "Envoy Ingress mTLS Bootstrap",
    currentRev: "ENVOYV2",
    proposedRev: "ENVOYV3",
    planRev: "ENVOYV3",
    decisionRev: "ENVOYV3",
    planTitle: "Envoy xDS SPIFFE mTLS rotation & zero-drop canary test plan",
    decisionTitle:
      "ADR-051 Service mesh TLS 1.3 cipher & xDS v3 transport spec",
    validationSummary:
      "Verify zero-reset gRPC stream draining during 15m SPIFFE cert rotation (ENVOYV3)",
    rootSummary: "Upgrade Envoy Ingress mTLS Bootstrap from ENVOYV2 to ENVOYV3",
    rootNotes: [
      "Infrastructure Change — Adopts Envoy xDS v3 SDS secret discovery with automated 15-minute SPIFFE SVID rotation.",
    ],
    planNotes: [
      "Canary Verification — Validates TLS 1.3 handshake metrics, SAN matching, and zero dropped gRPC streams on ENVOYV3.",
    ],
    decisionNotes: [
      "Approved Spec — Standardized all ingress gateways onto ENVOYV3 SDS dynamic certificate rotation.",
    ],
    validationNotes: [
      "SRE Sign-off — Assigned to platform engineer for staging canary soak test.",
    ],
    assignToActor: true,
    technical: true,
  },
  {
    code: "S1",
    prefix: "[Demo 1 · Simple Test Gap]",
    badge: "EASIEST TO EXPLAIN · 1 FINDING",
    title: "USB-C Charging Port (15W → 65W)",
    pitch:
      "We upgraded a USB-C port from Rev 1 to Rev 2. Validation has an owner and the decision is updated, but the Confluence Test Plan still tests Rev 1.",
    expected: "1 Finding (Test plan revision differs) + 2 Checks Aligned",
    component: "USB-C Charging Port",
    currentRev: "1",
    proposedRev: "2",
    planRev: "1",
    decisionRev: "2",
    planTitle: "USB-C charging port thermal test plan",
    decisionTitle: "USB-C charging port architecture decision",
    validationSummary: "Run 65W load test on USB-C port",
    rootSummary: "Upgrade USB-C charging port from Rev 1 to Rev 2",
    assignToActor: true,
    starter: true,
  },
  {
    code: "S2",
    prefix: "[Demo 2 · Missing Owner]",
    badge: "SIMPLE OWNERSHIP GAP · 1 FINDING",
    title: "Brake Pad Compound (Rev A → Rev B)",
    pitch:
      "Test plan and engineering decision already match Rev B, but nobody is assigned to execute the Jira validation task.",
    expected:
      "1 Finding (Validation owner missing) — assign it to yourself & Re-analyze to watch it clear!",
    component: "Brake Pad Compound",
    currentRev: "A",
    proposedRev: "B",
    planRev: "B",
    decisionRev: "B",
    planTitle: "Brake pad stopping-distance test plan",
    decisionTitle: "Brake pad material selection decision",
    validationSummary: "Execute wet-road braking validation for Rev B",
    rootSummary: "Switch brake pad compound from Rev A to Rev B",
    assignToActor: false,
    starter: true,
  },
  {
    code: "A",
    prefix: "[ImpactTrail Demo A]",
    badge: "CLASSIC SPEC DEMO · 3 FINDINGS",
    title: "Battery Cooling Sensor (Rev A → Rev B)",
    pitch:
      "Original spec scenario: outdated Confluence test plan (Rev A), outdated approved decision (Rev A), and an unassigned Jira validation task. Also hides two deeper conflicts (temperature limit, CAN speed) that only the AI step can catch.",
    expected:
      "3 rule findings (Ownership + Test Plan + Prior Decision), plus AI-found gaps: the change allows 85 C but the plan tests to 70 C, and the CAN speed differs (500 vs 250 kbit/s)",
    component: "Battery Cooling Sensor",
    currentRev: "A",
    proposedRev: "B",
    planRev: "A",
    decisionRev: "A",
    planTitle: "Battery cooling sensor validation plan",
    decisionTitle: "Battery cooling sensor revision decision",
    validationSummary: "Validate battery cooling sensor interface",
    rootSummary: "Replace battery cooling sensor revision A with revision B",
    rootNotes: [
      "Maximum coolant temperature: 85 C",
      "Sensor interface: CAN bus at 500 kbit/s",
    ],
    planNotes: [
      "Test limit: coolant temperature up to 70 C",
      "Interface under test: CAN bus at 250 kbit/s",
    ],
    assignToActor: false,
    classic: true,
  },
  {
    code: "B",
    prefix: "[ImpactTrail Demo B]",
    badge: "CLASSIC CLEAN BASELINE · 0 FINDINGS",
    title: "Cabin Pressure Sensor (Rev B → Rev C)",
    pitch:
      "Original clean scenario: test plan references Rev C, decision approves Rev C, and validation has an owner.",
    expected:
      "0 Findings ('No potential issues found in the supported sources checked')",
    component: "Cabin Pressure Sensor",
    currentRev: "B",
    proposedRev: "C",
    planRev: "C",
    decisionRev: "C",
    planTitle: "Cabin pressure sensor validation plan",
    decisionTitle: "Cabin pressure sensor revision decision",
    validationSummary: "Validate cabin pressure sensor revision C",
    rootSummary: "Update cabin pressure sensor to revision C",
    assignToActor: true,
    classic: true,
  },
];

function buildPlanItems(scenarios) {
  const items = [];
  for (const s of scenarios) {
    items.push(
      {
        scenario: s.code,
        kind: "Confluence Page",
        title: `${s.prefix} ${s.planTitle}`,
        detail: s.planRev
          ? `Artifact Type: Test Plan · Component: ${s.component} · Referenced Revision: ${s.planRev}`
          : `Artifact Type: Test Plan · Component: ${s.component} · (Referenced Revision intentionally omitted)`,
      },
      {
        scenario: s.code,
        kind: "Confluence Page",
        title: `${s.prefix} ${s.decisionTitle}`,
        detail: `Artifact Type: Decision · Approved Revision: ${s.decisionRev} · Status: Approved`,
      },
      {
        scenario: s.code,
        kind: "Jira Validation Issue",
        title: `${s.prefix} ${s.validationSummary}`,
        detail: `Label: changelens-validation · Assignee: ${s.assignToActor ? "Current user" : "Unassigned"}`,
      },
      {
        scenario: s.code,
        kind: "Jira Root Change Issue",
        title: `${s.prefix} ${s.rootSummary}`,
        detail: `Proposed Revision: ${s.proposedRev} · Linked to validation issue & both Confluence Page IDs`,
      },
    );
  }
  return items;
}

const PLAN_ITEMS = buildPlanItems(
  SCENARIO_CATALOG.filter((s) => s.code === "A" || s.code === "B"),
);

async function inspectSeedTargets(api, requestedProjectId) {
  const [projects, spaces] = await Promise.all([api.projects(), api.spaces()]);
  const chosenProject =
    projects.find((p) => p.id === requestedProjectId) || projects[0] || null;
  let projectOptions = { types: [], links: [] };
  let existing = [];
  if (chosenProject && validId(chosenProject.id)) {
    const [opts, found] = await Promise.all([
      api.options(chosenProject.id),
      api.existingSeeds(chosenProject.id),
    ]);
    projectOptions = opts;
    existing = found
      .filter((it) => validKey(it.key))
      .map((it) => ({
        key: it.key,
        summary: it.summary,
        path: sourcePath("jira", it.key),
      }));
  }
  return {
    projects,
    spaces,
    selectedProjectId: chosenProject?.id || "",
    types: projectOptions.types,
    links: projectOptions.links,
    existing,
    scenarios: SCENARIO_CATALOG.map((s) => ({
      code: s.code,
      badge: s.badge,
      title: s.title,
      pitch: s.pitch,
      expected: s.expected,
      technical: Boolean(s.technical),
      starter: Boolean(s.starter),
      classic: Boolean(s.classic),
      items: buildPlanItems([s]),
    })),
    plan: PLAN_ITEMS,
  };
}

async function seedScenario(api, cfg, spec, created) {
  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");
  const planLines = [
    "Artifact Type: Test Plan",
    `Component: ${spec.component}`,
  ];
  if (spec.planRev) planLines.push(`Referenced Revision: ${spec.planRev}`);
  if (spec.planNotes) planLines.push(...spec.planNotes);

  const planPage = await api.createPage(
    cfg.spaceId,
    `${spec.prefix} ${spec.planTitle} (${stamp})`,
    planLines,
  );
  if (!validId(String(planPage?.id))) {
    throw new Error("Confluence did not return a valid test-plan page ID.");
  }
  const planId = String(planPage.id);
  created.push({
    scenario: spec.code,
    kind: "Confluence Page",
    label: `Page ${planId}: ${spec.planTitle}`,
    path: sourcePath("page", planId),
  });

  const decisionLines = [
    "Artifact Type: Decision",
    `Component: ${spec.component}`,
    `Approved Revision: ${spec.decisionRev}`,
    "Decision Status: Approved",
    ...(spec.decisionNotes || []),
  ];

  const decisionPage = await api.createPage(
    cfg.spaceId,
    `${spec.prefix} ${spec.decisionTitle} (${stamp})`,
    decisionLines,
  );
  if (!validId(String(decisionPage?.id))) {
    throw new Error("Confluence did not return a valid decision page ID.");
  }
  const decisionId = String(decisionPage.id);
  created.push({
    scenario: spec.code,
    kind: "Confluence Page",
    label: `Page ${decisionId}: ${spec.decisionTitle}`,
    path: sourcePath("page", decisionId),
  });

  const validationIssue = await api.createSeedIssue({
    project: cfg.projectId,
    type: cfg.typeId,
    summary: `${spec.prefix} ${spec.validationSummary}`,
    lines: [
      `Validation task for ${spec.component} (Proposed Revision ${spec.proposedRev}).`,
      ...(spec.validationNotes || []),
    ],
    labels: ["changelens-demo-seed", "changelens-validation"],
    assigneeId: spec.assignToActor ? cfg.actor : null,
  });
  if (!validId(validationIssue?.id) || !validKey(validationIssue.key)) {
    throw new Error("Jira did not return a valid validation issue.");
  }
  created.push({
    scenario: spec.code,
    kind: "Jira Validation Issue",
    label: `${validationIssue.key}: ${spec.validationSummary}`,
    path: sourcePath("jira", validationIssue.key),
  });

  const rootIssue = await api.createSeedIssue({
    project: cfg.projectId,
    type: cfg.typeId,
    summary: `${spec.prefix} ${spec.rootSummary}`,
    lines: [
      `Component: ${spec.component}`,
      `Current Revision: ${spec.currentRev}`,
      `Proposed Revision: ${spec.proposedRev}`,
      `Confluence Page ID: ${planId}`,
      `Confluence Page ID: ${decisionId}`,
      ...(spec.rootNotes || []),
    ],
    labels: ["changelens-demo-seed"],
    assigneeId: null,
  });
  if (!validId(rootIssue?.id) || !validKey(rootIssue.key)) {
    throw new Error("Jira did not return a valid root change issue.");
  }
  created.push({
    scenario: spec.code,
    kind: "Jira Root Change Issue",
    label: `${rootIssue.key}: ${spec.rootSummary}`,
    path: sourcePath("jira", rootIssue.key),
    isRoot: true,
    key: rootIssue.key,
  });

  await api.link(rootIssue.id, validationIssue.id, cfg.linkTypeId);
  return {
    code: spec.code,
    title: spec.title,
    expected: spec.expected,
    key: rootIssue.key,
    path: sourcePath("jira", rootIssue.key),
  };
}

async function executeSeed(api, actor, p) {
  if (
    p.confirm !== true ||
    !validId(p.projectId) ||
    !validId(p.spaceId) ||
    !validId(p.typeId) ||
    !validId(p.linkTypeId)
  ) {
    throw new Error(
      "Select a valid Jira project, Confluence space, issue type, link type, and confirm seeding.",
    );
  }

  const requestedCodes =
    Array.isArray(p.scenarios) && p.scenarios.length > 0
      ? p.scenarios
      : ["A", "B"];
  const chosenSpecs = SCENARIO_CATALOG.filter((s) =>
    requestedCodes.includes(s.code),
  );
  if (
    chosenSpecs.length === 0 ||
    chosenSpecs.length > SCENARIO_CATALOG.length
  ) {
    throw new Error("Choose at least one valid demo scenario to seed.");
  }

  const target = await inspectSeedTargets(api, p.projectId);
  if (
    !target.projects.some((pr) => pr.id === p.projectId) ||
    !target.spaces.some((sp) => sp.id === p.spaceId) ||
    !target.types.some((t) => t.id === p.typeId) ||
    !target.links.some((l) => l.id === p.linkTypeId)
  ) {
    throw new Error(
      "Selected project, space, issue type, or link type is unavailable.",
    );
  }

  if (target.existing.length > 0 && p.allowDuplicate !== true) {
    throw new Error(
      "Existing ImpactTrail demo issues were found in this project. Check the duplicate confirmation box if you want another set.",
    );
  }

  const created = [];
  const roots = {};
  const rootList = [];
  const cfg = {
    actor,
    projectId: p.projectId,
    spaceId: p.spaceId,
    typeId: p.typeId,
    linkTypeId: p.linkTypeId,
  };

  try {
    for (const spec of chosenSpecs) {
      const rootInfo = await seedScenario(api, cfg, spec, created);
      roots[spec.code] = rootInfo;
      rootList.push(rootInfo);
    }

    return {
      ok: true,
      created,
      roots,
      rootList,
    };
  } catch (error) {
    return {
      ok: false,
      created,
      roots,
      rootList,
      repair: `Partial failure after creating ${created.length} item(s): ${error.message || "Check Jira/Confluence permissions and link remaining items manually."}`,
    };
  }
}

module.exports = {
  SCENARIO_CATALOG,
  PLAN_ITEMS,
  inspectSeedTargets,
  executeSeed,
};
